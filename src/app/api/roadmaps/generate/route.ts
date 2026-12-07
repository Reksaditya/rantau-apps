import { getAppSession } from "@/lib/supabase/app-session";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { GenerateRoadmapRequestSchema } from "@/lib/validations/roadmap";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkAndIncrementDailyQuota, getUserPlanTier } from "@/lib/subscription/entitlements";
import {
  generateBusinessRoadmapWithAI,
  GeminiServiceError,
} from "@/lib/ai/gemini";

export const maxDuration = 180;

export async function POST(request: Request) {
  let reservation: {
    client: ReturnType<typeof createAdminSupabaseClient>;
    userId: string;
    id: string;
  } | undefined;

  try {
    // Langkah 1: Verifikasi autentikasi pengguna
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await getAppSession(supabase);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi Anda telah berakhir. Silakan masuk kembali." },
        { status: 401 }
      );
    }

    // Langkah 2: Validasi request body menggunakan Zod
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Format permintaan JSON tidak valid." },
        { status: 400 }
      );
    }

    const parsed = GenerateRoadmapRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data formulir belum lengkap atau belum sesuai format.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { is_revision, ...input } = parsed.data;
    const [tier, latest] = await Promise.all([
      getUserPlanTier(supabase, user.id),
      supabase.from("roadmaps").select("id,business_name").eq("user_id", user.id)
        .order("version", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (latest.error) throw new Error("Gagal memeriksa roadmap akun.");
    if (latest.data && (!is_revision || tier === "starter")) {
      return NextResponse.json({ error: "Akun Anda sudah memiliki roadmap." }, { status: 409 });
    }
    if (is_revision && !latest.data) {
      return NextResponse.json({ error: "Belum ada roadmap untuk direvisi." }, { status: 404 });
    }
    if (latest.data && latest.data.business_name.trim().toLowerCase() !== input.business_name.trim().toLowerCase()) {
      return NextResponse.json({ error: "Versi baru harus menggunakan nama usaha pada roadmap aktif." }, { status: 400 });
    }
    const admin = createAdminSupabaseClient();
    if (tier === "starter") {
      const { data: id, error } = await admin.rpc("reserve_first_roadmap", { member_id: user.id });
      if (error?.code === "23505") {
        return NextResponse.json({ error: "Akun Anda sudah memiliki roadmap." }, { status: 409 });
      }
      if (error) throw new Error("Gagal menyiapkan pembuatan roadmap. Silakan coba kembali.");
      if (typeof id !== "string") {
        return NextResponse.json({ error: "Roadmap pertama Anda sedang disusun." }, { status: 409 });
      }
      reservation = { client: admin, userId: user.id, id };
    } else {
      const quota = await checkAndIncrementDailyQuota(user.id, "roadmap_generation");
      if (!quota.allowed) {
        return NextResponse.json(
          { error: "Batas pemakaian wajar pembuatan roadmap tercapai. Silakan coba lagi besok." },
          { status: 429 },
        );
      }
    }

    const aiRoadmap = await generateBusinessRoadmapWithAI(input);
    aiRoadmap.stages.sort((a, b) => a.stage_order - b.stage_order);
    const { data, error } = await admin.rpc("save_roadmap_revision", {
      member_id: user.id, is_revision, form: input, result: aiRoadmap,
    }).single<{ roadmap_id: string; version: number }>();
    if (error?.code === "23505") {
      return NextResponse.json({ error: "Akun Anda sudah memiliki roadmap." }, { status: 409 });
    }
    if (error || !data) throw new Error("Gagal menyimpan roadmap dan daftar tugas.");

    if (input.save_to_business_profile) {
      await supabase.from("business_profiles").upsert(
        {
          user_id: user.id,
          business_name: input.business_name,
          business_stage: input.business_stage,
          industry_category: input.industry_category,
          product_description: input.product_description,
          target_customer: input.target_customer,
          operational_location: input.operational_location,
          estimated_capital: input.estimated_capital,
          business_goals: input.business_goals,
          main_challenges: input.main_challenges,
          prior_experience: input.prior_experience,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

      await supabase
        .from("profiles")
        .update({
          onboarding_completed: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);
    }

    return NextResponse.json({
      message: "Roadmap berhasil disimpan.",
      roadmapId: data.roadmap_id,
      version: data.version,
    }, { status: 201 });
  } catch (error) {
    if (error instanceof GeminiServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan internal saat menyusun roadmap.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (reservation) {
      try {
        const { error } = await reservation.client.rpc("release_first_roadmap", {
          member_id: reservation.userId,
          request_id: reservation.id,
        });
        if (error) console.warn("Gagal melepaskan reservasi roadmap pertama.", error.code);
      } catch {
        console.warn("Gagal menghubungi database untuk melepaskan reservasi roadmap pertama.");
      }
    }
  }
}

