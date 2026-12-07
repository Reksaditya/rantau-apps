import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { TaskFeedbackSchema, type TaskFeedback } from "@/lib/validations/task-submission";
import type { PlanTier } from "@/types/database";

export interface VisibleSubmission {
  id: string;
  file_name: string;
  submitted_at: string;
  feedback: Pick<TaskFeedback, "strengths" | "suggestion"> & Partial<TaskFeedback>;
}

export async function getTaskSubmissions(userId: string, taskId: string, tier: PlanTier) {
  const { data, error } = await createAdminSupabaseClient().from("task_submissions")
    .select("id,file_name,submitted_at,feedback").eq("user_id", userId).eq("task_id", taskId)
    .not("feedback", "is", null).order("submitted_at", { ascending: false }).limit(tier === "starter" ? 1 : 20);
  if (error) throw new Error("Gagal memuat hasil pengiriman tugas.");
  return (data ?? []).flatMap((item): VisibleSubmission[] => {
    const parsed = TaskFeedbackSchema.safeParse(item.feedback);
    if (!parsed.success) return [];
    const { strengths, suggestion, rubric, gaps, nextSteps, revisionComparison, improvementPriority } = parsed.data;
    return [{
      id: item.id, file_name: item.file_name, submitted_at: item.submitted_at,
      feedback: tier === "starter" ? { strengths: strengths.slice(0, 1), suggestion }
        : tier === "growth" ? { strengths, suggestion, rubric, gaps, nextSteps }
        : { strengths, suggestion, rubric, gaps, nextSteps, revisionComparison, improvementPriority },
    }];
  });
}
