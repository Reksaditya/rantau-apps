import Link from "next/link";
import { ActionForm } from "@/components/ui/ActionForm";
import { TaskFeedbackCard } from "@/components/roadmap/TaskFeedbackCard";
import { TaskSubmissionForm } from "@/components/roadmap/TaskSubmissionForm";
import { getTaskSubmissions } from "@/lib/roadmap/task-submissions";
import { requestHumanReview, saveReminder } from "./actions";

import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { z } from "zod";
import { Badge } from "@/components/ui/Badge";
import { TaskStatusForm } from "@/components/roadmap/TaskStatusForm";
import { getStageTitle } from "@/lib/roadmap/presentation";
import { findOwnedRoadmapTask } from "@/lib/roadmap/task-access";
import { getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const paramsSchema = z.object({ id: z.uuid(), taskId: z.uuid() });

const priorityBadges = {
  high: { label: "Prioritas tinggi", variant: "error" },
  medium: { label: "Prioritas sedang", variant: "warning" },
  low: { label: "Prioritas rendah", variant: "in_progress" },
} as const;

export default async function RoadmapTaskPage({ params }: { params: Promise<{ id: string; taskId: string }> }) {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) notFound();
  const { id, taskId } = parsed.data;
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) notFound();

  const [{ task, error }, planTier] = await Promise.all([
    findOwnedRoadmapTask(supabase, user.id, taskId, id),
    getUserPlanTier(supabase, user.id),
  ]);
  if (error) throw new Error("Gagal memuat tugas roadmap.");
  if (!task) notFound();
  const stageTitle = getStageTitle(task.stage.title, task.stage.goal);
  const roadmapHref = `/roadmaps/${id}?tahap=${task.stage.id}#peta-roadmap`;
  const entitlement = PLAN_ENTITLEMENTS[planTier];
  const submissions = await getTaskSubmissions(user.id, task.id, planTier);
  const latestSubmission = submissions[0];
  const review = entitlement.hasHumanReview && submissions.length
    ? await supabase.from("mentor_task_reviews").select("id,submission_id,mentor_feedback,requested_at")
      .eq("user_id", user.id).in("submission_id", submissions.map(({ id }) => id))
      .order("requested_at", { ascending: false }).limit(1).maybeSingle()
    : null;
  if (review?.error) throw new Error("Gagal memuat permintaan review.");
  const canSubmit = planTier !== "starter" || (task.stage.stage_order === 1 && !latestSubmission);
  const priority = priorityBadges[task.priority];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href={roadmapHref} className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-primary-hover hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Kembali ke peta roadmap
      </Link>
      <article className="rounded-xl border border-border-base bg-surface p-5 sm:p-7">
        <header className="space-y-3 border-b border-border-base pb-5">
          <p className="text-sm font-semibold text-primary-hover">{stageTitle}</p>
          <h1 className="[overflow-wrap:anywhere] text-2xl leading-tight sm:text-3xl">{task.title}</h1>
          <div className="flex flex-wrap gap-2">
            <Badge variant={priority.variant}>{priority.label}</Badge>
            <Badge><Clock className="size-3.5" aria-hidden="true" /> {task.estimated_duration}</Badge>
          </div>
        </header>
        <div className="space-y-6 pt-5">
          <section>
            <h2 className="mb-1 text-lg">Cara mengerjakan</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-text-secondary">{task.description}</p>
          </section>
          <dl className="grid gap-4 border-t border-border-base pt-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold">Hasil yang diharapkan</dt>
              <dd className="mt-1 whitespace-pre-line text-sm text-text-secondary">{task.expected_output}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold">Indikator keberhasilan</dt>
              <dd className="mt-1 whitespace-pre-line text-sm text-text-secondary">{task.success_indicator}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-semibold">Prasyarat</dt>
              <dd className="mt-1 whitespace-pre-line text-sm text-text-secondary">{task.dependency || "Tidak ada"}</dd>
            </div>
          </dl>
        </div>
      </article>
      <TaskStatusForm key={task.id} taskId={task.id} status={task.status} />
      <section className="space-y-3 rounded-xl border border-border-base bg-surface p-5 sm:p-7">
        <h2 className="text-lg">Pengingat tugas</h2>
        <ActionForm key={task.due_on ?? "no-reminder"} action={saveReminder.bind(null, task.id)} label="Simpan pengingat">
          <label className="block text-sm text-text-secondary">
            Tanggal target
            <input className="mt-1 block rounded-lg border border-border-base p-2"
              name="due_on" type="date" defaultValue={task.due_on ?? ""} />
          </label>
          <p className="text-xs text-text-secondary">Pengingat muncul di dashboard. Kosongkan tanggal untuk menghapusnya.</p>
        </ActionForm>
      </section>
      <section className="space-y-4 rounded-xl border border-border-base bg-surface p-5 sm:p-7">
        <h2 className="text-lg">Dokumen dan feedback tugas</h2>
        <a href={'/api/roadmaps/tasks/' + task.id + '/template'}
          className="inline-flex text-sm font-semibold text-primary-hover underline">Unduh template tugas</a>
        {canSubmit ? (
          <TaskSubmissionForm taskId={task.id} label={latestSubmission ? "Kirim ulang dokumen" : "Kirim untuk dinilai AI"} />
        ) : (
          <p className="text-sm text-text-secondary">
            {latestSubmission ? "Kesempatan kirim tugas ini sudah digunakan." : "Starter dapat mengirim tugas tahap 1."}
          </p>
        )}
        {latestSubmission ? (
          <div className="space-y-3">
            {submissions.map((submission, index) => (
              <TaskFeedbackCard key={submission.id} submission={submission} open={index === 0} />
            ))}
            {planTier === "starter" && (
              <Link href="/settings/subscription" className="text-sm font-semibold text-primary-hover underline">
                Buka rubrik dan langkah perbaikan dengan Growth atau Max
              </Link>
            )}
          </div>
        ) : <p className="text-sm text-text-secondary">Feedback muncul setelah dokumen dinilai.</p>}
      </section>
      {entitlement.hasHumanReview && latestSubmission && (
        <section className="space-y-3 rounded-xl border border-border-base bg-surface p-5 sm:p-7">
          <h2 className="text-lg">Review mentor</h2>
          <p className="text-sm text-text-secondary">Pilih satu dokumen tugas penting untuk ditinjau setiap bulan.</p>
          {review?.data && <div className="rounded-lg bg-[#F8FAF9] p-4 text-sm">
            <p className="font-semibold">{review.data.mentor_feedback ? "Catatan mentor" : "Menunggu review mentor"}</p>
            {review.data.mentor_feedback && <p className="mt-2 whitespace-pre-wrap">{review.data.mentor_feedback}</p>}
          </div>}
          <ActionForm action={requestHumanReview.bind(null, task.id)} label="Minta review mentor">
            <label className="block text-sm text-text-secondary">Pilih dokumen
              <select name="submission_id" className="mt-1 block w-full rounded-lg border border-border-base p-2">
                {submissions.map((submission) => <option key={submission.id} value={submission.id}>{submission.file_name}</option>)}
              </select>
            </label>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
