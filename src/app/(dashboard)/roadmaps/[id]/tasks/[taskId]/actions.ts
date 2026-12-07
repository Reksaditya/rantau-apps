"use server";

import { getAppSession } from "@/lib/supabase/app-session";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { findOwnedRoadmapTask } from "@/lib/roadmap/task-access";
import { getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { ReminderDateSchema } from "@/lib/validations/task-submission";
import type { FormResult } from "@/components/ui/ActionForm";

export async function saveReminder(taskId: string, _: FormResult, input: FormData): Promise<FormResult> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return { error: "Silakan masuk kembali." };

  const parsed = z.object({ taskId: z.uuid(), date: ReminderDateSchema })
    .safeParse({ taskId, date: input.get("due_on") });
  if (!parsed.success) return { error: "Masukkan tanggal pengingat yang valid." };

  const { task, error } = await findOwnedRoadmapTask(supabase, user.id, parsed.data.taskId);
  if (error || !task) return { error: "Tugas tidak tersedia." };
  const { data: saved, error: saveError } = await createAdminSupabaseClient().rpc("set_task_reminder", {
    member_id: user.id, target_task: task.id, reminder_date: parsed.data.date || null,
  });
  if (saveError || !saved) return { error: "Pengingat gagal disimpan." };
  revalidatePath(`/roadmaps/${task.roadmap_id}/tasks/${task.id}`);
  revalidatePath("/dashboard");
  return { message: parsed.data.date ? "Pengingat tugas disimpan." : "Pengingat tugas dihapus." };
}

export async function requestHumanReview(taskId: string, _: FormResult, input: FormData): Promise<FormResult> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return { error: "Silakan masuk kembali." };
  const parsed = z.object({ taskId: z.uuid(), submissionId: z.uuid() })
    .safeParse({ taskId, submissionId: input.get("submission_id") });
  if (!parsed.success) return { error: "Pilih dokumen yang sudah dinilai AI." };
  const tier = await getUserPlanTier(supabase, user.id);
  if (!PLAN_ENTITLEMENTS[tier].hasHumanReview) return { error: "Review mentor tersedia untuk Rintis Max." };

  const { task } = await findOwnedRoadmapTask(supabase, user.id, parsed.data.taskId);
  if (!task) return { error: "Tugas tidak tersedia." };
  const admin = createAdminSupabaseClient();
  const { data: submission } = await admin.from("task_submissions").select("id")
    .eq("id", parsed.data.submissionId).eq("task_id", task.id).eq("user_id", user.id)
    .not("feedback", "is", null).maybeSingle();
  if (!submission) return { error: "Dokumen belum tersedia." };
  const { error } = await admin.from("mentor_task_reviews")
    .insert({ user_id: user.id, submission_id: submission.id });
  if (error?.code === "23505") return { error: "Jatah review mentor bulan ini sudah digunakan." };
  if (error) return { error: "Permintaan review gagal dikirim." };
  revalidatePath(`/roadmaps/${task.roadmap_id}/tasks/${task.id}`);
  revalidatePath("/mentors/reviews");
  return { message: "Permintaan review sudah masuk ke antrean mentor." };
}
