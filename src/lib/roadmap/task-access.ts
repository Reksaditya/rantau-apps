import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RoadmapStage, RoadmapTask } from "@/types/database";

type TaskWithStage = RoadmapTask & {
  stage: Pick<RoadmapStage, "id" | "roadmap_id" | "title" | "goal" | "stage_order">;
};

export async function findOwnedRoadmapTask(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
  roadmapId?: string
) {
  const query = supabase.from("roadmap_tasks")
    .select("*, stage:roadmap_stages!inner(id, roadmap_id, title, goal, stage_order)")
    .eq("id", taskId)
    .eq("user_id", userId)
    .eq("stage.user_id", userId);
  if (roadmapId) query.eq("roadmap_id", roadmapId);

  const { data, error } = await query.maybeSingle<TaskWithStage>();
  return { task: data && data.stage.roadmap_id === data.roadmap_id ? data : null, error };
}
