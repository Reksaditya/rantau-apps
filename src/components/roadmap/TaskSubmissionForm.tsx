"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { acceptedTaskFiles, maxTaskFileSize } from "@/lib/validations/task-submission";

export function TaskSubmissionForm({ taskId, label }: { taskId: string; label: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ message: string; variant: "success" | "error" }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("document");
    if (!(file instanceof File) || file.size > maxTaskFileSize) {
      setResult({ message: "Ukuran dokumen maksimal 2 MB.", variant: "error" });
      return;
    }
    setPending(true);
    setResult(undefined);
    try {
      const response = await fetch(`/api/roadmaps/tasks/${taskId}/submissions`, { method: "POST", body: data });
      const payload = await response.json();
      setResult({ message: payload.message ?? payload.error, variant: response.ok ? "success" : "error" });
      if (response.ok) {
        form.reset();
        router.refresh();
      }
    } catch {
      setResult({ message: "Dokumen belum terkirim. Coba lagi.", variant: "error" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-semibold text-[#172B25]">
        Dokumen tugas
        <input type="file" name="document" accept={acceptedTaskFiles} required disabled={pending}
          className="mt-1 block w-full rounded-lg border border-[#C8D4CE] p-2 text-sm" />
      </label>
      <p className="text-xs text-[#52645D]">PDF, TXT, atau Markdown. Maksimal 2 MB. Dokumen dikirim ke Gemini untuk dinilai.</p>
      {result && <AlertBanner {...result} />}
      <Button type="submit" disabled={pending} isLoading={pending}>{pending ? "Menilai dokumen…" : label}</Button>
    </form>
  );
}
