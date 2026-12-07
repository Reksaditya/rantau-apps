import { z } from "zod";

export const SpecialistIdSchema = z.enum(["market", "finance", "marketing", "operations"]);
export type SpecialistId = z.infer<typeof SpecialistIdSchema>;

const agentNote = z.string().trim().min(5).max(700);

export const SpecialistAnalysisSchema = z.object({
  assessment: z.string().trim().min(20).max(1500),
  recommendations: z.array(agentNote).min(2).max(5),
  risks: z.array(agentNote).min(1).max(3),
  assumptions: z.array(agentNote).max(3),
});
export type SpecialistAnalysis = z.infer<typeof SpecialistAnalysisSchema>;

export const AssistantRoutingSchema = z.object({
  specialists: z.array(SpecialistIdSchema).min(1).max(2),
});

export const RoadmapRoutingSchema = z.object({
  specialists: z.array(SpecialistIdSchema).min(1).max(4),
});

export const AssistantReplySchema = z.object({
  reply: z.string().trim().min(2).max(12000),
});
