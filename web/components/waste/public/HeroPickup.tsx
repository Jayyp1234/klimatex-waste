import { ArrowRight, Camera, CheckCircle2, Scale, TriangleAlert, Wallet } from "lucide-react";

const GRADES = [
  ["A", "#14683f"], ["B", "#2f8f00"], ["C", "#86b82b"], ["D", "#cdb51f"], ["E", "#e3a600"], ["F", "#e07a1f"], ["G", "#c2410c"],
] as const;

/** A sample pickup receipt for the landing page hero. Figures are made up and labelled so. */
export function HeroPickup() {
  return (
    <div className="w-full max-w-[400px] rounded-2xl border border-line bg-white p-5 shadow-[0_24px_60px_-20px_rgb(11_63_42/0.35)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-leaf">Pickup receipt</p>
          <p className="mt-0.5 text-[16px] font-semibold">Adaeze&apos;s bag · Surulere</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#e4f3d5] px-2.5 py-1 text-[12px] font-medium text-[#27500a]"><CheckCircle2 size={13} /> Verified</span>
      </div>

      <ul className="mt-4 space-y-2.5 text-[14px]">
        <li className="flex items-center gap-3"><Scale size={17} className="shrink-0 text-forest" /> <span className="flex-1">Weighed by Tunde, the collector</span> <strong className="tabular-nums">6.4 kg</strong></li>
        <li className="flex items-center gap-3"><Camera size={17} className="shrink-0 text-forest" /> <span className="flex-1">Photo checked by AI</span> <span className="text-body">5 classes</span></li>
        <li className="flex items-center gap-3 rounded-lg bg-[#faeeda] px-2.5 py-1.5 text-[13px] text-[#633806]"><TriangleAlert size={15} className="shrink-0" /> 1 kg in the wrong bag. Flagged for the collector to confirm.</li>
        <li className="flex items-center gap-3"><Wallet size={17} className="shrink-0 text-forest" /> <span className="flex-1">Paid to her Access Bank wallet</span> <strong className="tabular-nums">₦1,180</strong></li>
      </ul>

      <div className="mt-4 rounded-xl bg-mint p-3.5">
        <p className="text-[12.5px] font-medium text-body">Waste climate grade</p>
        <div className="mt-2 flex items-center gap-1.5">
          {GRADES.map(([g, colour]) => (
            <span key={g} className={`flex h-7 flex-1 items-center justify-center rounded-md text-[12px] font-bold text-white ${g === "E" ? "ring-2 ring-forest ring-offset-2 ring-offset-mint" : g === "G" ? "" : "opacity-35"}`} style={{ background: colour }}>{g}</span>
          ))}
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-forest">G <ArrowRight size={14} /> E after this pickup</p>
      </div>

      <p className="mt-3 text-[11.5px] text-muted">Sample receipt. Synthetic pilot data; prices are illustrative.</p>
    </div>
  );
}
