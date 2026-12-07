import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getAccountPlanSummary } from "@/lib/subscription/entitlements";
import { RoadmapGeneratorForm } from "@/components/roadmap/RoadmapGeneratorForm";
import type { BusinessProfile } from "@/types/database";

export default async function NewRoadmapPage({ searchParams }: {
  searchParams: Promise<{ versi?: string }>;
}) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { versi } = await searchParams;
  const { entitlement, roadmapId } = await getAccountPlanSummary(supabase, user.id);
  const isRevision = versi === "baru" && Boolean(roadmapId);
  if (roadmapId && (!isRevision || !entitlement.hasVersionHistory)) redirect(`/roadmaps/${roadmapId}`);

  let initialProfile: Partial<BusinessProfile> | null;
  if (roadmapId) {
    const { data, error } = await supabase.rpc("read_full_roadmap", { document_id: roadmapId })
      .select("business_name,input_payload").maybeSingle();
    if (error || !data) notFound();
    initialProfile = { ...data.input_payload, business_name: data.business_name };
  } else {
    const { data, error } = await supabase.from("business_profiles").select("*")
      .eq("user_id", user.id).maybeSingle<BusinessProfile>();
    if (error) throw new Error("Gagal memuat profil usaha.");
    initialProfile = data;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#172B25] sm:text-[30px]">
          {isRevision ? "Buat Versi Baru Roadmap" : "Susun Roadmap Bisnis"}
        </h1>
        <p className="mt-1 text-sm text-[#52645D]">
          {isRevision ? "Perbarui kondisi dan target usaha. Versi sebelumnya tetap tersedia di riwayat."
            : entitlement.tier === "starter"
              ? "Buat satu roadmap gratis dengan ringkasan bisnis dan tiga tahap awal."
              : "Ceritakan kondisi usaha agar Rintis dapat menyusun strategi dan langkah kerja."}
        </p>
      </div>
      <RoadmapGeneratorForm initialProfile={initialProfile} mode="generate_roadmap" isRevision={isRevision} />
    </div>
  );
}
