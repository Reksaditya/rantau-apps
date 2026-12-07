import Link from "next/link";
import { Sparkles, Info, Target } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { RoadmapStageGraph, type StageNode } from "@/components/roadmap/RoadmapStageGraph";
import { TASK_STATUS } from "@/lib/roadmap/presentation";
import { getTaskProgressPercentage, READINESS_DOWNLOAD_MIN_PERCENTAGE } from "@/lib/roadmap/progress";
import type { PlanTier, Roadmap, RoadmapTask } from "@/types/database";

interface RoadmapDetailViewProps {
  roadmap: Roadmap;
  stages: StageNode[];
  priorityTasks: Pick<RoadmapTask, "id" | "title" | "status" | "task_order">[];
  completedCount: number;
  totalCount: number;
  planTier: PlanTier;
  initialStageId?: string;
}

const STAGE_LABELS: Record<string, string> = {
  not_started: "Belum Dimulai",
  starting: "Sedang Dirintis",
  running: "Sudah Berjalan",
};

export function RoadmapDetailView({
  roadmap,
  stages,
  priorityTasks,
  completedCount,
  totalCount,
  planTier,
  initialStageId,
}: RoadmapDetailViewProps) {
  const progressPercentage = getTaskProgressPercentage(completedCount, totalCount);
  const canDownloadReadiness = progressPercentage >= READINESS_DOWNLOAD_MIN_PERCENTAGE;
  const isStarterLimited = planTier === "starter";

  const strategicSections = [
    {
      num: "01",
      title: "Ringkasan & Pemahaman Bisnis",
      content: roadmap.business_summary,
      unlockedOnStarter: true,
    },
    {
      num: "02",
      title: "Analisis Masalah & Peluang Pasar",
      content: roadmap.problem_opportunity_analysis,
      unlockedOnStarter: !isStarterLimited,
    },
    {
      num: "03",
      title: "Target Pasar & Karakteristik Pelanggan",
      content: roadmap.target_market_analysis,
      unlockedOnStarter: !isStarterLimited,
    },
    {
      num: "04",
      title:
        roadmap.business_stage === "running"
          ? "Evaluasi & Diagnosis Bisnis Berjalan"
          : "Strategi Validasi Ide Awal",
      content: roadmap.validation_or_evaluation,
      unlockedOnStarter: !isStarterLimited,
    },
    {
      num: "05",
      title: "Value Proposition & Diferensiasi",
      content: roadmap.value_proposition,
      unlockedOnStarter: !isStarterLimited,
    },
    {
      num: "06",
      title: "Model Bisnis & Sumber Pendapatan",
      content: roadmap.business_model_revenue,
      unlockedOnStarter: !isStarterLimited,
    },
    {
      num: "07",
      title: "Estimasi Kebutuhan Modal & Biaya Awal",
      content: roadmap.capital_cost_estimation,
      unlockedOnStarter: !isStarterLimited,
    },
    {
      num: "08",
      title: "Strategi Pemasaran & Akuisisi Pelanggan",
      content: roadmap.marketing_acquisition_strategy,
      unlockedOnStarter: !isStarterLimited,
    },
    {
      num: "09",
      title: "Rencana Operasional Harian",
      content: roadmap.operational_plan,
      unlockedOnStarter: !isStarterLimited,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header Dokumen Roadmap */}
      <section className="rounded-xl border border-[#E1E8E4] bg-[#FFFFFF] p-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {!isStarterLimited && <Badge variant="primary">Versi {roadmap.version}</Badge>}
              <Badge variant="neutral">
                {STAGE_LABELS[roadmap.business_stage] ?? roadmap.business_stage}
              </Badge>
              <Badge variant="neutral">{roadmap.industry_category}</Badge>
            </div>
            <h1 className="font-heading text-2xl sm:text-[30px] font-bold text-[#172B25]">
              {roadmap.title}
            </h1>
            <p className="text-sm text-[#52645D]">
              {roadmap.business_name} • Lokasi: {roadmap.operational_location} •
              Modal: {roadmap.estimated_capital}
            </p>
          </div>

          {!isStarterLimited && <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href={`/assistant?roadmapId=${roadmap.id}`}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E8F4F0] border border-[#B7DCCF] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1B8366] hover:bg-[#B7DCCF]"
            >
              <Sparkles className="h-4 w-4" />
              <span>Tanya AI tentang Roadmap Ini</span>
            </Link>
            <Link
              href="/roadmaps/new?versi=baru"
              className="inline-flex items-center gap-2 rounded-lg border border-[#C8D4CE] bg-[#FFFFFF] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#172B25] hover:bg-[#F8FAF9]"
            >
              Buat Versi Baru
            </Link>
          </div>}
        </div>
        {!isStarterLimited && (
          <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border-base pt-4 text-sm font-semibold text-primary-hover">
            <a className="hover:underline" href={'/api/roadmaps/' + roadmap.id + '/export?jenis=roadmap'}>Ekspor roadmap</a>
            {canDownloadReadiness ? (
              <>
                <a className="hover:underline" href={'/api/roadmaps/' + roadmap.id + '/export?jenis=kesiapan'}>
                  Unduh laporan kesiapan {planTier === "max" ? "lengkap" : "ringkas"} (PDF)
                </a>
                {planTier === "max" && (
                  <a className="hover:underline" href={'/api/roadmaps/' + roadmap.id + '/export?jenis=pitch'}>
                    Unduh kerangka slide pitch deck
                  </a>
                )}
              </>
            ) : (
              <p className="basis-full font-normal text-text-secondary">
                Selesaikan minimal {READINESS_DOWNLOAD_MIN_PERCENTAGE}% tugas untuk mengunduh
                {planTier === "max" ? " laporan kesiapan dan kerangka slide pitch deck." : " laporan kesiapan (PDF)."}
              </p>
            )}
          </div>
        )}

        {/* Main Progress Bar */}
        <div className="rounded-xl border border-[#E1E8E4] bg-[#F8FAF9] p-4 space-y-2">
          <div className="flex items-center justify-between text-sm font-semibold text-[#172B25]">
            <span>Progres Implementasi Keseluruhan</span>
            <span className="text-[#1B8366]">
              {progressPercentage}% Selesai ({completedCount}/{totalCount}{" "}
              Tugas)
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[#E8F4F0]">
            <div
              className="h-full rounded-full bg-[#1B8366] transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
        </div>

        {/* Disclaimer Banner per PRD FR-03 & DESIGN.md Section 6.2 */}
        <div className="rounded-xl border border-[#E1E8E4] p-4 text-xs sm:text-sm text-[#52645D] flex items-start gap-3">
          <Info className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Catatan & Disclaimer Estimasi AI</p>
            <p className="mt-0.5 leading-[1.5]">{roadmap.disclaimer_note}</p>
          </div>
        </div>
      </section>

      {/* Komponen 12: Prioritas Tindakan Selanjutnya */}
      {!isStarterLimited && <section className="rounded-xl border border-[#B7DCCF] bg-[#E8F4F0]/60 p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Target className="h-5 w-5 text-[#1B8366]" />
          <h2 className="font-heading text-lg font-bold text-[#172B25]">
            Prioritas Tindakan Minggu Ini (Komponen #12)
          </h2>
        </div>
        <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {(roadmap.next_priority_actions ?? []).map((action, index) => {
            const task = priorityTasks.find(
              (task) => task.task_order === index + 1 && task.title === action
            );
            return (
              <li
                key={index}
                className="rounded-lg border border-[#B7DCCF] bg-[#FFFFFF] p-3.5 text-sm text-[#172B25] flex items-start gap-2.5"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1B8366] text-[11px] font-bold text-[#FFFFFF] mt-0.5">
                  {index + 1}
                </span>
                {task ? (
                  <div className="space-y-1">
                    <Link
                      href={`/roadmaps/${roadmap.id}/tasks/${task.id}`}
                      className="font-medium underline decoration-[#B7DCCF] underline-offset-4 hover:text-[#166B53] focus-visible:outline-2 focus-visible:outline-[#1B8366]"
                    >
                      {action}
                    </Link>
                    <p className="text-xs text-[#52645D]">
                      {TASK_STATUS[task.status].label}
                    </p>
                  </div>
                ) : (
                  <span>{action}</span>
                )}
              </li>
            );
          })}
        </ul>
      </section>}

      <RoadmapStageGraph
        key={initialStageId ?? roadmap.id}
        roadmapId={roadmap.id}
        stages={stages}
        initialStageId={initialStageId}
      />

      {/* Komponen 1 s/d 9: Analisis Strategis (2 Kolom) */}
      <section id="analisis-strategis" className="space-y-4">
        <div>
          <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#172B25]">
            {isStarterLimited ? "Ringkasan bisnis" : "Dokumen Analisis Strategis Bisnis"}
          </h2>
          {!isStarterLimited && <p className="mt-1 text-sm text-[#52645D]">
            Fondasi perencanaan pasar, nilai jual, model pendapatan, kebutuhan
            modal, pemasaran, dan operasional usaha.
          </p>}
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {strategicSections.filter((section) => section.unlockedOnStarter).map((sec) => {
            return (
              <div
                key={sec.num}
                className="rounded-xl border border-[#E1E8E4] bg-[#FFFFFF] p-6 space-y-2.5"
              >
                <span className="text-xs font-semibold text-[#1B8366]">
                  Komponen #{sec.num}
                </span>
                <h3 className="font-heading text-lg font-bold text-[#172B25]">
                  {sec.title}
                </h3>
                <p className="text-sm leading-[1.65] text-[#52645D] whitespace-pre-line">
                  {sec.content}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {isStarterLimited && <Link href="/settings/subscription" className="text-sm font-semibold text-primary-hover underline">
        Buka seluruh tahap dan komponen dengan Growth atau Max
      </Link>}

      {/* Komponen 11: Risiko & Mitigasi */}
      {!isStarterLimited && <section className="rounded-xl border border-[#E1E8E4] bg-[#FFFFFF] p-6 space-y-4">
        <div>
          <span className="text-xs font-semibold text-[#1B8366]">
            Komponen #11
          </span>
          <h2 className="font-heading text-xl font-bold text-[#172B25]">
            Identifikasi Risiko & Rencana Mitigasi
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(roadmap.risks_and_mitigation ?? []).map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#E1E8E4] bg-[#F8FAF9] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-heading text-sm font-bold text-[#172B25]">
                  {item.risk}
                </p>
                <Badge
                  variant={
                    item.impact === "high"
                      ? "error"
                      : item.impact === "medium"
                      ? "warning"
                      : "in_progress"
                  }
                >
                  Dampak{" "}
                  {item.impact === "high"
                    ? "Tinggi"
                    : item.impact === "medium"
                    ? "Sedang"
                    : "Rendah"}
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-[#52645D]">
                <strong className="font-semibold text-[#172B25]">
                  Langkah Mitigasi:{" "}
                </strong>
                {item.mitigation}
              </p>
            </div>
          ))}
        </div>
      </section>}
    </div>
  );
}

