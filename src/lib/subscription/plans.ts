import type { PlanTier } from "@/types/database";
import { READINESS_DOWNLOAD_MIN_PERCENTAGE } from "@/lib/roadmap/progress";

const fullRoadmap = "1 roadmap dengan semua tahap dan 12 komponen";
const allTemplates = "Template dokumen untuk semua tugas";
const assistant = "Asisten AI kontekstual";
const progress = "Progres, lencana, dan pengingat tugas";
const history = "Riwayat versi tanpa batas";
const directory = "Direktori mentor";
const readinessAvailability = `setelah ${READINESS_DOWNLOAD_MIN_PERCENTAGE}% tugas selesai`;

export const PLAN_BENEFITS: ReadonlyArray<{ label: string } & Record<PlanTier, string | null>> = [
  { label: "Roadmap bisnis AI", starter: "1 roadmap dengan ringkasan dan 3 tahap awal", growth: fullRoadmap, max: fullRoadmap },
  { label: "Template tugas", starter: "Template dokumen tugas untuk 3 tahap awal", growth: allTemplates, max: allTemplates },
  { label: "Pengiriman tugas", starter: "1 kali kirim per tugas di tahap 1",
    growth: "Kirim semua tugas, dengan 3 kali kirim ulang per tugas per hari",
    max: "Kirim semua tugas, dengan kirim ulang sesuai batas wajar" },
  { label: "Feedback AI", starter: "Feedback AI ringkas dengan kekuatan dan 1 saran",
    growth: "Feedback AI dengan skor per rubrik, kekurangan, dan langkah perbaikan",
    max: "Feedback AI lengkap dengan perbandingan revisi dan prioritas perbaikan" },
  { label: "Asisten AI", starter: null, growth: assistant, max: assistant },
  { label: "Progres dan pengingat", starter: progress, growth: progress, max: progress },
  { label: "Riwayat versi", starter: null, growth: history, max: history },
  { label: "Forum", starter: "Baca diskusi dan komentar forum", growth: "Akses penuh forum komunitas",
    max: "Akses penuh forum dan komunitas eksklusif" },
  { label: "Mentor", starter: directory, growth: directory, max: directory },
  { label: "Sesi mentor", starter: null, growth: null, max: "1 sesi mentor grup per bulan, dengan opsi 1-on-1 sebagai add-on" },
  { label: "Review mentor", starter: null, growth: null, max: "Review mentor untuk 1 tugas kunci per bulan" },
  { label: "Laporan kesiapan", starter: null, growth: `Laporan kesiapan ringkas (PDF) ${readinessAvailability}`,
    max: `Laporan kesiapan lengkap (PDF) ${readinessAvailability}` },
  { label: "Ekspor dan pitch", starter: null, growth: "Ekspor roadmap",
    max: `Ekspor roadmap, serta kerangka pitch deck ${readinessAvailability}` },
];

function benefitsFor(tier: PlanTier) {
  return PLAN_BENEFITS.flatMap((row) => row[tier] ? [row[tier]] : []);
}

export const PLAN_ENTITLEMENTS = {
  starter: {
    tier: "starter", name: "Rintis Starter", tagline: "Validasi ide bisnis.", priceLabel: "Rp0",
    priceNote: "per bulan • Gratis selamanya", isPopular: false,
    maxUnlockedStages: 3, canAccessAssistant: false, canWriteForum: false,
    canBookMentor: false, hasVersionHistory: false, hasExclusiveCommunity: false,
    hasGroupMentoring: false, hasHumanReview: false, report: null,
    features: benefitsFor("starter"),
  },
  growth: {
    tier: "growth", name: "Rintis Growth", tagline: "Strategi dan eksekusi.", priceLabel: "Rp99.000",
    priceNote: "per bulan", isPopular: true,
    maxUnlockedStages: Infinity, canAccessAssistant: true, canWriteForum: true,
    canBookMentor: false, hasVersionHistory: true, hasExclusiveCommunity: false,
    hasGroupMentoring: false, hasHumanReview: false, report: "summary",
    features: benefitsFor("growth"),
  },
  max: {
    tier: "max", name: "Rintis Max", tagline: "Pendampingan AI dan mentor.", priceLabel: "Rp299.000",
    priceNote: "per bulan", isPopular: false,
    maxUnlockedStages: Infinity, canAccessAssistant: true, canWriteForum: true,
    canBookMentor: true, hasVersionHistory: true, hasExclusiveCommunity: true,
    hasGroupMentoring: true, hasHumanReview: true, report: "full",
    features: benefitsFor("max"),
  },
} as const satisfies Record<PlanTier, {
  tier: PlanTier;
  name: string;
  tagline: string;
  priceLabel: string;
  priceNote: string;
  isPopular: boolean;
  maxUnlockedStages: number;
  canAccessAssistant: boolean;
  canWriteForum: boolean;
  canBookMentor: boolean;
  hasVersionHistory: boolean;
  hasExclusiveCommunity: boolean;
  hasGroupMentoring: boolean;
  hasHumanReview: boolean;
  report: "summary" | "full" | null;
  features: readonly string[];
}>;
