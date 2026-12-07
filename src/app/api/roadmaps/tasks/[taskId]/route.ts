import { getAppSession } from "@/lib/supabase/app-session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { UpdateTaskStatusSchema } from "@/lib/validations/roadmap";
import { findOwnedRoadmapTask } from "@/lib/roadmap/task-access";
import { getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { z } from "zod";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    // Langkah 1: Verifikasi autentikasi pengguna
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await getAppSession(supabase);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi tidak valid. Silakan masuk kembali." },
        { status: 401 }
      );
    }

    const { taskId } = await context.params;

    // Langkah 2: Validasi request body menggunakan Zod
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Format JSON tidak valid." },
        { status: 400 }
      );
    }

    const parsed = UpdateTaskStatusSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Status tugas tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    if (!z.uuid().safeParse(taskId).success) {
      return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
    }

    const [{ task, error: taskError }, planTier] = await Promise.all([
      findOwnedRoadmapTask(supabase, user.id, taskId),
      getUserPlanTier(supabase, user.id),
    ]);
    if (taskError) {
      return NextResponse.json({ error: "Gagal memeriksa akses tugas." }, { status: 500 });
    }
    if (!task) {
      return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
    }
    if (task.stage.stage_order > PLAN_ENTITLEMENTS[planTier].maxUnlockedStages) {
      return NextResponse.json({ error: "Tugas ini terkunci pada paket Anda." }, { status: 403 });
    }

    const { data, error } = await createAdminSupabaseClient().rpc("set_roadmap_task_status", {
      member_id: user.id, task_id: task.id, new_status: parsed.data.status,
    }).single<{ roadmap_id: string; progress_percentage: number; completed_tasks: number; total_tasks: number }>();
    if (error?.code === "42501") {
      return NextResponse.json({ error: "Tugas ini terkunci pada paket Anda." }, { status: 403 });
    }
    if (error || !data) throw new Error("Status tugas gagal disimpan.");
    return NextResponse.json({
      message: "Status tugas berhasil diperbarui.",
      task: { id: task.id, roadmap_id: data.roadmap_id, status: parsed.data.status },
      progressPercentage: data.progress_percentage,
      completedTasks: data.completed_tasks,
      totalTasks: data.total_tasks,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memperbarui status tugas.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

