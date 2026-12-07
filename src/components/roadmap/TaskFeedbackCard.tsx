import { Badge } from "@/components/ui/Badge";
import type { VisibleSubmission } from "@/lib/roadmap/task-submissions";

export function TaskFeedbackCard({ submission, open }: { submission: VisibleSubmission; open: boolean }) {
  const { feedback } = submission;
  return (
    <details open={open} className="rounded-xl border border-border-base bg-surface p-4">
      <summary className="cursor-pointer text-sm font-semibold [overflow-wrap:anywhere]">
        {submission.file_name} <span className="ml-2 font-normal text-text-secondary">
          {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })
            .format(new Date(submission.submitted_at))}
        </span>
      </summary>
      <div className="mt-4 space-y-4 text-sm text-text-secondary">
        <div><h4 className="font-semibold text-text-primary">Kekuatan</h4><ul className="list-disc pl-5">
          {feedback.strengths.map((item) => <li key={item}>{item}</li>)}
        </ul></div>
        <div><h4 className="font-semibold text-text-primary">Saran utama</h4><p>{feedback.suggestion}</p></div>
        {feedback.rubric && (
          <div>
            <h4 className="font-semibold text-text-primary">Skor per rubrik</h4>
            <dl className="mt-2 grid gap-2 sm:grid-cols-3">
              {feedback.rubric.map((item) => (
                <div key={item.criterion} className="rounded-lg bg-[#F8FAF9] p-3">
                  <dt className="mb-1 font-semibold">{item.criterion}</dt>
                  <dd><Badge variant="primary">{item.score}/100</Badge><p className="mt-1">{item.rationale}</p></dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {Boolean(feedback.gaps?.length) && <div>
          <h4 className="font-semibold text-text-primary">Kekurangan</h4>
          <ul className="list-disc pl-5">{feedback.gaps?.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>}
        {feedback.nextSteps && <div>
          <h4 className="font-semibold text-text-primary">Langkah perbaikan</h4>
          <ol className="list-decimal pl-5">{feedback.nextSteps.map((item) => <li key={item}>{item}</li>)}</ol>
        </div>}
        {feedback.revisionComparison && <div>
          <h4 className="font-semibold text-text-primary">Perbandingan revisi</h4><p>{feedback.revisionComparison}</p>
        </div>}
        {feedback.improvementPriority && <div>
          <h4 className="font-semibold text-text-primary">Prioritas perbaikan</h4><p>{feedback.improvementPriority}</p>
        </div>}
      </div>
    </details>
  );
}
