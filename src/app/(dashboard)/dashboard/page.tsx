import Link from "next/link";
import {
  Calendar,
  MessagesSquare,
  Briefcase,
  CheckCircle2,
  Map,
} from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPublicEnv } from "@/lib/env";
import { getJakartaDateString, getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { getTaskProgressPercentage } from "@/lib/roadmap/progress";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/AlertBanner";
import type {
  BusinessProfile,
  ConsultationBooking,
  ForumPost,
  Roadmap,
  RoadmapStage,
  RoadmapTask,
} from "@/types/database";

const STAGE_LABELS: Record<string, string> = {
  not_started: "Belum Dimulai",
  starting: "Sedang Dirintis",
  running: "Sudah Berjalan",
};

export default async function DashboardPage() {
  const { isSupabaseConfigured } = getPublicEnv();
  if (!isSupabaseConfigured) {
    return (
      <EmptyState
        title="Ruang Kerja Siap Dihubungkan"
        description="Isi kredensial Supabase dan Gemini API pada .env.local untuk mulai membuat roadmap bisnis dan berdiskusi dengan asisten AI."
        actionLabel="Lihat Paket Langganan"
        actionHref="/pricing"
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

  const [
    profileRes,
    businessProfileRes,
    planTier,
    latestRoadmapRes,
    recentForumRes,
    upcomingBookingRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("business_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    getUserPlanTier(supabase, user.id),
    supabase
      .from("roadmaps")
      .select("id,title,business_name,business_stage,industry_category,business_summary,operational_location,version")
      .eq("user_id", user.id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("forum_posts")
      .select(
        `
        id, title, comments_count, upvotes_count, created_at,
        category:forum_categories!forum_posts_category_id_fkey(name)
      `
      )
      .order("created_at", { ascending: false })
      .limit(3),
    supabase
      .from("consultation_bookings")
      .select(
        `
        *,
        mentor:mentors!consultation_bookings_mentor_id_fkey(full_name, role_headline, session_duration_minutes),
        availability:mentor_availability!consultation_bookings_availability_id_fkey(slot_start, slot_end)
      `
      )
      .eq("user_id", user.id)
      .eq("status", "confirmed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const metadataName = user.user_metadata?.full_name;
  const fullName = profileRes.data?.full_name?.trim()
    || (typeof metadataName === "string" ? metadataName.trim() : "");
  const firstName = fullName.split(/\s+/)[0] || "User";

  const plan = PLAN_ENTITLEMENTS[planTier];
  const businessProfile = businessProfileRes.data as BusinessProfile | null;
  const latestRoadmap = latestRoadmapRes.data as Roadmap | null;
  const recentPosts = (recentForumRes.data ?? []) as unknown as ForumPost[];
  const upcomingBooking =
    upcomingBookingRes.data as ConsultationBooking | null;

  if (businessProfileRes.error || latestRoadmapRes.error) {
    throw new Error("Gagal memuat profil usaha atau roadmap.");
  }
  const businessName = businessProfile?.business_name || latestRoadmap?.business_name;
  const description = (businessProfile?.product_description || latestRoadmap?.business_summary || "").trim();
  const descriptionWords = description.split(/\s+/);
  const businessDescription = descriptionWords.length > 150
    ? descriptionWords.slice(0, 150).join(" ") + "…"
    : description;

  let stages: RoadmapStage[] = [];
  let tasks: RoadmapTask[] = [];
  if (latestRoadmap) {
    const [stagesRes, tasksRes] = await Promise.all([
      supabase
        .from("roadmap_stages")
        .select("*")
        .eq("roadmap_id", latestRoadmap.id)
        .eq("user_id", user.id)
        .order("stage_order", { ascending: true }),
      supabase
        .from("roadmap_tasks")
        .select("*")
        .eq("roadmap_id", latestRoadmap.id)
        .eq("user_id", user.id)
        .order("task_order", { ascending: true }),
    ]);
    if (stagesRes.error || tasksRes.error) throw new Error("Gagal memuat progres tugas.");
    stages = (stagesRes.data ?? []) as RoadmapStage[];
    tasks = (tasksRes.data ?? []) as RoadmapTask[];
  }

  const completedTasksCount = tasks.filter(
    (t) => t.status === "completed"
  ).length;
  const activeTasks = tasks.filter((task) => task.status === "in_progress");
  const totalTasksCount = tasks.length;
  const visibleProgress = getTaskProgressPercentage(completedTasksCount, totalTasksCount);
  const today = getJakartaDateString();
  const weekAhead = new Date(today + "T00:00:00Z");
  weekAhead.setUTCDate(weekAhead.getUTCDate() + 7);
  const reminders = tasks.filter((task) =>
    task.status !== "completed" && task.due_on && task.due_on <= weekAhead.toISOString().slice(0, 10)
  ).sort((a, b) => (a.due_on ?? "").localeCompare(b.due_on ?? ""));
  const reminderDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="border-b border-border-base pt-1 pb-6 sm:pt-2 sm:pb-8">
        <h1 className="font-heading text-3xl font-bold leading-tight text-text-primary [overflow-wrap:anywhere] sm:text-4xl">
          <span className="block">Halo, {firstName}!</span>
          <span className="block">Selamat Datang Kembali.</span>
        </h1>
        <p className="mt-2 text-sm text-text-secondary sm:mt-3">{plan.name}</p>
      </header>

      <section aria-labelledby="business-profile-title" className="w-full rounded-xl border border-border-base bg-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="business-profile-title" className="text-sm font-semibold text-text-secondary">Profil Usaha</h2>
          <Link href="/onboarding" className="text-sm font-semibold text-primary-hover hover:underline">
            {businessProfile ? "Perbarui profil" : "Lengkapi profil"}
          </Link>
        </div>

        <p className="mt-2 font-heading text-2xl font-bold leading-tight [overflow-wrap:anywhere] sm:text-4xl">
          {businessName || "Profil usaha belum diisi"}
        </p>
        <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-text-secondary [overflow-wrap:anywhere] sm:text-base">
          {businessDescription || "Tambahkan deskripsi singkat tentang produk atau jasa Anda."}
        </p>

        <div className="mt-6 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            <p id="business-task-progress" className="font-semibold">Progres Eksekusi Tugas</p>
            <p className="font-semibold tabular-nums text-primary-hover">{visibleProgress}%</p>
          </div>
          <div
            role="progressbar"
            aria-labelledby="business-task-progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={visibleProgress}
            aria-valuetext={completedTasksCount + " dari " + totalTasksCount + " tugas selesai"}
            className="h-2.5 overflow-hidden rounded-full bg-[#EEF2F0]"
          >
            <div className="h-full rounded-full bg-[#1B8366]" style={{ width: visibleProgress + "%" }} />
          </div>
          <p className="text-xs tabular-nums text-text-secondary">
            {completedTasksCount} dari {totalTasksCount} tugas selesai
          </p>
        </div>

        <div className="mt-5 space-y-2">
          <h3 className="text-sm font-semibold">Tugas yang dikerjakan saat ini</h3>
          {activeTasks.length ? (
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {activeTasks.map((task) => (
                <li key={task.id} className="min-w-0">
                  <Link
                    href={'/roadmaps/' + task.roadmap_id + '/tasks/' + task.id}
                    className="font-medium text-primary-hover underline decoration-[#B7DCCF] underline-offset-4 [overflow-wrap:anywhere] hover:decoration-current"
                  >
                    {task.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-text-secondary">Belum ada tugas yang sedang dikerjakan.</p>
          )}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-border-base bg-surface p-5">
          <h2 className="text-lg">Lencana progres</h2>
          {completedTasksCount > 0 ? <div className="flex flex-wrap gap-2">
            <Badge variant="completed">Tugas pertama selesai</Badge>
            {visibleProgress >= 50 && <Badge variant="completed">Setengah jalan</Badge>}
            {visibleProgress === 100 && <Badge variant="completed">Semua tugas terbuka selesai</Badge>}
          </div> : <p className="text-sm text-text-secondary">Selesaikan tugas pertama untuk mendapatkan lencana.</p>}
        </div>
        <div className="space-y-3 rounded-xl border border-border-base bg-surface p-5">
          <h2 className="text-lg">Pengingat tugas</h2>
          {reminders.length ? <ul className="space-y-2">
            {reminders.map((task) => <li key={task.id} className="flex flex-wrap justify-between gap-2 text-sm">
              <Link className="font-semibold text-primary-hover hover:underline"
                href={'/roadmaps/' + task.roadmap_id + '/tasks/' + task.id}>{task.title}</Link>
              <span className="text-text-secondary">
                {task.due_on && reminderDate.format(new Date(task.due_on + "T00:00:00Z"))}
                {task.due_on && task.due_on < today && " · Terlewat"}
              </span>
            </li>)}
          </ul> : <p className="text-sm text-text-secondary">Belum ada tugas yang jatuh tempo dalam tujuh hari ke depan.</p>}
        </div>
      </section>

      {/* Main Active Roadmap Card */}
      {latestRoadmap ? (
        <section className="rounded-xl border border-[#E1E8E4] bg-[#FFFFFF] p-6 space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E1E8E4] pb-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F4F0] text-[#1B8366]">
                <Map className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-xl font-bold text-[#172B25]">
                    {latestRoadmap.title}
                  </h2>
                  {plan.hasVersionHistory && <Badge variant="neutral">Versi {latestRoadmap.version}</Badge>}
                </div>
                <p className="mt-0.5 text-sm text-[#52645D]">
                  {latestRoadmap.operational_location}
                </p>
              </div>
            </div>
            <Badge variant="primary">
              {latestRoadmap.industry_category} •{" "}
              {STAGE_LABELS[latestRoadmap.business_stage]}
            </Badge>
          </div>

          {/* Vertical Stepper Preview of Stages */}
          <div className="space-y-3">
            {stages.slice(0, 4).map((stage, idx) => {
              const stageTasks = tasks.filter((t) => t.stage_id === stage.id);
              const allDone =
                stageTasks.length > 0 &&
                stageTasks.every((t) => t.status === "completed");
              const anyInProgress = stageTasks.some(
                (t) => t.status === "in_progress" || t.status === "completed"
              );

              return (
                <div
                  key={stage.id}
                  className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3.5 ${
                    allDone
                      ? "border-[#B7DCCF] bg-[#E8F4F0]/35"
                      : "border-[#E1E8E4] bg-[#F8FAF9]"
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        allDone || idx === 0
                          ? "bg-[#1B8366] text-[#FFFFFF]"
                          : "bg-[#FFFFFF] border border-[#C8D4CE] text-[#172B25]"
                      }`}
                    >
                      {allDone ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        stage.stage_order
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#172B25]">
                        {stage.title}
                      </p>
                      <p className="truncate text-xs text-[#52645D]">
                        {stage.goal}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {allDone ? (
                      <Badge variant="completed">Selesai</Badge>
                    ) : anyInProgress ? (
                      <Badge variant="in_progress">Sedang Dikerjakan</Badge>
                    ) : (
                      <Badge variant="neutral">Belum Dimulai</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href={`/roadmaps/${latestRoadmap.id}`}
              className="inline-flex items-center justify-center rounded-lg bg-[#1B8366] px-4 py-2.5 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#166B53]"
            >
              Lanjutkan Tahapan
            </Link>
            <Link
              href={`/roadmaps/${latestRoadmap.id}#analisis-strategis`}
              className="inline-flex items-center justify-center rounded-lg border border-[#1B8366] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#1B8366] transition-colors hover:bg-[#E8F4F0]"
            >
              Lihat 12 Analisis Lengkap
            </Link>
            <Link
              href={`/assistant?roadmapId=${latestRoadmap.id}`}
              className="inline-flex items-center justify-center rounded-lg border border-[#C8D4CE] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#172B25] transition-colors hover:bg-[#F8FAF9]"
            >
              Diskusikan dengan AI Assistant
            </Link>
          </div>
        </section>
      ) : (
        <EmptyState
          title="Belum Ada Roadmap Bisnis yang Dibuat"
          description="Ceritakan ide usaha baru atau kondisi bisnis Anda saat ini. AI Rintis akan menyusun 12 analisis strategis beserta tahapan tugas yang siap dieksekusi."
          actionLabel="Buat Roadmap Pertama Anda"
          actionHref="/roadmaps/new"
        />
      )}

      {/* Secondary Row: Diskusi Komunitas Terbaru & Pintasan Profil/Mentor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E1E8E4] bg-[#FFFFFF] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessagesSquare className="h-4 w-4 text-[#1B8366]" />
              <h2 className="font-heading text-lg font-bold text-[#172B25]">
                Diskusi Forum Terbaru
              </h2>
            </div>
            <Link
              href="/forum"
              className="text-xs font-semibold text-[#1B8366] hover:underline"
            >
              Buka Forum
            </Link>
          </div>

          {recentPosts.length > 0 ? (
            <div className="divide-y divide-[#E1E8E4]">
              {recentPosts.map((post) => (
                <Link
                  key={post.id}
                  href={`/forum/${post.id}`}
                  className="block py-3 first:pt-0 last:pb-0 hover:bg-[#F8FAF9] rounded-lg px-2 -mx-2 transition-colors"
                >
                  <p className="text-sm font-semibold text-[#172B25] line-clamp-1">
                    {post.title}
                  </p>
                  <div className="mt-1 flex items-center gap-3 text-xs text-[#718078]">
                    <span>{post.category?.name ?? "Diskusi Umum"}</span>
                    <span>•</span>
                    <span>{post.comments_count} komentar</span>
                    <span>•</span>
                    <span>{post.upvotes_count} dukungan</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#52645D]">
              Belum ada topik diskusi terbaru. Jadilah yang pertama berbagi
              pengalaman usaha di Forum Komunitas.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-[#E1E8E4] bg-[#FFFFFF] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {upcomingBooking ? (
                <Calendar className="h-4 w-4 text-[#1B8366]" />
              ) : (
                <Briefcase className="h-4 w-4 text-[#1B8366]" />
              )}
              <h2 className="font-heading text-lg font-bold text-[#172B25]">
                Pendampingan mentor
              </h2>
            </div>
            <Link
              href="/mentors"
              className="text-xs font-semibold text-[#1B8366] hover:underline"
            >
              Direktori Mentor
            </Link>
          </div>

          {upcomingBooking?.availability ? (
            <div className="space-y-1 text-sm text-text-secondary">
              <Link href="/consultations" className="font-semibold text-primary-hover hover:underline">
                {new Intl.DateTimeFormat("id-ID", {
                  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
                }).format(new Date(upcomingBooking.availability.slot_start))} WIB
              </Link>
              {upcomingBooking.mentor && <p>{upcomingBooking.mentor.full_name}</p>}
            </div>
          ) : (
            <p className="text-sm text-text-secondary">
              Temukan mentor untuk membahas strategi dan pengembangan usaha Anda.
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/mentors"
              className="rounded-lg bg-[#E8F4F0] border border-[#B7DCCF] px-3.5 py-2 text-xs font-medium text-[#1B8366] hover:bg-[#B7DCCF]"
            >
              Lihat Jadwal Mentor
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
