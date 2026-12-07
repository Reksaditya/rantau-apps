import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPublicEnv } from "@/lib/env";
import { RoadmapGeneratorForm } from "@/components/roadmap/RoadmapGeneratorForm";
import type { BusinessProfile } from "@/types/database";

export default async function OnboardingPage() {
  const { isSupabaseConfigured } = getPublicEnv();
  let businessProfile: BusinessProfile | null = null;

  if (isSupabaseConfigured) {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const bpRes = await supabase
          .from("business_profiles")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle();
      businessProfile = (bpRes.data as BusinessProfile | null) ?? null;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-[30px] font-bold text-[#172B25]">
          Profil & Konteks Bisnis Anda
        </h1>
        <p className="mt-1 text-sm sm:text-base text-[#52645D]">
          Lengkapi informasi kondisi usaha Anda. Data ini menjadi dasar bagi AI
          Rintis dalam menyusun roadmap dan menjawab konsultasi harian.
        </p>
      </div>

      <RoadmapGeneratorForm
        initialProfile={businessProfile}
        mode="onboarding"
      />
    </div>
  );
}

