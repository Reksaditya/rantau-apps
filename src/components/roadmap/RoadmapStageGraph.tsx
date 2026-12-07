"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Clock, Lock, X } from "lucide-react";
import { EmptyState } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { TASK_STATUS } from "@/lib/roadmap/presentation";
import type { RoadmapTask } from "@/types/database";
import styles from "./RoadmapStageGraph.module.css";

type TaskPreview = Pick<RoadmapTask, "id" | "title" | "status">;

export type StageNode = { id: string; title: string } & (
  | { locked: true }
  | {
      locked: false;
      goal: string;
      description: string;
      duration: string;
      tasks: TaskPreview[];
    }
);

const NODE_COLUMNS = [2, 1, 2, 3];
const centerAt = (index: number) => NODE_COLUMNS[index % NODE_COLUMNS.length] * 25;

function StageConnector({ index, completed }: { index: number; completed: boolean }) {
  const from = centerAt(index);
  const to = centerAt(index + 1);
  const color = completed ? "var(--primary)" : "var(--primary-border)";

  return (
    <svg className={styles.connector} viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <path className={styles.angledPath} d={`M ${from},0 C ${from},19 ${to},21 ${to},40`} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <path className={styles.straightPath} d="M 50,0 V 40" fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function getStageStatus(stage: StageNode) {
  if (stage.locked) return { label: "Terkunci", variant: "neutral", complete: false } as const;
  if (stage.tasks.length === 0) return { label: "Belum ada tugas", variant: "neutral", complete: false } as const;
  const completed = stage.tasks.filter((task) => task.status === "completed").length;
  const complete = completed === stage.tasks.length;
  const started = stage.tasks.some((task) => task.status !== "not_started");
  return {
    label: `${completed}/${stage.tasks.length} tugas selesai`,
    variant: complete ? "completed" : started ? "in_progress" : "neutral",
    complete,
  } as const;
}

export function RoadmapStageGraph({
  roadmapId,
  stages,
  initialStageId,
}: {
  roadmapId: string;
  stages: StageNode[];
  initialStageId?: string;
}) {
  const [selectedId, setSelectedId] = useState(initialStageId);
  const drawer = useRef<HTMLDialogElement>(null);
  const selectedStage = stages.find((stage) => stage.id === selectedId);

  useEffect(() => {
    const dialog = drawer.current;
    if (selectedStage && dialog && !dialog.open) dialog.showModal();
  }, [selectedStage]);

  return (
    <section id="peta-roadmap" aria-labelledby="roadmap-graph-title" className="scroll-mt-24 space-y-4">
      <div>
        <h2 id="roadmap-graph-title" className="text-2xl font-bold">Peta Tahapan Usaha</h2>
        <p className="mt-1 text-sm text-text-secondary">Pilih tahap untuk melihat rencana dan daftar tugasnya.</p>
      </div>

      {stages.length === 0 ? (
        <EmptyState
          title="Belum ada tahap usaha"
          description="Buat versi roadmap baru untuk mendapatkan tahapan dan tugas yang bisa dikerjakan."
          actionHref="/roadmaps/new"
          actionLabel="Buat versi baru"
        />
      ) : (
        <div className={`${styles.canvas} rounded-xl border border-border-base px-4 py-8 sm:px-8`}>
          <ol className="mx-auto max-w-3xl list-none" aria-label="Urutan tahapan usaha">
            {stages.map((stage, index) => {
              const status = getStageStatus(stage);
              const selected = selectedId === stage.id;
              return (
                <li key={stage.id}>
                  <div className={styles.row}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-expanded={selected}
                      onClick={() => setSelectedId(stage.id)}
                      style={{ "--node-column": NODE_COLUMNS[index % NODE_COLUMNS.length] } as CSSProperties}
                      className={`${styles.node} relative mx-auto flex w-full max-w-xs cursor-pointer items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 text-left motion-safe:transition-colors sm:p-4 ${
                        selected
                          ? "border-primary bg-primary-subtle"
                          : "border-border-base bg-surface hover:border-primary hover:bg-primary-subtle"
                      }`}
                    >
                      <span className="min-w-0 space-y-1.5">
                        <span className="block [overflow-wrap:anywhere] font-heading text-lg font-bold leading-tight text-text-primary">{stage.title}</span>
                        <Badge variant={status.variant}>
                          {status.complete && <Check aria-hidden="true" className="size-3.5" />}
                          {status.label}
                        </Badge>
                      </span>
                      {stage.locked ? (
                        <Lock className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="size-5 shrink-0 text-primary" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {index + 1 < stages.length && <StageConnector index={index} completed={status.complete} />}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <dialog
        ref={drawer}
        aria-labelledby="roadmap-stage-title"
        onClose={() => setSelectedId(undefined)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className={`${styles.drawer} fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-surface text-text-primary sm:max-w-md sm:border-l sm:border-border-base`}
      >
        {selectedStage && (
          <div className="min-h-full">
            <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border-base bg-surface px-5 py-5 sm:px-6">
              <h2 id="roadmap-stage-title" className="min-w-0 [overflow-wrap:anywhere] text-xl leading-tight sm:text-2xl">{selectedStage.title}</h2>
              <button
                type="button"
                aria-label="Tutup panel tahap"
                onClick={() => drawer.current?.close()}
                className="-mt-1 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-secondary hover:bg-primary-subtle hover:text-text-primary"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </header>
            <div className="space-y-6 px-5 py-5 sm:px-6">
              {selectedStage.locked ? (
                <EmptyState
                  title="Tahap ini terkunci"
                  description="Pilih paket Rintis Growth atau Max untuk membuka deskripsi dan tugas pada tahap ini."
                  actionHref="/settings/subscription"
                  actionLabel="Lihat paket"
                />
              ) : (
                <>
                  <div className="space-y-3">
                    <Badge><Clock aria-hidden="true" className="size-3.5" />{selectedStage.duration}</Badge>
                    <div>
                      <h3 className="mb-1 text-sm">Tujuan tahap</h3>
                      <p className="whitespace-pre-line text-sm text-text-secondary">{selectedStage.goal}</p>
                    </div>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-text-secondary">{selectedStage.description}</p>
                  </div>
                  <section aria-labelledby="roadmap-stage-tasks" className="border-t border-border-base pt-5">
                    <h3 id="roadmap-stage-tasks" className="mb-2 text-lg">Daftar tugas</h3>
                    {selectedStage.tasks.length === 0 ? (
                      <p className="text-sm text-text-secondary">Belum ada tugas pada tahap ini.</p>
                    ) : (
                      <ul className="divide-y divide-border-base">
                        {selectedStage.tasks.map((task) => (
                          <li key={task.id}>
                            <Link
                              href={`/roadmaps/${roadmapId}/tasks/${task.id}`}
                              className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-primary-subtle"
                            >
                              <span className="min-w-0 space-y-1.5">
                                <span className="block [overflow-wrap:anywhere] text-sm font-semibold">{task.title}</span>
                                <Badge variant={TASK_STATUS[task.status].variant}>{TASK_STATUS[task.status].label}</Badge>
                              </span>
                              <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
