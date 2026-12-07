import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanTier, UsageFeatureKey } from "@/types/database";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { PLAN_ENTITLEMENTS } from "./plans";

export { PLAN_ENTITLEMENTS } from "./plans";

export function getJakartaDateString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

export async function getUserPlanTier(supabase: SupabaseClient, userId: string): Promise<PlanTier> {
  const { data, error } = await supabase.from("subscriptions").select("plan_tier, status")
    .eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Gagal memeriksa paket langganan.");
  if (data?.status === "active" && (data.plan_tier === "growth" || data.plan_tier === "max")) {
    return data.plan_tier;
  }
  return "starter";
}

export async function checkAndIncrementDailyQuota(
  userId: string,
  featureKey: UsageFeatureKey,
) {
  const { data, error } = await createAdminSupabaseClient().rpc("check_and_increment_quota", {
    p_user_id: userId, p_feature_key: featureKey, p_daily_limit: 0,
  });
  if (error || typeof data?.[0]?.allowed !== "boolean") {
    throw new Error("Gagal memeriksa batas pemakaian AI.");
  }
  return { allowed: data[0].allowed as boolean };
}

export async function getRoadmapSlot(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase.from("roadmaps").select("id")
    .eq("user_id", userId).order("version", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Gagal memeriksa slot roadmap.");
  return (data?.id as string | undefined) ?? null;
}

export async function getAccountPlanSummary(supabase: SupabaseClient, userId: string) {
  const [planTier, roadmapId] = await Promise.all([
    getUserPlanTier(supabase, userId), getRoadmapSlot(supabase, userId),
  ]);
  return { planTier, entitlement: PLAN_ENTITLEMENTS[planTier], roadmapId };
}
