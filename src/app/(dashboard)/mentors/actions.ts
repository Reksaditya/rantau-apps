"use server";

import { getAppSession } from "@/lib/supabase/app-session";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { GroupSessionSchema, MentorFeedbackSchema } from "@/lib/validations/mentor-benefits";
import type { FormResult } from "@/components/ui/ActionForm";

export async function joinGroupSession(sessionId: string): Promise<FormResult> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return { error: "Silakan masuk kembali." };
  const parsed = z.uuid().safeParse(sessionId);
  if (!parsed.success) return { error: "Sesi tidak ditemukan." };
  if (!PLAN_ENTITLEMENTS[await getUserPlanTier(supabase, user.id)].hasGroupMentoring) {
    return { error: "Sesi grup tersedia untuk Rintis Max." };
  }
  const { error } = await createAdminSupabaseClient().rpc("join_mentor_group", {
    member_id: user.id, target_session: parsed.data,
  });
  if (error?.code === "23505") return { error: "Jatah sesi grup pada bulan jadwal ini sudah digunakan." };
  if (error?.code === "23514") return { error: "Kapasitas sesi ini sudah penuh." };
  if (error?.code === "P0002") return { error: "Sesi sudah dimulai atau tidak tersedia." };
  if (error) return { error: "Pendaftaran sesi gagal disimpan." };
  revalidatePath("/mentors/group");
  return { message: "Anda terdaftar. Tautan sesi sudah tersedia." };
}

export async function publishGroupSession(_: FormResult, form: FormData): Promise<FormResult> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return { error: "Silakan masuk kembali." };
  const startsAt = form.get("starts_at");
  const parsed = GroupSessionSchema.safeParse({
    title: form.get("title"), startsAt: typeof startsAt === "string" ? startsAt + ":00+07:00" : "",
    capacity: form.get("capacity"), meetingUrl: form.get("meeting_url"),
  });
  if (!parsed.success || new Date(parsed.data.startsAt) <= new Date()) {
    return { error: "Isi judul, jadwal mendatang dalam WIB, kapasitas 2–100 peserta, dan tautan HTTPS." };
  }
  const { data: staff } = await supabase.from("mentor_staff").select("mentor_id").eq("user_id", user.id).maybeSingle();
  if (!staff) return { error: "Akun ini tidak memiliki akses mentor." };

  const { error } = await createAdminSupabaseClient().from("mentor_group_sessions").insert({
    mentor_id: staff.mentor_id, title: parsed.data.title, starts_at: parsed.data.startsAt,
    capacity: parsed.data.capacity, meeting_url: parsed.data.meetingUrl,
  });
  if (error) return { error: "Jadwal sesi grup gagal disimpan." };
  revalidatePath("/mentors/group");
  revalidatePath("/mentors/reviews");
  return { message: "Jadwal tersedia untuk anggota Rintis Max." };
}

export async function saveMentorReview(reviewId: string, _: FormResult, form: FormData): Promise<FormResult> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return { error: "Silakan masuk kembali." };
  const parsed = z.object({ reviewId: z.uuid(), notes: MentorFeedbackSchema })
    .safeParse({ reviewId, notes: form.get("notes") });
  if (!parsed.success) return { error: "Isi catatan review dengan 10–6.000 karakter." };
  const { data: staff } = await supabase.from("mentor_staff").select("mentor_id").eq("user_id", user.id).maybeSingle();
  if (!staff) return { error: "Akun ini tidak memiliki akses mentor." };

  const { data, error } = await createAdminSupabaseClient().from("mentor_task_reviews")
    .update({ mentor_feedback: parsed.data.notes, reviewer_id: user.id, reviewed_at: new Date().toISOString() })
    .eq("id", parsed.data.reviewId).is("reviewed_at", null).select("submission_id").maybeSingle();
  if (error) return { error: "Catatan review gagal disimpan." };
  if (!data) return { error: "Permintaan review sudah ditangani atau tidak ditemukan." };
  revalidatePath("/mentors/reviews");
  revalidatePath("/roadmaps/[id]/tasks/[taskId]", "page");
  return { message: "Catatan review tersedia untuk pemilik dokumen." };
}
