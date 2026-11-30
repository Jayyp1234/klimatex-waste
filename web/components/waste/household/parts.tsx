import { ArrowRight, Info } from "lucide-react";
import { GRADE_COLOURS } from "@/lib/waste";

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
