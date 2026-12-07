import "server-only";
import type { z } from "zod";
import {
  AssistantReplySchema,
  AssistantRoutingSchema,
  RoadmapRoutingSchema,
  SpecialistAnalysisSchema,
  type SpecialistAnalysis,
  type SpecialistId,
} from "@/lib/validations/ai";
import {
  RoadmapAIResponseSchema,
  type BusinessProfileInput,
} from "@/lib/validations/roadmap";
import {
  AGENT_GUARDRAILS,
  COORDINATOR_INSTRUCTIONS,
  ROADMAP_REVIEW_INSTRUCTIONS,
  ROADMAP_ROUTING_INSTRUCTIONS,
  ROADMAP_SYNTHESIS_INSTRUCTIONS,
  ROUTER_INSTRUCTIONS,
  SPECIALIST_INSTRUCTIONS,
} from "@/lib/ai/agents";
import {
  buildAssistantSystemPrompt,
  buildRoadmapSystemPrompt,
} from "@/lib/ai/prompts";
import type { AIMessage, Roadmap } from "@/types/database";

export interface AgentRequest<T> {
  id: SpecialistId | "router" | "roadmap_coordinator" | "roadmap_reviewer" | "assistant_coordinator" | "task_reviewer";
  systemInstruction: string;
  context: string;
  schema: z.ZodType<T>;
  maxOutputTokens: number;
  signal: AbortSignal;
}

export type AgentRunner = <T>(request: AgentRequest<T>) => Promise<T>;

export interface AssistantInput {
  userMessage: string;
  history: Pick<AIMessage, "role" | "content">[];
  linkedRoadmap?: Roadmap | null;
}

async function consultSpecialists(
  specialists: SpecialistId[],
  context: string,
  runAgent: AgentRunner,
  signal: AbortSignal
): Promise<{ specialist: SpecialistId; analysis: SpecialistAnalysis }[]> {
  return Promise.all(
    specialists.map(async (specialist) => ({
      specialist,
      analysis: await runAgent({
        id: specialist,
        systemInstruction: `${AGENT_GUARDRAILS}\n${SPECIALIST_INSTRUCTIONS[specialist]}`,
        context,
        schema: SpecialistAnalysisSchema,
        maxOutputTokens: 3072,
        signal,
      }),
    }))
  );
}

export async function runRoadmapWorkflow(
  input: BusinessProfileInput,
  runAgent: AgentRunner,
  signal: AbortSignal
) {
  const businessContext = { business_profile: input };
  const context = JSON.stringify(businessContext);
  const routing = await runAgent({
    id: "roadmap_coordinator",
    systemInstruction: `${AGENT_GUARDRAILS}\n${ROADMAP_ROUTING_INSTRUCTIONS}`,
    context,
    schema: RoadmapRoutingSchema,
    maxOutputTokens: 1024,
    signal,
  });
  const analyses = await consultSpecialists(
    [...new Set(routing.specialists)],
    context,
    runAgent,
    signal
  );

  const synthesisContext = { ...businessContext, specialist_analyses: analyses };
  const roadmapPrompt = buildRoadmapSystemPrompt();
  const draft = await runAgent({
    id: "roadmap_coordinator",
    systemInstruction: `${AGENT_GUARDRAILS}\n${ROADMAP_SYNTHESIS_INSTRUCTIONS}\n${roadmapPrompt}`,
    context: JSON.stringify(synthesisContext),
    schema: RoadmapAIResponseSchema,
    maxOutputTokens: 16384,
    signal,
  });
  const reviewed = await runAgent({
    id: "roadmap_reviewer",
    systemInstruction: `${AGENT_GUARDRAILS}\n${ROADMAP_REVIEW_INSTRUCTIONS}\n${roadmapPrompt}`,
    context: JSON.stringify({ ...synthesisContext, draft_roadmap: draft }),
    schema: RoadmapAIResponseSchema,
    maxOutputTokens: 16384,
    signal,
  });

  // Keep the quick actions linked to real tasks even if Gemini paraphrases a title.
  const stages = [...reviewed.stages].sort((a, b) => a.stage_order - b.stage_order);
  return {
    ...reviewed,
    stages,
    next_priority_actions: stages[0].tasks.slice(0, 3).map((task) => task.title),
  };
}

export async function runAssistantWorkflow(
  input: AssistantInput,
  runAgent: AgentRunner,
  signal: AbortSignal
): Promise<string> {
  // Send only business context, never database IDs, owner IDs, or auth metadata.
  const roadmap = input.linkedRoadmap;
  const conversation = {
    latest_message: input.userMessage,
    recent_history: input.history.slice(-10),
    linked_roadmap: roadmap ? {
      title: roadmap.title,
      business_name: roadmap.business_name,
      business_stage: roadmap.business_stage,
      industry_category: roadmap.industry_category,
      operational_location: roadmap.operational_location,
      estimated_capital: roadmap.estimated_capital,
      target_customer: roadmap.target_customer,
      progress_percentage: roadmap.progress_percentage,
      business_summary: roadmap.business_summary,
      value_proposition: roadmap.value_proposition,
      business_model_revenue: roadmap.business_model_revenue,
      capital_cost_estimation: roadmap.capital_cost_estimation,
      marketing_acquisition_strategy: roadmap.marketing_acquisition_strategy,
      operational_plan: roadmap.operational_plan,
    } : null,
  };
  const context = JSON.stringify(conversation);

  const routing = await runAgent({
    id: "router",
    systemInstruction: `${AGENT_GUARDRAILS}\n${ROUTER_INSTRUCTIONS}`,
    context,
    schema: AssistantRoutingSchema,
    maxOutputTokens: 512,
    signal,
  });
  const specialists = [...new Set(routing.specialists)];
  const analyses = await consultSpecialists(specialists, context, runAgent, signal);
  const result = await runAgent({
    id: "assistant_coordinator",
    systemInstruction: `${AGENT_GUARDRAILS}\n${COORDINATOR_INSTRUCTIONS}\n${buildAssistantSystemPrompt()}\nJawab langsung pertanyaan terbaru. Gunakan riwayat dan linked_roadmap pada data sebagai konteks. Kembalikan JSON dengan field reply.`,
    context: JSON.stringify({ conversation, specialist_analyses: analyses }),
    schema: AssistantReplySchema,
    maxOutputTokens: 4096,
    signal,
  });
  return result.reply;
}
