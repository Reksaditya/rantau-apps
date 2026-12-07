import { getAppSession } from "@/lib/supabase/app-session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { BookConsultationSchema } from "@/lib/validations/consultation";
import {
  getUserPlanTier,
  PLAN_ENTITLEMENTS,
} from "@/lib/subscription/entitlements";

export async function POST(request: Request) {
  try {
    // Langkah 1: Verifikasi autentikasi pengguna
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await getAppSession(supabase);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi tidak valid. Silakan masuk kembali." },
        { status: 401 }
      );
    }

    // Langkah 2: Validasi request body menggunakan skema Zod
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Format permintaan JSON tidak valid." },
        { status: 400 }
      );
    }

    const parsed = BookConsultationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Formulir pemesanan konsultasi belum lengkap.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    // Langkah 3: Verifikasi entitlement paket langganan (Hanya Rintis Max)
    const planTier = await getUserPlanTier(supabase, user.id);
    const entitlement = PLAN_ENTITLEMENTS[planTier];

    if (!entitlement.canBookMentor) {
      return NextResponse.json(
        {
          error:
            "Pemesanan sesi konsultasi 1-on-1 bersama Mentor tersedia khusus untuk pelanggan paket Rintis Max. Silakan tingkatkan paket Anda pada menu Langganan.",
        },
        { status: 403 }
      );
    }

    const { mentor_id, availability_id, business_topic, question_notes } = parsed.data;
    const { data: booking, error } = await createAdminSupabaseClient().rpc("book_mentor_addon", {
      member_id: user.id, target_mentor: mentor_id, target_slot: availability_id,
      topic: business_topic, notes: question_notes ?? "",
    });
    if (error?.code === "P0002" || error?.code === "23505") {
      return NextResponse.json({ error: "Slot mentor sudah terisi atau sudah lewat." }, { status: 409 });
    }
    if (error?.code === "42501") {
      return NextResponse.json({ error: "Add-on ini tersedia untuk Rintis Max." }, { status: 403 });
    }
    if (error || !booking) throw new Error("Gagal memesan sesi 1-on-1.");
    return NextResponse.json({ message: "Jadwal add-on 1-on-1 dikonfirmasi.", booking }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memproses pemesanan konsultasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

