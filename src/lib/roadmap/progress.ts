export const READINESS_DOWNLOAD_MIN_PERCENTAGE = 50;

export function getTaskProgressPercentage(completedCount: number, totalCount: number): number {
  return totalCount > 0 ? Math.floor(100 * completedCount / totalCount) : 0;
}
