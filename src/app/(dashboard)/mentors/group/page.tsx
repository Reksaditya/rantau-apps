import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ui/ActionForm";
import { EmptyState } from "@/components/ui/AlertBanner";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getUserPlanTier, PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { joinGroupSession } from "../actions";

const scheduleFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta",
});

export default async function GroupMentorPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!PLAN_ENTITLEMENTS[await getUserPlanTier(supabase, user.id)].hasGroupMentoring) {
    return <EmptyState title="Sesi mentor grup" description="Anggota Rintis Max bisa mengikuti satu sesi grup per bulan."
      actionHref="/settings/subscription" actionLabel="Lihat paket" />;
  }
  const now = new Date();
  const [{ data: sessions, error: sessionsError }, { data: registrations, error: registrationError }] = await Promise.all([
    supabase.from("mentor_group_sessions").select("id,title,starts_at,mentor:mentors(full_name)")
      .gte("starts_at", new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString())
      .order("starts_at").limit(40),
    supabase.from("mentor_group_registrations").select("session_id").eq("user_id", user.id),
  ]);
  if (sessionsError || registrationError) throw new Error("Gagal memuat jadwal mentor grup.");

  const registeredIds = (registrations ?? []).map(({ session_id }) => session_id as string);
  const currentSessions = (sessions ?? []).filter((session) =>
    registeredIds.includes(session.id) || new Date(session.starts_at) > now);
  const joinedIds = currentSessions.filter(({ id }) => registeredIds.includes(id)).map(({ id }) => id);
  const links = joinedIds.length ? await createAdminSupabaseClient().from("mentor_group_sessions")
    .select("id,meeting_url").in("id", joinedIds) : null;
  if (links?.error) throw new Error("Gagal memuat tautan sesi.");
  const linksById = new Map(links?.data?.map((item) => [item.id, item.meeting_url]));

  return (
    <div className="space-y-5">
      <Link href="/mentors" className="text-sm font-semibold text-primary-hover hover:underline">Kembali ke direktori mentor</Link>
      <div>
        <h1 className="text-3xl">Sesi mentor grup</h1>
        <p className="mt-2 text-sm text-text-secondary">Pilih satu sesi setiap bulan berdasarkan tanggal jadwal dalam WIB.</p>
      </div>
      {currentSessions.length === 0 ? <EmptyState title="Belum ada sesi terjadwal"
        description="Sesi muncul di sini setelah mentor menerbitkan jadwal." /> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {currentSessions.map((session) => {
            const meetingUrl = linksById.get(session.id);
            const mentor = session.mentor as unknown as { full_name: string } | null;
            return <li key={session.id} className="space-y-3 rounded-xl border border-border-base bg-surface p-5">
              <h2 className="text-lg">{session.title}</h2>
              <p className="text-sm text-text-secondary">{scheduleFormat.format(new Date(session.starts_at))} WIB</p>
              {mentor && <p className="text-sm text-text-secondary">Mentor {mentor.full_name}</p>}
              {meetingUrl ? <a className="inline-block font-semibold text-primary-hover underline"
                href={meetingUrl} target="_blank" rel="noreferrer">Buka tautan sesi</a>
                : <ActionForm action={joinGroupSession.bind(null, session.id)} label="Daftar sesi" />}
            </li>;
          })}
        </ul>
      )}
    </div>
  );
}

