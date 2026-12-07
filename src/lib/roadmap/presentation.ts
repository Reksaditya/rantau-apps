import type { TaskStatus } from "@/types/database";

export const TASK_STATUS: Record<TaskStatus, {
  label: string;
  variant: "neutral" | "in_progress" | "completed";
}> = {
  not_started: { label: "Belum dimulai", variant: "neutral" },
  in_progress: { label: "Sedang dikerjakan", variant: "in_progress" },
  completed: { label: "Selesai", variant: "completed" },
};

export function getStageTitle(title: string, goal: string): string {
  return title.trim().replace(/^(?:tahap(?:an)?|fase|stage)\s+\d+\b\s*[:.\-–—]?\s*/i, "") || goal;
}
