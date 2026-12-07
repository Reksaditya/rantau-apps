import { getAppSession } from "@/lib/supabase/app-session";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { UpdateConsultationStatusSchema } from "@/lib/validations/consultation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ bookingId: string }> }
) {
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

    const { bookingId } = await context.params;

    // Langkah 2: Validasi request body menggunakan Zod
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Format JSON tidak valid." },
        { status: 400 }
      );
    }

    const parsed = UpdateConsultationStatusSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data pembaruan status konsultasi tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    if (!z.uuid().safeParse(bookingId).success) {
      return NextResponse.json({ error: "Jadwal tidak ditemukan." }, { status: 404 });
    }
    const { data: updatedBooking, error } = await createAdminSupabaseClient().rpc("update_mentor_addon", {
      member_id: user.id, booking_id: bookingId, new_status: parsed.data.status,
      notes: parsed.data.meeting_notes ?? null,
    });
    if (error?.code === "P0002") {
      return NextResponse.json({ error: "Jadwal sudah ditutup atau tidak ditemukan." }, { status: 409 });
    }
    if (error || !updatedBooking) throw new Error("Gagal memperbarui jadwal.");
    return NextResponse.json({
      message:
        parsed.data.status === "cancelled"
          ? "Jadwal konsultasi telah dibatalkan."
          : "Sesi konsultasi ditandai selesai.",
      booking: updatedBooking,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memperbarui status konsultasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

