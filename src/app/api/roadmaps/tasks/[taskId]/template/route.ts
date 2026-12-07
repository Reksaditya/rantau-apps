import { getAppSession } from "@/lib/supabase/app-session";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { findOwnedRoadmapTask } from "@/lib/roadmap/task-access";

export async function GET(_: Request, { params }: { params: Promise<{ taskId: string }> }) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await getAppSession(supabase);
  if (!user) return new Response("Silakan masuk kembali.", { status: 401 });
  const id = z.uuid().safeParse((await params).taskId);
  if (!id.success) return new Response("Tugas tidak ditemukan.", { status: 404 });
  const { task, error } = await findOwnedRoadmapTask(supabase, user.id, id.data);
  if (error) return new Response("Gagal memuat template.", { status: 500 });
  if (!task) return new Response("Tugas tidak ditemukan.", { status: 404 });
  const document = [
    `# ${task.title}`, "", "## Tujuan tugas", task.stage.goal, "",
    "## Panduan pengerjaan", task.description, "",
    "## Hasil yang diharapkan", task.expected_output, "",
    "## Indikator keberhasilan", task.success_indicator, "",
    "## Hasil pekerjaan", "[Tulis hasil sesuai panduan di atas.]", "",
    "## Bukti dan sumber", "[Cantumkan data, hasil uji, atau referensi yang mendukung.]", "",
    "## Kendala dan langkah berikutnya", "[Catat yang masih perlu diperbaiki.]",
  ].join("\n");
  return new Response(document, { headers: {
    "Content-Type": "text/markdown; charset=utf-8",
    "Content-Disposition": 'attachment; filename="template-tugas-rintis.md"',
    "Cache-Control": "private, no-store",
  } });
}
