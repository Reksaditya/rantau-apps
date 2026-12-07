import { getAppSession } from "@/lib/supabase/app-session";
import { NextResponse } from "next/server";
import { z } from "zod";
import { GeminiServiceError, reviewTaskWithAI } from "@/lib/ai/gemini";
import { findOwnedRoadmapTask } from "@/lib/roadmap/task-access";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getUserPlanTier } from "@/lib/subscription/entitlements";
import { maxTaskFileSize, TaskUploadSchema } from "@/lib/validations/task-submission";

export const maxDuration = 90;

export async function POST(request: Request, { params }: { params: Promise<{ taskId: string }> }) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return NextResponse.json({ error: "Silakan masuk kembali." }, { status: 401 });
  const taskId = z.uuid().safeParse((await params).taskId);
  if (!taskId.success) return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  if (Number(request.headers.get("content-length")) > maxTaskFileSize + 16384) {
    return NextResponse.json({ error: "Ukuran dokumen maksimal 2 MB." }, { status: 413 });
  }

  const body = await request.formData().catch(() => null);
  const upload = TaskUploadSchema.safeParse(body?.get("document"));
  if (!upload.success) {
    return NextResponse.json({ error: "Pilih dokumen TXT, Markdown, atau PDF dengan ukuran maksimal 2 MB." }, { status: 400 });
  }
  const [{ task, error: taskError }, planTier] = await Promise.all([
    findOwnedRoadmapTask(supabase, user.id, taskId.data),
    getUserPlanTier(supabase, user.id),
  ]);
  if (taskError) return NextResponse.json({ error: "Gagal memuat tugas." }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Tugas tidak ditemukan." }, { status: 404 });
  if (planTier === "starter" && task.stage.stage_order !== 1) {
    return NextResponse.json({ error: "Starter dapat mengirim tugas tahap 1." }, { status: 403 });
  }

  const bytes = Buffer.from(await upload.data.arrayBuffer());
  const isPdf = upload.data.name.toLowerCase().endsWith(".pdf");
  const plainText = isPdf ? "" : bytes.toString("utf8").trim();
  if ((isPdf && bytes.subarray(0, 5).toString() !== "%PDF-")
    || (!isPdf && (plainText.length < 10 || plainText.length > 30_000 || /[\u0000\uFFFD]/.test(plainText)))) {
    return NextResponse.json({ error: "Unggah PDF yang valid atau dokumen UTF-8 berisi 10–30.000 karakter." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const document = bytes.toString("base64");
  const { data: submissionId, error } = await admin.rpc("reserve_task_submission", {
    member_id: user.id, target_task: task.id,
    upload_name: upload.data.name.slice(0, 160), upload_type: isPdf ? "application/pdf" : "text/plain",
    upload_data: document,
  });
  if (error || !submissionId) {
    const message = error?.code === "23505" ? "Pengiriman untuk tugas ini sudah digunakan."
      : error?.message === "growth_submission_limit" ? "Tiga kesempatan kirim ulang hari ini sudah digunakan."
      : error?.code === "54000" ? "Batas pemakaian wajar tercapai. Silakan coba lagi besok."
      : error?.code === "55006" ? "Dokumen sebelumnya sedang dinilai."
      : error?.code === "42501" ? "Pengiriman tugas ini tidak tersedia pada paket Anda." : "Pengiriman tugas gagal diproses.";
    const status = error?.code === "54000" ? 429 : error?.code === "42501" ? 403
      : error?.code === "23505" || error?.code === "55006" ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }

  try {
    const { data: previous, error: previousError } = await admin.from("task_submissions")
      .select("feedback,mime_type,document").eq("user_id", user.id).eq("task_id", task.id).not("feedback", "is", null)
      .order("submitted_at", { ascending: false }).limit(1).maybeSingle();
    if (previousError) throw new Error("Gagal memuat revisi sebelumnya.");
    const feedback = await reviewTaskWithAI({
      task: { title: task.title, description: task.description, output: task.expected_output, criterion: task.success_indicator },
      plainText, pdf: isPdf ? document : undefined,
      previous: previous ? {
        feedback: previous.feedback,
        pdf: previous.mime_type === "application/pdf" ? previous.document : undefined,
        plainText: previous.mime_type === "text/plain" ? Buffer.from(previous.document, "base64").toString("utf8").trim() : undefined,
      } : undefined,
    });
    const { data: saved, error: saveError } = await admin.from("task_submissions").update({ feedback })
      .eq("id", submissionId).eq("user_id", user.id).is("feedback", null).select("id").single();
    if (saveError || !saved) throw new Error("Gagal menyimpan hasil penilaian.");
    return NextResponse.json({ message: "Dokumen tersimpan dan feedback AI tersedia." }, { status: 201 });
  } catch (reason) {
    await admin.from("task_submissions").delete().eq("id", submissionId).eq("user_id", user.id).is("feedback", null);
    return NextResponse.json({
      error: reason instanceof GeminiServiceError ? reason.message : "Pengiriman gagal. Silakan coba kembali.",
    }, { status: reason instanceof GeminiServiceError ? reason.statusCode : 500 });
  }
}
