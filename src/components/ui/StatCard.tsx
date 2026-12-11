import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const ACCENTS = {
  emerald: "from-emerald-500/15 text-emerald-700",
  red: "from-rose-500/15 text-rose-700",
  amber: "from-amber-500/20 text-amber-700",
  sky: "from-sky-500/15 text-sky-700",
  slate: "from-slate-400/15 text-slate-700",
} as const;

/** Compact KPI tile used for page-level totals. */
export function StatCard({
  label, value, hint, icon, accent = "slate", className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  accent?: keyof typeof ACCENTS;
  className?: string;
}) {
  return (
    <div className={cn("finance-surface relative overflow-hidden px-4 py-3.5", className)}>
      <div className={cn("pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent to-60% opacity-80", ACCENTS[accent])} aria-hidden />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
          <p className="mt-1 truncate text-xl font-semibold tabular-nums tracking-tight text-slate-900">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
        {icon && <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/80 shadow-sm ring-1 ring-slate-900/5", ACCENTS[accent].split(" ")[1])}>{icon}</span>}
      </div>
    </div>
  );
}
