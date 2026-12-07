"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { TASK_STATUS } from "@/lib/roadmap/presentation";
import { UpdateTaskStatusSchema } from "@/lib/validations/roadmap";
import type { TaskStatus } from "@/types/database";

export function TaskStatusForm({ taskId, status }: { taskId: string; status: TaskStatus }) {
  const router = useRouter();
  const [savedStatus, setSavedStatus] = useState(status);
  const [nextStatus, setNextStatus] = useState(status);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ variant: "success" | "error"; message: string }>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || nextStatus === savedStatus) return;
    setSaving(true);
    setNotice(undefined);
    try {
      const response = await fetch(`/api/roadmaps/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok) {
        setNotice({ variant: "error", message: result.error ?? "Status tugas gagal disimpan." });
        return;
      }
      setSavedStatus(nextStatus);
      setNotice({ variant: "success", message: "Status tugas tersimpan." });
      router.refresh();
    } catch {
      setNotice({ variant: "error", message: "Status gagal disimpan. Periksa koneksi lalu coba lagi." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-border-base bg-surface p-5 sm:p-6" aria-busy={saving}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">Status tugas</h2>
        <Badge variant={TASK_STATUS[savedStatus].variant}>{TASK_STATUS[savedStatus].label}</Badge>
      </div>
      <div className="flex flex-col items-stretch gap-2 sm:flex-row">
        <select
          aria-label="Pilih status baru"
          value={nextStatus}
          onChange={(event) => {
            const parsed = UpdateTaskStatusSchema.safeParse({ status: event.target.value });
            if (parsed.success) {
              setNextStatus(parsed.data.status);
              setNotice(undefined);
            }
          }}
          disabled={saving}
          className="min-h-11 flex-1 rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm font-medium text-text-primary"
        >
          {Object.entries(TASK_STATUS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button
          type="submit"
          disabled={saving || nextStatus === savedStatus}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:cursor-not-allowed disabled:bg-disabled-bg disabled:text-text-secondary"
        >
          {saving && <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
          {saving ? "Menyimpan…" : "Simpan status"}
        </button>
      </div>
      {notice && <AlertBanner variant={notice.variant} message={notice.message} />}
    </form>
  );
}
