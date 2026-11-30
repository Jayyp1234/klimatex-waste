"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Bike, LoaderCircle } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Panel, Pill } from "@/components/household/ui";
import { TRICYCLE_LOAN, approveLoan, fetchPortfolio, naira, type Person, type Portfolio, type Quadrant } from "@/lib/waste-market";

const describe = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");
const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
const isApproved = (p: Person) => ["approved", "active", "disbursed"].includes(p.loan_status.toLowerCase());

/** Row 1 is high green score, row 2 low; column 1 is low access probability, column 2 high. */
const CELLS: { key: Quadrant; title: string; note: string }[] = [
  { key: "green_invisible", title: "Green but invisible", note: "Steady recyclers the bank can't see yet. Lend here." },
  { key: "green_visible", title: "Green and visible", note: "Already likely to borrow. Offer green products." },
  { key: "not_green_invisible", title: "Not yet green, invisible", note: "Start with a wallet and pickups." },
  { key: "not_green_visible", title: "Not yet green, visible", note: "Banked. Nudge towards sorting." },
];

function Cell({ cell, people, count }: { cell: (typeof CELLS)[number]; people: Person[]; count: number }) {
  const hot = cell.key === "green_invisible";
  const span = (values: number[]) => {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    return (v: number) => (hi === lo ? 0.5 : (v - lo) / (hi - lo));
  };
  const x = span(people.map((p) => p.access_probability));
  const y = span(people.map((p) => p.green_score));
  return (
    <div className={`relative min-h-[150px] rounded-xl p-3.5 ${hot ? "bg-[#e4f3d5] ring-2 ring-leaf" : "bg-[#f6f8f5]"}`}>
      <div className="flex items-baseline justify-between gap-2">
        <p className={`text-[13.5px] font-semibold ${hot ? "text-forest" : "text-ink"}`}>{cell.title}</p>
        <p className="text-[22px] font-semibold leading-none tabular-nums">{count}</p>
      </div>
      <p className="mt-0.5 max-w-[230px] text-[12px] text-body">{cell.note}</p>
      <div className="relative mx-2 mt-2 h-[64px]" aria-hidden>
        {people.map((p) => (
          <span
            key={p.id}
            title={`${p.name}: green score ${Math.round(p.green_score)}, access ${pct(p.access_probability)}`}
            className={`absolute h-3 w-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white ${isApproved(p) ? "bg-[#e3a600]" : hot ? "bg-leaf" : "bg-[#8a968f]"}`}
            style={{ left: `${8 + x(p.access_probability) * 84}%`, bottom: `${10 + y(p.green_score) * 80}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** The lender's decision: who recycles reliably (platform data) against who the model expects to reach formal credit. */
export function GreenCredit() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [live, setLive] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    fetchPortfolio()
      .then((r) => {
        if (stale) return;
        setPortfolio(r.data);
        setLive(r.live);
      })
      .catch((e) => !stale && setError(describe(e)));
    return () => {
      stale = true;
    };
  }, [version]);

  if (error) return <p id="green-credit" role="alert" className="rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-700">{error}</p>;
  if (!portfolio) return <div id="green-credit" className="flex items-center gap-2 py-10 text-sm text-muted"><LoaderCircle size={18} className="animate-spin" /> Loading green credit…</div>;

  const real = live && /findex|model|real|trained/i.test(portfolio.model.source) && !/fallback|heuristic|placeholder/i.test(portfolio.model.source);
  const invisible = portfolio.people.filter((p) => p.quadrant === "green_invisible").sort((a, b) => Number(b.loan_id !== null) - Number(a.loan_id !== null) || b.green_score - a.green_score);

  const approve = async (person: Person) => {
    setBusy(person.id);
    setNotice("");
    try {
      await approveLoan(person, live);
      setNotice(`Loan approved for ${person.name}. Illustrative terms; no money moves in this pilot.`);
      setVersion((v) => v + 1);
    } catch (e) {
      setNotice(describe(e));
    }
    setBusy(null);
  };

  return (
    <div id="green-credit" className="scroll-mt-6 space-y-5">
      <div className="flex flex-wrap items-center gap-2.5">
        <Pill tone="amber">Synthetic pilot data</Pill>
        {real ? (
          <Pill tone="green"><BadgeCheck size={12} /> Access probabilities: Findex 2025 model{portfolio.model.auc ? ` · AUC ${portfolio.model.auc.toFixed(3)} random split` : ""}</Pill>
        ) : (
          <Pill tone="grey">Access probabilities: fallback estimate, not the trained model{live ? "" : " (API not reachable, sample people shown)"}</Pill>
        )}
        {real && portfolio.model.auc_grouped_cv && <Pill tone="grey">AUC {portfolio.model.auc_grouped_cv.toFixed(3)} grouped by country</Pill>}
        {real && portfolio.model.auc_nigeria && <Pill tone="grey">AUC {portfolio.model.auc_nigeria.toFixed(3)} Nigeria held out</Pill>}
        <Link href="/insights/" className="text-[13px] font-medium text-leaf hover:underline">How the model works</Link>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel title="Green score against access to credit" description="Green score comes from verified pickups on this platform. Access probability is the chance of formal borrowing for a similar profile in Global Findex 2025.">
          <div className="grid grid-cols-[18px_minmax(0,1fr)] gap-2">
            <p className="flex items-center justify-center text-[11px] font-medium text-muted [writing-mode:vertical-rl] rotate-180">Green score: low → high{portfolio.model.green_cutoff ? ` (line at ${portfolio.model.green_cutoff})` : ""}</p>
            <div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {CELLS.map((cell) => (
                  <Cell key={cell.key} cell={cell} count={portfolio.quadrants[cell.key]} people={portfolio.people.filter((p) => p.quadrant === cell.key)} />
                ))}
              </div>
              <p className="mt-2 text-center text-[11px] font-medium text-muted">Access probability: low → high{portfolio.model.cutoff ? ` (line at ${pct(portfolio.model.cutoff)})` : ""}</p>
            </div>
          </div>
          {portfolio.model.note && live && !real && <p className="mt-3 rounded-lg bg-[#eef0ec] px-3 py-2 text-[12px] text-body">{portfolio.model.note}</p>}
          <p className="mt-3 text-[12px] text-muted">The model shows associations in survey data, not causes. It is a second opinion, not a lending rule.</p>
        </Panel>

        <div id="loan-approvals" className="scroll-mt-6">
        <Panel title="Green but invisible" description={`${invisible.length} ${invisible.length === 1 ? "person" : "people"} with a strong recycling record and a low chance of formal credit.`} flush>
          <div className="flex items-start gap-3 border-b border-line bg-[#fbfcfa] px-5 py-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mint text-forest"><Bike size={18} /></span>
            <p className="text-[13px] text-body">
              <strong className="text-ink">Tricycle loan offer (illustrative).</strong> {naira(TRICYCLE_LOAN.amount_kobo)} over {TRICYCLE_LOAN.months} months, about {naira(TRICYCLE_LOAN.monthly_kobo)} a month, repaid from recycling payouts. A tricycle lets a collector carry more per trip.
            </p>
          </div>
          {notice && <p role="status" className="border-b border-line bg-mint px-5 py-2.5 text-[13px] font-medium text-forest">{notice}</p>}
          {invisible.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-body">No one is in this group yet.</p>
          ) : (
            <ul className="max-h-[420px] overflow-auto">
              {invisible.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold">{p.name} <span className="text-[12.5px] font-normal capitalize text-muted">· {p.role}{p.area ? `, ${p.area}` : ""}</span></p>
                    <p className="text-[12.5px] text-body">Green score <strong className="text-ink">{Math.round(p.green_score)}</strong> · access probability <strong className="text-ink">{pct(p.access_probability)}</strong>{p.loan_status === "accepted" ? " · collector accepted the offer" : p.loan_status === "offered" ? " · offer sent" : ""}</p>
                  </div>
                  {isApproved(p) ? (
                    <Pill tone="green"><BadgeCheck size={12} /> Loan approved</Pill>
                  ) : p.loan_id === null ? (
                    <span className="text-[12.5px] text-muted">No offer yet</span>
                  ) : (
                    <button type="button" onClick={() => approve(p)} disabled={busy !== null} className="inline-flex h-9 items-center gap-2 rounded-lg bg-forest px-3.5 text-[13px] font-medium text-white hover:bg-forest-hover disabled:opacity-70">
                      {busy === p.id && <LoaderCircle size={14} className="animate-spin" />} Approve loan
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        </div>
      </div>
    </div>
  );
}
