import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPublicEnv } from "@/lib/env";
import { getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { RoadmapDetailView } from "@/components/roadmap/RoadmapDetailView";
import type { StageNode } from "@/components/roadmap/RoadmapStageGraph";
import { getStageTitle } from "@/lib/roadmap/presentation";
import type { Roadmap, RoadmapStage, RoadmapTask } from "@/types/database";

export default async function RoadmapDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tahap?: string | string[] }>;
}) {
  const [{ id }, { tahap }] = await Promise.all([params, searchParams]);
  const { isSupabaseConfigured } = getPublicEnv();

  if (!isSupabaseConfigured) {
    notFound();
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    notFound();
  }

  const planTier = await getUserPlanTier(supabase, user.id);
  const document = planTier === "starter"
    ? supabase.from("roadmaps")
      .select("id,title,business_name,business_stage,industry_category,operational_location,estimated_capital,business_summary,disclaimer_note,progress_percentage,version")
      .eq("id", id).eq("user_id", user.id).maybeSingle()
    : supabase.rpc("read_full_roadmap", { document_id: id }).maybeSingle<Roadmap>();
  const [roadmapRes, stagesRes, tasksRes] = await Promise.all([
    document,
    supabase
      .from("roadmap_stages")
      .select("id, title, stage_order, goal, description, estimated_duration")
      .eq("roadmap_id", id)
      .eq("user_id", user.id)
      .order("stage_order", { ascending: true }),
    supabase
      .from("roadmap_tasks")
      .select("id, stage_id, task_order, title, status")
      .eq("roadmap_id", id)
      .eq("user_id", user.id)
      .order("task_order", { ascending: true }),
  ]);

  if (roadmapRes.error || stagesRes.error || tasksRes.error) throw new Error("Gagal memuat roadmap.");
  if (!roadmapRes.data) notFound();

  const tasks = (tasksRes.data ?? []) as Pick<RoadmapTask, "id" | "stage_id" | "task_order" | "title" | "status">[];
  const stages = (stagesRes.data ?? []) as Pick<RoadmapStage, "id" | "title" | "stage_order" | "goal" | "description" | "estimated_duration">[];
  const maxUnlockedStages = PLAN_ENTITLEMENTS[planTier].maxUnlockedStages;
  const stageNodes: StageNode[] = stages.map((stage) => {
    if (stage.stage_order > maxUnlockedStages) {
      return { id: stage.id, title: getStageTitle(stage.title, "Tahap lanjutan"), locked: true };
    }
    return {
      id: stage.id,
      title: getStageTitle(stage.title, stage.goal),
      locked: false,
      goal: stage.goal,
      description: stage.description,
      duration: stage.estimated_duration,
      tasks: tasks.filter((task) => task.stage_id === stage.id).map(({ id, title, status }) => ({ id, title, status })),
    };
  });
  const firstStage = stages.find((stage) => stage.stage_order === 1);
  const priorityTasks = firstStage && firstStage.stage_order <= maxUnlockedStages
    ? tasks.filter((task) => task.stage_id === firstStage.id)
    : [];

  return (
    <RoadmapDetailView
      roadmap={roadmapRes.data as Roadmap}
      stages={stageNodes}
      priorityTasks={priorityTasks}
      totalCount={tasks.length}
      completedCount={tasks.filter((task) => task.status === "completed").length}
      planTier={planTier}
      initialStageId={typeof tahap === "string" && stageNodes.some((stage) => stage.id === tahap) ? tahap : undefined}
    />
  );
}

