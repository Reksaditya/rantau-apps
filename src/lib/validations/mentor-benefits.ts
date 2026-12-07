import { z } from "zod";

export const GroupSessionSchema = z.object({
  title: z.string().trim().min(5).max(120),
  startsAt: z.iso.datetime({ offset: true }),
  capacity: z.coerce.number().int().min(2).max(100),
  meetingUrl: z.url({ protocol: /^https$/ }).max(800),
});

export const MentorFeedbackSchema = z.string().trim().min(10).max(6000);
