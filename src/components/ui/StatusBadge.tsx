import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  good: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  warn: "bg-amber-50 text-amber-800 ring-amber-600/25",
  bad: "bg-red-50 text-red-800 ring-red-600/20",
  info: "bg-sky-50 text-sky-800 ring-sky-600/20",
  neutral: "bg-slate-100 text-slate-700 ring-slate-500/20",
};

const GOOD = /^(completed|paid|settled|received|closed|in use|active|done|approved)$/i;
const WARN = /^(pending|partial|open|accrued|booked|draft|in progress|carried)$/i;
const BAD = /^(overdue|cancelled|canceled|failed|rejected|disposed|blocked)$/i;
const INFO = /^(credited|refunded|reopened|transferred)$/i;

export function statusTone(status: string) {
  const value = status.trim();
  if (GOOD.test(value)) return "good";
  if (WARN.test(value)) return "warn";
  if (BAD.test(value)) return "bad";
  if (INFO.test(value)) return "info";
  return "neutral";
}

/** Coloured pill for a record status (Completed, Pending, Overdue …). */
export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  if (!status) return <span className="text-slate-400">-</span>;
  const tone = statusTone(status);
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
      TONES[tone], className,
    )}>
      <span className={cn("h-1.5 w-1.5 rounded-full", {
        "bg-emerald-500": tone === "good", "bg-amber-500": tone === "warn", "bg-red-500": tone === "bad",
        "bg-sky-500": tone === "info", "bg-slate-400": tone === "neutral",
      })} aria-hidden />
      {status}
    </span>
  );
}
