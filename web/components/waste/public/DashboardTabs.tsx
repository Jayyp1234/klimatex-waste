"use client";

import { useState } from "react";
import { BrowserFrame } from "./Frames";

const VIEWS = [
  { id: "lender", label: "Lender", src: "/images/screens/dash-lender.webp", alt: "Lender screen: a scatter plot of green score against access probability, with the green but invisible group listed beside it", who: "For a bank's credit team.", text: "Green score against the chance of formal credit. The people top left recycle reliably and have no credit history: lend there first." },
  { id: "producer", label: "Producer", src: "/images/screens/dash-producer.webp", alt: "Producer screen: a table of recovery lots with weight, pickups, price and status", who: "For a producer's compliance officer.", text: "Recovery lots by material, each sold once, each traced to the weighed pickups inside it." },
  { id: "operations", label: "Operations", src: "/images/screens/dash-operations.webp", alt: "Operations screen: totals, households by grade and the lots table", who: "For the team running the scheme.", text: "Kilos, payouts, households by grade, and the monthly step that builds lots." },
];

/** Three real screens, one at a time. */
export function DashboardTabs() {
  const [active, setActive] = useState(VIEWS[0].id);
  const view = VIEWS.find((v) => v.id === active) ?? VIEWS[0];
  return (
    <div className="mt-8 grid items-start gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div role="tablist" aria-label="Screens" className="flex gap-5 overflow-x-auto border-b border-line [scrollbar-width:none] lg:flex-col lg:gap-0 lg:border-b-0 lg:border-l">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="tab" aria-selected={active === v.id} onClick={() => setActive(v.id)}
            className={`shrink-0 border-b-2 pb-2.5 text-left lg:-ml-px lg:border-b-0 lg:border-l-2 lg:py-3 lg:pl-5 ${active === v.id ? "border-forest" : "border-transparent"}`}>
            <span className={`block text-[15px] font-semibold ${active === v.id ? "text-forest" : "text-body"}`}>{v.label}</span>
            <span className={`mt-1 hidden text-[13.5px] leading-snug text-body lg:block ${active === v.id ? "" : "lg:hidden"}`}><strong className="font-medium text-ink">{v.who}</strong> {v.text}</span>
          </button>
        ))}
      </div>
      <div>
        <BrowserFrame key={view.id} src={view.src} alt={view.alt} width={1200} height={750} />
        <p className="mt-4 text-[14px] text-body lg:hidden"><strong className="font-medium text-ink">{view.who}</strong> {view.text}</p>
      </div>
    </div>
  );
}
