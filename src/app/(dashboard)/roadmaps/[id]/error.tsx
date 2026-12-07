"use client";

import { AlertBanner } from "@/components/ui/AlertBanner";

export default function RoadmapError({ reset }: { reset: () => void }) {
  return <AlertBanner variant="error" title="Roadmap gagal dimuat" message="Coba muat ulang untuk melihat roadmap dan tugasnya." onRetry={reset} />;
}
