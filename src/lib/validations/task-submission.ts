import { z } from "zod";

export const acceptedTaskFiles = ".txt,.md,.pdf";
export const maxTaskFileSize = 2 * 1024 * 1024;

export const TaskUploadSchema = z.file().min(1).max(maxTaskFileSize)
  .refine((file) => /\.(txt|md|pdf)$/i.test(file.name));

const note = z.string().trim().min(1).max(550);
export const TaskFeedbackSchema = z.object({
  strengths: z.array(note).min(1).max(3),
  suggestion: note,
  rubric: z.array(z.object({
    criterion: z.enum(["Kelengkapan", "Kejelasan", "Kelayakan"]),
    score: z.number().int().min(0).max(100),
    rationale: note,
  })).length(3).refine((items) => new Set(items.map((item) => item.criterion)).size === 3),
  gaps: z.array(note).max(4),
  nextSteps: z.array(note).min(1).max(4),
  revisionComparison: z.string().max(1100),
  improvementPriority: note,
});

export type TaskFeedback = z.infer<typeof TaskFeedbackSchema>;
export const ReminderDateSchema = z.union([z.literal(""), z.iso.date()]);
