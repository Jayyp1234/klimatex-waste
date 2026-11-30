import { ArrowRight, Info } from "lucide-react";
import type { ReactNode } from "react";
import { formatKg, formatKobo, GRADE_BANDS, GRADE_COLOURS, materialLabel, wasteDate, type HouseholdPickup, type Price } from "@/lib/waste";

/** The A–G letter on its colour. Used by families and collectors alike. */
export function GradeBadge({ grade, size = 56 }: { grade: string; size?: number }) {
  const letter = (grade || "?").slice(0, 1).toUpperCase();
  return (
    <span
      aria-label={`Grade ${letter}`}
      className="inline-flex shrink-0 items-center justify-center rounded-xl font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.5, background: GRADE_COLOURS[letter] ?? "#6b7872" }}
    >
      {letter}
    </span>
  );
}

export function GradeChange({ before, after, size = 56 }: { before: string; after: string; size?: number }) {
  if (!before || before === after) return <GradeBadge grade={after} size={size} />;
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="opacity-60"><GradeBadge grade={before} size={Math.round(size * 0.72)} /></span>
      <ArrowRight size={18} className="text-muted" aria-hidden />
      <GradeBadge grade={after} size={size} />
    </span>
  );
}

/** The A–G ladder with the current step marked. */
export function GradeScale({ grade }: { grade: string }) {
  return (
    <div className="flex gap-1" aria-hidden>
      {Object.entries(GRADE_COLOURS).map(([letter, colour]) => (
        <span
          key={letter}
          className={`flex h-7 flex-1 items-center justify-center rounded-md text-[12px] font-semibold text-white ${letter === grade ? "ring-2 ring-ink ring-offset-2" : "opacity-45"}`}
          style={{ background: colour }}
        >
          {letter}
        </span>
      ))}
    </div>
  );
}

/** Pilot data is synthetic and prices are illustrative; sample data is called out when the service is down. */
export function DataNote({ live }: { live: boolean }) {
  return (
    <p role="note" className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] leading-snug ${live ? "bg-mint text-body" : "border border-[#f1d9a6] bg-[#fdf6e6] text-[#5c3d00]"}`}>
      <Info size={15} className="mt-px shrink-0" aria-hidden />
      {live
        ? "Pilot data is synthetic. Prices are illustrative, not market prices."
        : "Sample data. The recycling service can't be reached right now, so nothing here is saved. Prices are illustrative."}
    </p>
  );
}

/* ───────────────────────── redesign pieces ───────────────────────── */


/** One quiet line per page: what kind of data this is. */
export function QuietNote({ live }: { live: boolean }) {
  return (
    <p role="note" className={`text-[12.5px] ${live ? "text-muted" : "text-[#8a5a00]"}`}>
      {live ? "Synthetic pilot data. Prices are illustrative." : "Sample data: the recycling service can't be reached, so nothing here is saved. Prices are illustrative."}
    </p>
  );
}

/** The A–G label as a ladder of stepped bars, like an appliance energy label. */
export function GradeLadder({ grade, before, target, score }: { grade: string; before?: string; target?: string; score?: number }) {
  return (
    <ol className="space-y-[5px]" aria-label={`Waste Climate Grade ${grade}`}>
      {GRADE_BANDS.map((b, i) => {
        const now = b.grade === grade;
        return (
          <li key={b.grade} className="flex h-8 items-center gap-2.5 sm:h-9">
            <span className={`flex h-full items-center ${now ? "" : "opacity-55"}`} style={{ width: `${26 + i * 6}%` }}>
              <span className="flex h-full flex-1 items-center justify-between pl-3 pr-1 text-[15px] font-bold text-white" style={{ background: GRADE_COLOURS[b.grade] }}>
                {b.grade}
                <span className="hidden text-[11px] font-medium tabular-nums opacity-90 sm:inline">{b.range}</span>
              </span>
              <span className="h-0 w-0 border-y-[16px] border-l-[12px] border-y-transparent sm:border-y-[18px]" style={{ borderLeftColor: GRADE_COLOURS[b.grade] }} />
            </span>
            {now && (
              <span className="flex h-full items-center">
                <span className="h-0 w-0 border-y-[16px] border-r-[12px] border-y-transparent border-r-ink sm:border-y-[18px]" />
                <span className="flex h-full items-center gap-2 bg-ink px-3 text-white">
                  <span className="text-[18px] font-bold leading-none">{grade}</span>
                  {score != null && <span className="text-[12px] tabular-nums text-white/75">{Math.round(score)}/100</span>}
                </span>
              </span>
            )}
            {!now && before === b.grade && <span className="text-[12px] text-muted">where you started</span>}
            {!now && target === b.grade && <span className="text-[12px] font-medium text-leaf">within reach</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** A key figure: large tabular number, small unit, one line of context. */
export function Figure({ label, value, unit, note }: { label: ReactNode; value: ReactNode; unit?: ReactNode; note?: ReactNode }) {
  return (
    <div>
      <p className="text-[12.5px] font-medium text-body">{label}</p>
      <p className="mt-1 text-[32px] font-semibold leading-none tracking-[-0.02em] tabular-nums sm:text-[36px]">
        {value}{unit && <span className="ml-1.5 text-[15px] font-medium tracking-normal text-body">{unit}</span>}
      </p>
      {note && <p className="mt-1.5 text-[13px] leading-snug text-body">{note}</p>}
    </div>
  );
}

export function StatusText({ status, flagged }: { status: string; flagged?: boolean }) {
  const s = status.toLowerCase();
  const [colour, text] = flagged || s === "held" || s === "blocked" ? ["#c98a00", "Held for review"] : s === "paid" || s === "success" ? ["#2f8f2f", "Paid"] : s === "failed" ? ["#c2410c", "Retrying"] : s === "" || s === "none" ? ["#9aa59f", "No payout"] : ["#c98a00", "Processing"];
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] text-body"><span className="h-1.5 w-1.5 rounded-full" style={{ background: colour }} />{text}</span>;
}

/** Pickup history as a ledger: date, collector, weights, amount, status. */
export function Ledger({ pickups, prices, empty = "No pickups yet." }: { pickups: HouseholdPickup[]; prices: Price[]; empty?: string }) {
  if (pickups.length === 0) return <p className="py-8 text-sm text-body">{empty}</p>;
  const th = "pb-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-ink/15">
            <th className={th}>Date</th>
            <th className={`${th} hidden md:table-cell`}>Collector</th>
            <th className={th}>Materials</th>
            <th className={`${th} text-right`}>Weight</th>
            <th className={`${th} text-right`}>Paid</th>
            <th className={`${th} pl-5`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {pickups.map((p) => (
            <tr key={p.id} className="border-b border-line align-top last:border-0">
              <td className="whitespace-nowrap py-3 pr-4 font-medium tabular-nums">{wasteDate(p.at)}</td>
              <td className="hidden py-3 pr-4 text-body md:table-cell">{p.collector_name}</td>
              <td className="py-3 pr-4 text-body">
                {p.items.map((i, n) => (
                  <span key={n} className="mr-3 inline-block whitespace-nowrap">{materialLabel(i.material, prices)} <span className="tabular-nums text-ink">{i.kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })}</span>{i.missorted && <span className="text-[#8a5a00]"> mixed</span>}</span>
                ))}
              </td>
              <td className="whitespace-nowrap py-3 text-right tabular-nums">{formatKg(p.items.reduce((s, i) => s + i.kg, 0))}</td>
              <td className="whitespace-nowrap py-3 text-right font-semibold tabular-nums">{formatKobo(p.payout_kobo)}</td>
              <td className="py-3 pl-5"><StatusText status={p.payout_status} flagged={p.fraud_flags.length > 0} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Weekly kilos as plain SVG bars, coloured by that week's grade. */
export function WeeklyBars({ weekly }: { weekly: { week: string; kg: number; grade: string }[] }) {
  const weeks = weekly.slice(-12);
  if (weeks.every((w) => w.kg === 0)) return <p className="py-8 text-sm text-body">Your trend starts with your first pickup.</p>;
  const W = 720, H = 220, pad = 28, base = H - 34;
  const max = Math.max(...weeks.map((w) => w.kg), 1);
  const step = (W - pad) / weeks.length;
  const bar = Math.min(38, step * 0.62);
  const day = (iso: string) => (iso.length >= 10 ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) : iso);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Kilos recycled per week: ${weeks.map((w) => `${day(w.week)} ${w.kg} kg`).join(", ")}`}>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={pad} x2={W} y1={base - t * (base - 24)} y2={base - t * (base - 24)} stroke="#e1e7e0" strokeWidth="1" />
          <text x={pad - 6} y={base - t * (base - 24) + 4} textAnchor="end" fontSize="11" fill="#6b7872">{Math.round(max * t)}</text>
        </g>
      ))}
      {weeks.map((w, i) => {
        const h = (w.kg / max) * (base - 24);
        const x = pad + i * step + (step - bar) / 2;
        return (
          <g key={w.week}>
            {w.kg > 0 && <rect x={x} y={base - h} width={bar} height={h} rx="2" fill={GRADE_COLOURS[w.grade] ?? "#14683f"} />}
            {w.kg > 0 && <text x={x + bar / 2} y={base - h - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#10201a">{w.kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })}</text>}
            {(i % 2 === 1 || weeks.length <= 6) && <text x={x + bar / 2} y={H - 12} textAnchor="middle" fontSize="11" fill="#6b7872">{day(w.week)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

const MATERIAL_COLOURS: Record<string, string> = { plastic: "#0b3f2a", paper: "#86b82b", metal: "#6b7872", glass: "#2a8fa0", organic_food: "#c9a227", organic_garden: "#4ca22b", ewaste: "#41504a" };

/** What was recycled, as one stacked bar with a legend. */
export function MixBar({ rows, prices }: { rows: { material: string; kg: number; kobo: number }[]; prices: Price[] }) {
  const total = rows.reduce((s, r) => s + r.kg, 0);
  if (total <= 0) return <p className="py-6 text-sm text-body">Nothing weighed yet.</p>;
  const sorted = [...rows].sort((a, b) => b.kg - a.kg);
  return (
    <div>
      <div className="flex h-7 w-full overflow-hidden rounded-sm" role="img" aria-label={sorted.map((r) => `${materialLabel(r.material, prices)} ${r.kg} kg`).join(", ")}>
        {sorted.map((r) => <span key={r.material} style={{ width: `${(r.kg / total) * 100}%`, background: MATERIAL_COLOURS[r.material] ?? "#9aa59f" }} />)}
      </div>
      <ul className="mt-4 divide-y divide-line text-sm">
        {sorted.map((r) => (
          <li key={r.material} className="flex items-center gap-3 py-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: MATERIAL_COLOURS[r.material] ?? "#9aa59f" }} />
            <span className="flex-1">{materialLabel(r.material, prices)}</span>
            <span className="w-20 text-right tabular-nums text-body">{formatKg(r.kg)}</span>
            <span className="w-24 text-right font-semibold tabular-nums">{formatKobo(r.kobo)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
