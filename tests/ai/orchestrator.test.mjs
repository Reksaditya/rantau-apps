import assert from "node:assert/strict";
import { test } from "node:test";
import { runAssistantWorkflow, runRoadmapWorkflow } from "@/lib/ai/orchestrator";
import { RoadmapAIResponseSchema } from "@/lib/validations/roadmap";

const analysis = {
  assessment: "Uji permintaan pelanggan sebelum menambah kapasitas usaha.",
  recommendations: ["Wawancarai lima pelanggan.", "Catat biaya setiap produk."],
  risks: ["Permintaan belum terbukti."],
  assumptions: ["Modal tersedia untuk uji kecil."],
};
const input = {
  business_name: "Katering Rumahan", business_stage: "not_started",
  industry_category: "Kuliner", product_description: "Katering makan siang rumahan berdasarkan pesanan.",
  target_customer: "Pekerja kantor sekitar", operational_location: "Bandung",
  estimated_capital: "Rp2 juta", business_goals: "Mendapat pelanggan pertama.",
  main_challenges: "Belum mengetahui permintaan pasar.", prior_experience: "Belum pernah",
};
const narrative = "Uji usaha dengan skala kecil dan validasi asumsi melalui pelanggan.";
const roadmap = {
  title: "Roadmap Katering Rumahan",
  ...Object.fromEntries([
    "business_summary", "problem_opportunity_analysis", "target_market_analysis",
    "validation_or_evaluation", "value_proposition", "business_model_revenue",
    "capital_cost_estimation", "marketing_acquisition_strategy", "operational_plan",
  ].map((field) => [field, narrative])),
  stages: Array.from({ length: 5 }, (_, index) => ({
    stage_order: index + 1, title: `Tahap ${index + 1}`, goal: narrative,
    description: narrative, estimated_duration: "1 minggu",
    tasks: Array.from({ length: 3 }, () => ({
      title: "Uji asumsi usaha", description: narrative, priority: "high",
      estimated_duration: "1 hari", expected_output: "Catatan pengujian",
      success_indicator: "Lima tanggapan pelanggan", dependency: "Tidak ada",
    })),
  })),
  risks_and_mitigation: Array.from({ length: 2 }, () => ({
    risk: "Modal terbatas", impact: "high", mitigation: "Uji dengan pesanan kecil",
  })),
  next_priority_actions: ["Wawancarai pelanggan", "Hitung biaya produk", "Uji pesanan awal"],
  disclaimer_note: "Semua angka adalah estimasi awal yang perlu diverifikasi di lapangan.",
};
const signal = () => new AbortController().signal;

test("roadmap routes selected specialists in parallel, then hands the draft to the reviewer", async () => {
  const calls = [];
  const releases = [];
  const reviewed = structuredClone(roadmap);
  reviewed.stages[0].tasks[0].title = "Wawancarai calon pelanggan";
  const pending = runRoadmapWorkflow(input, async (request) => {
    calls.push(request.id);
    if (calls.length === 1) {
      assert.equal(request.id, "roadmap_coordinator");
      assert.deepEqual(JSON.parse(request.context).business_profile, input);
      return request.schema.parse({ specialists: ["market", "marketing", "operations", "market"] });
    }
    if (request.id === "roadmap_coordinator") {
      const context = JSON.parse(request.context);
      assert.deepEqual(context.business_profile, input);
      assert.deepEqual(context.specialist_analyses.map((item) => item.specialist), ["market", "marketing", "operations"]);
      assert.ok(context.specialist_analyses.every((item) => item.analysis.assessment === analysis.assessment));
      return request.schema.parse(roadmap);
    }
    if (request.id === "roadmap_reviewer") {
      assert.deepEqual(JSON.parse(request.context).draft_roadmap, roadmap);
      return request.schema.parse(reviewed);
    }
    await new Promise((resolve) => releases.push(resolve));
    return request.schema.parse(analysis);
  }, signal());
  await Promise.resolve();
  assert.deepEqual(calls, ["roadmap_coordinator", "market", "marketing", "operations"]);
  releases.forEach((resolve) => resolve());
  assert.deepEqual(await pending, {
    ...reviewed, next_priority_actions: reviewed.stages[0].tasks.map((task) => task.title),
  });
  assert.deepEqual(calls.slice(-2), ["roadmap_coordinator", "roadmap_reviewer"]);
});

test("chat routes only to selected unique specialists, preserves newest history, and strips owner metadata", async () => {
  const calls = [];
  const history = Array.from({ length: 14 }, (_, index) => ({ role: "user", content: `Pesan ${index}` }));
  const result = await runAssistantWorkflow({
    userMessage: "Bagaimana menentukan harga?", history,
    linkedRoadmap: { ...input, ...roadmap, id: "private-roadmap-id", user_id: "private-owner-id", progress_percentage: 20 },
  }, async (request) => {
    calls.push(request.id);
    assert.ok(!request.context.includes("private-owner-id"));
    assert.ok(!request.context.includes("private-roadmap-id"));
    const context = JSON.parse(request.context);
    const conversation = context.conversation ?? context;
    assert.deepEqual(conversation.recent_history, history.slice(-10));
    assert.equal(conversation.linked_roadmap.estimated_capital, input.estimated_capital);
    if (request.id === "router") return request.schema.parse({ specialists: ["finance", "finance"] });
    if (request.id === "assistant_coordinator") {
      assert.equal(context.specialist_analyses.length, 1);
      return request.schema.parse({ reply: "Hitung biaya per porsi sebelum menentukan margin." });
    }
    return request.schema.parse(analysis);
  }, signal());
  assert.deepEqual(calls, ["router", "finance", "assistant_coordinator"]);
  assert.match(result, /biaya per porsi/);
});

test("chat can consult two different specialists without a linked roadmap", async () => {
  const calls = [];
  await runAssistantWorkflow({ userMessage: "Harga dan promosi?", history: [] }, async (request) => {
    calls.push(request.id);
    if (request.id === "router") return request.schema.parse({ specialists: ["market", "finance"] });
    if (request.id === "assistant_coordinator") return request.schema.parse({ reply: "Uji promosi sesuai margin." });
    return request.schema.parse(analysis);
  }, signal());
  assert.deepEqual(calls, ["router", "market", "finance", "assistant_coordinator"]);
});

test("invalid routing cannot select an arbitrary agent or start specialists", async () => {
  const calls = [];
  await assert.rejects(runAssistantWorkflow({ userMessage: "Halo", history: [] }, async (request) => {
    calls.push(request.id);
    return request.schema.parse({ specialists: ["admin"] });
  }, signal()));
  assert.deepEqual(calls, ["router"]);
});

test("a failed specialist prevents synthesis of a partial roadmap", async () => {
  const calls = [];
  await assert.rejects(runRoadmapWorkflow(input, async (request) => {
    calls.push(request.id);
    if (calls.length === 1) return request.schema.parse({ specialists: ["finance"] });
    if (request.id === "finance") throw new Error("Provider unavailable");
    return request.schema.parse(analysis);
  }, signal()), /Provider unavailable/);
  assert.deepEqual(calls, ["roadmap_coordinator", "finance"]);
});

test("a failed review never returns the coordinator draft as the final roadmap", async () => {
  await assert.rejects(runRoadmapWorkflow(input, async (request) => {
    if (request.id === "roadmap_reviewer") throw new Error("Review unavailable");
    if (request.schema === RoadmapAIResponseSchema) return request.schema.parse(roadmap);
    if (request.id === "roadmap_coordinator") return request.schema.parse({ specialists: ["operations"] });
    return request.schema.parse(analysis);
  }, signal()), /Review unavailable/);
});

test("roadmap rejects too few stages/tasks and duplicate or skipped stage order", () => {
  assert.equal(RoadmapAIResponseSchema.safeParse(roadmap).success, true);
  assert.equal(RoadmapAIResponseSchema.safeParse({ ...roadmap, stages: roadmap.stages.slice(0, 4) }).success, false);
  for (const stage_order of [1, 7]) {
    const invalid = structuredClone(roadmap);
    invalid.stages[4].stage_order = stage_order;
    assert.equal(RoadmapAIResponseSchema.safeParse(invalid).success, false);
  }
  const invalid = structuredClone(roadmap);
  invalid.stages[0].tasks.pop();
  assert.equal(RoadmapAIResponseSchema.safeParse(invalid).success, false);
});
