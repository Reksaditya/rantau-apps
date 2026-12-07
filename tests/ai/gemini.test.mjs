import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { generateAssistantReplyWithAI, generateBusinessRoadmapWithAI, GeminiServiceError } from "@/lib/ai/gemini";

let previousKey;
beforeEach(() => {
  previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key-no-real-requests";
});
afterEach(() => {
  mock.restoreAll();
  mock.timers.reset();
  if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = previousKey;
});

const send = () => generateAssistantReplyWithAI({ userMessage: "Bagaimana menguji harga?", history: [] });
const response = (text) => new Response(JSON.stringify({
  candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }],
}), { status: 200, headers: { "Content-Type": "application/json" } });

test("Gemini transport sends JSON Schema, validates each result, and completes chat", async () => {
  const requests = [];
  mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(new URL(url).hostname, "generativelanguage.googleapis.com");
    const body = JSON.parse(init.body);
    requests.push(body);
    const schema = body.generationConfig.responseJsonSchema;
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    assert.equal("temperature" in body.generationConfig, false);
    if (schema.properties.specialists) return response(JSON.stringify({ specialists: ["finance"] }));
    if (schema.properties.reply) return response(JSON.stringify({ reply: "Hitung biaya lalu uji harga dengan pesanan kecil." }));
    return response(JSON.stringify({
      assessment: "Modal perlu dialokasikan untuk uji harga awal.",
      recommendations: ["Hitung biaya per produk.", "Uji harga ke calon pembeli."],
      risks: ["Margin belum menutup biaya."], assumptions: [],
    }));
  });
  assert.match(await send(), /Hitung biaya/);
  assert.equal(requests.length, 3);
});

for (const [status, providerMessage, code] of [
  [400, "API_KEY_INVALID", "AI_CREDENTIALS"],
  [400, "Schema rejected", "AI_REQUEST"],
  [403, "Permission denied", "AI_ACCESS"],
  [404, "Model unavailable", "AI_MODEL"],
  [503, "Service unavailable", "AI_UNAVAILABLE"],
]) {
  test(`Gemini classifies provider HTTP ${status} as ${code} without copying the raw error`, async () => {
    const report = mock.method(console, "warn", () => {});
    mock.method(globalThis, "fetch", async () => Response.json({
      error: { code: status, message: providerMessage + " sensitive-provider-details" },
    }, { status }));

    await assert.rejects(generateBusinessRoadmapWithAI({ business_name: "Uji katering" }), (error) =>
      error instanceof GeminiServiceError && error.code === code && error.statusCode === 502 &&
      !error.message.includes("sensitive-provider-details"));
    assert.deepEqual(report.mock.calls[0].arguments, [
      "Gemini request failed", { agent: "roadmap_coordinator", providerStatus: status, code },
    ]);
  });
}

test("Gemini rate limit maps to 429 without automatic retry or leaked provider details", async () => {
  const fetch = mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({
    error: { code: 429, message: "sensitive-provider-details", status: "RESOURCE_EXHAUSTED" },
  }), { status: 429, headers: { "Content-Type": "application/json" } }));
  await assert.rejects(send(), (error) => error instanceof GeminiServiceError && error.statusCode === 429 && !error.message.includes("sensitive"));
  assert.equal(fetch.mock.callCount(), 1);
});

for (const text of ["not-json", JSON.stringify({ specialists: ["admin"] }), ""]) {
  test(`Gemini rejects invalid output (${text || "empty"}) before invoking specialists`, async () => {
    const fetch = mock.method(globalThis, "fetch", async () => response(text));
    await assert.rejects(send(), (error) => error instanceof GeminiServiceError && error.statusCode === 502);
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test("provider timeout maps to a safe 502", async () => {
  mock.method(globalThis, "fetch", async () => { throw new Error("Request timed out"); });
  await assert.rejects(send(), (error) => error instanceof GeminiServiceError && error.statusCode === 502 && /batas waktu/.test(error.message));
});

test("missing API key returns configuration error without a network request", async () => {
  delete process.env.GEMINI_API_KEY;
  const fetch = mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected request"); });
  await assert.rejects(send(), (error) => error instanceof GeminiServiceError && error.statusCode === 500 && /GEMINI_API_KEY/.test(error.message));
  assert.equal(fetch.mock.callCount(), 0);
});

test("large roadmap schema stays structural at provider and full Zod validation still rejects incomplete output", async () => {
  let coordinatorReached = false;
  mock.method(globalThis, "fetch", async (_url, init) => {
    const schema = JSON.parse(init.body).generationConfig.responseJsonSchema;
    assert.ok(!JSON.stringify(schema).includes("minItems"));
    assert.ok(!JSON.stringify(schema).includes("maxItems"));
    if (schema.properties.specialists) {
      return response(JSON.stringify({ specialists: ["marketing"] }));
    }
    if (schema.properties.title) {
      coordinatorReached = true;
      assert.equal(schema.properties.stages.items.properties.tasks.items.properties.priority.type, "string");
      return response(JSON.stringify({ title: "Incomplete roadmap" }));
    }
    return response(JSON.stringify({
      assessment: "Analisis awal perlu divalidasi dengan pelanggan.",
      recommendations: ["Uji pesanan kecil.", "Catat biaya bahan."],
      risks: ["Permintaan belum terbukti."], assumptions: [],
    }));
  });
  await assert.rejects(generateBusinessRoadmapWithAI({ business_name: "Uji katering" }),
    (error) => error instanceof GeminiServiceError && error.statusCode === 502 && /format/.test(error.message));
  assert.equal(coordinatorReached, true);
});

test("workflow deadline aborts a pending Gemini request", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let requestSignal;
  mock.method(globalThis, "fetch", async (_url, init) => {
    requestSignal = init.signal;
    return new Promise((_resolve, reject) => {
      requestSignal.addEventListener("abort", () => reject(new Error("Request aborted")), { once: true });
    });
  });
  const pending = send();
  await setImmediate();
  assert.ok(requestSignal);
  const rejection = assert.rejects(pending,
    (error) => error instanceof GeminiServiceError && error.statusCode === 502 && /batas waktu/.test(error.message));
  mock.timers.tick(60000);
  await rejection;
  assert.equal(requestSignal.aborted, true);
});
