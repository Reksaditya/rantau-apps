import { getAppSession } from "@/lib/supabase/app-session";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { exportPitch, exportReadinessPdf, exportRoadmap, type ExportStage } from "@/lib/roadmap/documents";
import { getTaskProgressPercentage, READINESS_DOWNLOAD_MIN_PERCENTAGE } from "@/lib/roadmap/progress";
import type { Roadmap } from "@/types/database";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return new Response("Silakan masuk kembali.", { status: 401 });
  const parsed = z.object({ id: z.uuid(), kind: z.enum(["roadmap", "kesiapan", "pitch"]) })
    .safeParse({ id: (await params).id, kind: new URL(request.url).searchParams.get("jenis") });
  if (!parsed.success) return new Response("Pilihan dokumen tidak valid.", { status: 400 });
  const { id, kind } = parsed.data;
  const tier = await getUserPlanTier(supabase, user.id);
  const report = PLAN_ENTITLEMENTS[tier].report;
  if (!report || (kind === "pitch" && report !== "full")) {
    return new Response("Dokumen ini tidak tersedia pada paket Anda.", { status: 403 });
  }

  const [roadmap, stages] = await Promise.all([
    supabase.rpc("read_full_roadmap", { document_id: id }).maybeSingle<Roadmap>(),
    supabase.from("roadmap_stages")
      .select("title,goal,description,estimated_duration,tasks:roadmap_tasks!roadmap_tasks_stage_id_fkey(title,description,status,expected_output)")
      .eq("roadmap_id", id).eq("user_id", user.id)
      .order("stage_order").order("task_order", { referencedTable: "tasks" }).returns<ExportStage[]>(),
  ]);
  if (roadmap.error || stages.error) return new Response("Gagal menyusun dokumen.", { status: 500 });
  if (!roadmap.data) return new Response("Roadmap tidak ditemukan.", { status: 404 });

  if (kind !== "roadmap") {
    const tasks = stages.data.flatMap((stage) => stage.tasks);
    const completedCount = tasks.filter((task) => task.status === "completed").length;
    if (getTaskProgressPercentage(completedCount, tasks.length) < READINESS_DOWNLOAD_MIN_PERCENTAGE) {
      return new Response(
        `Selesaikan minimal ${READINESS_DOWNLOAD_MIN_PERCENTAGE}% tugas pada roadmap ini untuk mengunduh dokumen.`,
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      );
    }
  }

  const isPdf = kind === "kesiapan";
  const data = isPdf ? new Uint8Array(await exportReadinessPdf(roadmap.data, stages.data, report === "full"))
    : kind === "pitch" ? exportPitch(roadmap.data, stages.data) : exportRoadmap(roadmap.data, stages.data);
  return new Response(data, { headers: {
    "Content-Type": isPdf ? "application/pdf" : "text/markdown; charset=utf-8",
    "Content-Disposition": 'attachment; filename="rintis-' + kind + (isPdf ? '.pdf"' : '.md"'),
    "Cache-Control": "private, no-store",
  } });
}
