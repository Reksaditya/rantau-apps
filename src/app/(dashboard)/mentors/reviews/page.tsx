import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/components/ui/ActionForm";
import { EmptyState } from "@/components/ui/AlertBanner";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { publishGroupSession, saveMentorReview } from "../actions";

const field = "mt-1 block w-full rounded-lg border border-border-base p-2";

export default async function MentorWorkspacePage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: staff, error: staffError } = await supabase.from("mentor_staff").select("mentor_id")
    .eq("user_id", user.id).maybeSingle();
  if (staffError || !staff) notFound();
  const [queue, completed] = await Promise.all([
    supabase.from("mentor_task_reviews").select("id,submission_id")
      .is("reviewed_at", null).order("requested_at").limit(30),
    supabase.from("mentor_task_reviews").select("id,submission_id,reviewed_at")
      .eq("reviewer_id", user.id).order("reviewed_at", { ascending: false }).limit(8),
  ]);
  if (queue.error || completed.error) throw new Error("Gagal memuat antrean review.");
  const reviews = queue.data;
  const finishedReviews = completed.data;
  const submissionIds = [...reviews, ...finishedReviews].map((review) => review.submission_id);
  const documents = submissionIds.length ? await createAdminSupabaseClient().from("task_submissions")
    .select("id,file_name,task:roadmap_tasks(title,expected_output,success_indicator)")
    .in("id", submissionIds) : null;
  if (documents?.error) throw new Error("Gagal memuat dokumen review.");
  const docsById = new Map(documents?.data?.map((document) => [document.id, document]));

  return (
    <div className="space-y-6">
      <Link href="/mentors" className="text-sm font-semibold text-primary-hover hover:underline">Kembali ke direktori mentor</Link>
      <h1 className="text-3xl">Ruang kerja mentor</h1>
      <section className="space-y-4 rounded-xl border border-border-base bg-surface p-5">
        <h2 className="text-xl">Jadwalkan sesi grup</h2>
        <ActionForm action={publishGroupSession} label="Terbitkan jadwal">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Judul sesi<input name="title" required minLength={5} maxLength={120} className={field} /></label>
            <label className="text-sm">Tanggal dan jam WIB<input name="starts_at" type="datetime-local" required className={field} /></label>
            <label className="text-sm">Kapasitas<input name="capacity" type="number" min={2} max={100} required className={field} /></label>
            <label className="text-sm">Tautan pertemuan<input name="meeting_url" type="url" required className={field} /></label>
          </div>
        </ActionForm>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl">Antrean review tugas</h2>
        {reviews?.length ? reviews.map((review) => {
          const document = docsById.get(review.submission_id);
          if (!document) return null;
          const task = document.task as unknown as { title: string; expected_output: string; success_indicator: string } | null;
          return (
            <article key={review.id} className="space-y-4 rounded-xl border border-border-base bg-surface p-5">
              <h3 className="text-lg">{task?.title ?? document.file_name}</h3>
              {task && <p className="text-sm text-text-secondary">{task.expected_output} · {task.success_indicator}</p>}
              <a href={'/api/mentors/reviews/' + review.id + '/document'}
                className="block text-sm font-semibold text-primary-hover underline">Unduh dokumen peserta</a>
              <ActionForm action={saveMentorReview.bind(null, review.id)} label="Kirim hasil review">
                <label className="block text-sm">Catatan mentor
                  <textarea name="notes" rows={4} minLength={10} maxLength={6000} required className={field} />
                </label>
              </ActionForm>
            </article>
          );
        }) : <EmptyState title="Belum ada tugas yang menunggu review"
          description="Permintaan review dari anggota Rintis Max muncul di sini." />}
      </section>
      {finishedReviews.length > 0 && <section className="space-y-3 rounded-xl border border-border-base bg-surface p-5">
        <h2 className="text-xl">Review yang sudah dikirim</h2>
        <ul className="space-y-2 text-sm text-text-secondary">
          {finishedReviews.map((review) => (
            <li key={review.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{docsById.get(review.submission_id)?.file_name}</span>
              <span className="font-semibold text-[#18794E]">Review selesai</span>
            </li>
          ))}
        </ul>
      </section>}
    </div>
  );
}
