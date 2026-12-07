import { getAppSession } from "@/lib/supabase/app-session";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(_: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return new Response("Silakan masuk kembali.", { status: 401 });
  const id = z.uuid().safeParse((await params).reviewId);
  if (!id.success) return new Response("Permintaan review tidak ditemukan.", { status: 404 });
  const { data: staff } = await supabase.from("mentor_staff").select("mentor_id").eq("user_id", user.id).maybeSingle();
  if (!staff) return new Response("Akses mentor diperlukan.", { status: 403 });
  const { data: review } = await supabase.from("mentor_task_reviews").select("submission_id,user_id")
    .eq("id", id.data).is("reviewed_at", null).maybeSingle();
  if (!review) return new Response("Review tidak ditemukan.", { status: 404 });
  const { data } = await createAdminSupabaseClient().from("task_submissions").select("mime_type,document")
    .eq("id", review.submission_id).eq("user_id", review.user_id).maybeSingle();
  if (!data) return new Response("Dokumen tidak ditemukan.", { status: 404 });
  const isPdf = data.mime_type === "application/pdf";
  return new Response(Uint8Array.from(Buffer.from(data.document, "base64")), { headers: {
    "Content-Type": isPdf ? "application/pdf" : "text/plain; charset=utf-8",
    "Content-Disposition": 'attachment; filename="dokumen-tugas.' + (isPdf ? "pdf" : "txt") + '"',
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  } });
}
