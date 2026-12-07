import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPublicEnv } from "@/lib/env";
import { getAccountPlanSummary } from "@/lib/subscription/entitlements";
import { SubscriptionManagerClient } from "@/components/settings/SubscriptionManagerClient";

export default async function SubscriptionSettingsPage() {
  const { isSupabaseConfigured } = getPublicEnv();
  if (!isSupabaseConfigured) {
    return (
      <SubscriptionManagerClient
        currentPlanTier="starter"
        hasRoadmap={false}
      />
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const usage = await getAccountPlanSummary(supabase, user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-[30px] font-bold text-[#172B25]">
          Langganan & Kuota
        </h1>
        <p className="mt-1 text-sm sm:text-base text-[#52645D]">
          Kelola paket dan lihat pemakaian slot roadmap.
        </p>
      </div>

      <SubscriptionManagerClient
        currentPlanTier={usage.planTier}
        hasRoadmap={Boolean(usage.roadmapId)}
      />
    </div>
  );
}

