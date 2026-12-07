export function VerticalQuota({ label, used, limit, description }: {
  label: string;
  used: number;
  limit: number;
  description?: string;
}) {
  const value = Math.min(used, limit);
  return (
    <div className="flex items-center gap-4">
      <div role="progressbar" aria-label={label}
        aria-valuemin={0} aria-valuemax={limit} aria-valuenow={value}
        className="flex h-16 w-3 shrink-0 items-end overflow-hidden rounded-full bg-[#E8F4F0]">
        <div className="w-full rounded-full bg-[#1B8366]" style={{ height: `${100 * value / limit}%` }} />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[#172B25]">{label}</p>
        <p className="font-heading text-xl font-bold text-[#172B25]">{used} / {limit}</p>
        {description && <p className="text-xs text-[#52645D]">{description}</p>}
      </div>
    </div>
  );
}

