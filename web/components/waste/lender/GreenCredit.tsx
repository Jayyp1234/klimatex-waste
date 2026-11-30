"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { ApiError } from "@/lib/api";
import { TRICYCLE_LOAN, approveLoan, fetchPortfolio, naira, type Person, type Portfolio } from "@/lib/waste-market";

const describe = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");
const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;
const isApproved = (p: Person) => ["approved", "active", "disbursed"].includes(p.loan_status.toLowerCase());
const LOAN_TEXT: Record<string, string> = { none: "No offer", offered: "Offer sent", accepted: "Accepted by collector", approved: "Approved", active: "Active", disbursed: "Disbursed" };

/* ---------- scatter plot ---------- */

const W = 640;
const H = 400;
const M = { top: 16, right: 16, bottom: 44, left: 48 };

function Scatter({ portfolio, focus, onFocus }: { portfolio: Portfolio; focus: Person | null; onFocus: (p: Person | null) => void }) {
  const people = portfolio.people;
  const accessCut = portfolio.model.cutoff ?? 0.1;
  const greenCut = portfolio.model.green_cutoff ?? 60;
  const maxX = Math.max(0.2, Math.ceil(Math.max(accessCut, ...people.map((p) => p.access_probability)) * 20) / 20);
  const x = (v: number) => M.left + (Math.min(v, maxX) / maxX) * (W - M.left - M.right);
  const y = (v: number) => H - M.bottom - (Math.max(0, Math.min(100, v)) / 100) * (H - M.top - M.bottom);
  const step = maxX > 0.5 ? 0.1 : 0.05;
  const xTicks = Array.from({ length: Math.round(maxX / step) + 1 }, (_, i) => i * step);
  const q = portfolio.quadrants;
  const corner = "fill-[#41504a] text-[11px] font-medium";

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Scatter plot of ${people.length} people: green score against access probability. ${q.green_invisible} are green but invisible.`} className="h-auto w-full" onMouseLeave={() => onFocus(null)}>
      {/* The quadrant a lender should look at first */}
      <rect x={x(0)} y={y(100)} width={x(accessCut) - x(0)} height={y(greenCut) - y(100)} fill="#e4f3d5" />

      {[0, 20, 40, 60, 80, 100].map((t) => (
        <g key={t}>
          <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="#eef1ed" />
          <text x={M.left - 8} y={y(t) + 4} textAnchor="end" className="fill-[#6b7872] text-[11px] tabular-nums">{t}</text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={t} x={x(t)} y={H - M.bottom + 16} textAnchor="middle" className="fill-[#6b7872] text-[11px] tabular-nums">{Math.round(t * 100)}%</text>
      ))}
      <line x1={M.left} x2={W - M.right} y1={H - M.bottom} y2={H - M.bottom} stroke="#c9d2c8" />
      <line x1={M.left} x2={M.left} y1={M.top} y2={H - M.bottom} stroke="#c9d2c8" />

      {/* Cutoffs */}
      <line x1={x(accessCut)} x2={x(accessCut)} y1={M.top} y2={H - M.bottom} stroke="#0b3f2a" strokeDasharray="4 4" />
      <line x1={M.left} x2={W - M.right} y1={y(greenCut)} y2={y(greenCut)} stroke="#0b3f2a" strokeDasharray="4 4" />
      <text x={x(accessCut) + 5} y={H - M.bottom - 6} className="fill-[#0b3f2a] text-[10.5px]">access cutoff {pct(accessCut)}</text>
      <text x={W - M.right - 4} y={y(greenCut) + 13} textAnchor="end" className="fill-[#0b3f2a] text-[10.5px]">green cutoff {greenCut}</text>

      {/* Quadrant counts */}
      <text x={M.left + 8} y={M.top + 14} className="fill-[#0b3f2a] text-[12px] font-semibold">Green but invisible · {q.green_invisible}</text>
      <text x={W - M.right - 8} y={M.top + 14} textAnchor="end" className={corner}>Green and visible · {q.green_visible}</text>
      <text x={M.left + 8} y={H - M.bottom - 22} className={corner}>Not yet green, invisible · {q.not_green_invisible}</text>
      <text x={W - M.right - 8} y={H - M.bottom - 22} textAnchor="end" className={corner}>Not yet green, visible · {q.not_green_visible}</text>

      {people.map((p) => {
        const hot = p.quadrant === "green_invisible";
        const on = focus?.id === p.id;
        const colour = hot ? "#14683f" : "#7f8b85";
        const cx = x(p.access_probability);
        const cy = y(p.green_score);
        const common = { onMouseEnter: () => onFocus(p), onClick: () => onFocus(on ? null : p), style: { cursor: "pointer" } };
        return p.role === "household" ? (
          <circle key={p.id} cx={cx} cy={cy} r={on ? 6.5 : 4.5} fill="#fff" stroke={colour} strokeWidth={on ? 2.5 : 1.8} {...common} />
        ) : (
          <rect key={p.id} x={cx - (on ? 6 : 4.5)} y={cy - (on ? 6 : 4.5)} width={on ? 12 : 9} height={on ? 12 : 9} rx={1.5} fill={isApproved(p) ? "#e3a600" : colour} stroke="#fff" strokeWidth={1} {...common} />
        );
      })}

      <text x={(M.left + W - M.right) / 2} y={H - 6} textAnchor="middle" className="fill-[#41504a] text-[11.5px]">Access probability (chance of formal borrowing for a similar profile)</text>
      <text transform={`translate(13 ${(M.top + H - M.bottom) / 2}) rotate(-90)`} textAnchor="middle" className="fill-[#41504a] text-[11.5px]">Green score</text>
    </svg>
  );
}

function Skeleton() {
  return (
    <div id="green-credit" aria-busy="true" className="grid gap-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div>
        <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle size={16} className="animate-spin" /> Loading portfolio…</p>
        <div className="mt-3 aspect-[640/400] w-full animate-pulse rounded-lg bg-[#f1f4f0]" />
      </div>
      <div className="space-y-3 pt-8">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-9 animate-pulse rounded bg-[#f1f4f0]" />)}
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
  const [focus, setFocus] = useState<Person | null>(null);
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

  const invisible = useMemo(
    () => (portfolio?.people ?? []).filter((p) => p.quadrant === "green_invisible").sort((a, b) => Number(b.loan_id !== null) - Number(a.loan_id !== null) || b.green_score - a.green_score),
    [portfolio],
  );

  if (error) return <p id="green-credit" role="alert" className="text-sm text-red-700">{error}</p>;
  if (!portfolio) return <Skeleton />;

  const m = portfolio.model;
  const real = live && !/fallback|heuristic|placeholder/i.test(m.source);
  const offer = invisible.find((p) => p.loan_kobo) ?? null;
  const amount = offer?.loan_kobo ?? TRICYCLE_LOAN.amount_kobo;
  const weeks = offer?.loan_weeks ?? TRICYCLE_LOAN.weeks;

  const approve = async (person: Person) => {
    setBusy(person.id);
    setNotice("");
    try {
      await approveLoan(person, live);
      setNotice(`Loan approved for ${person.name}.`);
      setVersion((v) => v + 1);
    } catch (e) {
      setNotice(describe(e));
    }
    setBusy(null);
  };

  const th = "px-3 py-2 text-[11.5px] font-medium uppercase tracking-[0.04em] text-muted";

  return (
    <div id="green-credit" className="scroll-mt-28">
      <p className="text-[12.5px] text-muted">
        {real ? (
          <>
            <Link href="/insights/" className="text-leaf hover:underline">Findex 2025 model</Link>
            {m.auc ? ` · AUC ${m.auc.toFixed(2)} random split` : ""}{m.auc_grouped_cv ? `, ${m.auc_grouped_cv.toFixed(2)} countries held out` : ""}{m.auc_nigeria ? `, ${(Math.round(m.auc_nigeria * 100 + 1e-9) / 100).toFixed(2)} Nigeria held out` : ""}
          </>
        ) : (
          <>Access probabilities are a rough stand-in, not the trained model{live ? "" : " (the API can't be reached; sample people shown)"}. <Link href="/insights/" className="text-leaf hover:underline">About the model</Link></>
        )}
        {" · "}Synthetic pilot data. Loan terms are illustrative.
      </p>

      <div className="mt-5 grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section aria-labelledby="scatter-title" className="min-w-0">
          <h2 id="scatter-title" className="text-[16px] font-semibold tracking-tight">Green score against access to credit</h2>
          <p className="mt-0.5 text-[13px] text-body">{portfolio.people.length} people. Green score comes from verified pickups on this platform; access probability from the model.</p>
          <div className="mt-3">
            <Scatter portfolio={portfolio} focus={focus} onFocus={setFocus} />
          </div>
          <div className="mt-1 flex min-h-[40px] flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[12.5px]">
            <p aria-live="polite" className="text-ink">
              {focus ? (
                <><strong>{focus.name}</strong> · <span className="capitalize">{focus.role}</span>{focus.area ? `, ${focus.area}` : ""} · green score <strong className="tabular-nums">{Math.round(focus.green_score)}</strong> · access <strong className="tabular-nums">{pct(focus.access_probability)}</strong></>
              ) : (
                <span className="text-muted">Hover or tap a point to see who it is.</span>
              )}
            </p>
            <p className="flex items-center gap-4 text-body">
              <span className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden><rect width="10" height="10" rx="1.5" fill="#14683f" /></svg> Collector</span>
              <span className="inline-flex items-center gap-1.5"><svg width="11" height="11" aria-hidden><circle cx="5.5" cy="5.5" r="4" fill="#fff" stroke="#14683f" strokeWidth="1.8" /></svg> Household</span>
            </p>
          </div>
          <p className="mt-2 text-[12px] text-muted">The model shows associations in survey data, not causes. Use it as a second opinion, not a lending rule.</p>
        </section>

        <section id="loan-approvals" aria-labelledby="invisible-title" className="min-w-0 scroll-mt-28">
          <h2 id="invisible-title" className="text-[16px] font-semibold tracking-tight">Green but invisible <span className="font-normal text-muted">· {invisible.length}</span></h2>
          <p className="mt-0.5 text-[13px] text-body">
            Strong recycling record, low chance of formal credit. Offer: <strong className="text-ink">{naira(amount)} over {weeks} weeks</strong> for a {TRICYCLE_LOAN.purpose}, repaid from recycling sales (illustrative).
          </p>
          {notice && <p role="status" className="mt-2 text-[13px] font-medium text-forest">{notice}</p>}
          <div className="mt-3 max-h-[470px] overflow-auto border-y border-line">
            <table className="w-full min-w-[520px] text-left text-[13.5px]">
              <thead className="sticky top-0 bg-white shadow-[0_1px_0_#e1e7e0]">
                <tr><th className={`${th} pl-0`}>Name</th><th className={th}>Area</th><th className={`${th} text-right`}>Green</th><th className={`${th} text-right`}>Access</th><th className={th}>Loan</th><th className={`${th} pr-0`} /></tr>
              </thead>
              <tbody>
                {invisible.map((p) => (
                  <tr key={p.id} onMouseEnter={() => setFocus(p)} onMouseLeave={() => setFocus(null)} className={`border-t border-line ${focus?.id === p.id ? "bg-[#f6f9f5]" : ""}`}>
                    <td className="py-2 pl-0 pr-3"><span className="block font-medium leading-tight">{p.name}</span><span className="block text-[12px] capitalize leading-tight text-muted">{p.role}</span></td>
                    <td className="px-3 py-2.5 text-body">{p.area ?? "–"}</td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">{Math.round(p.green_score)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(p.access_probability)}</td>
                    <td className={`px-3 py-2.5 ${isApproved(p) ? "font-medium text-forest" : p.loan_id === null ? "text-muted" : "text-ink"}`}>{LOAN_TEXT[p.loan_status] ?? p.loan_status}</td>
                    <td className="py-1.5 pl-3 pr-0 text-right">
                      {p.loan_id !== null && !isApproved(p) && (
                        <button type="button" onClick={() => approve(p)} disabled={busy !== null} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-forest px-3 text-[12.5px] font-medium text-white hover:bg-forest-hover disabled:opacity-70">
                          {busy === p.id && <LoaderCircle size={13} className="animate-spin" />} Approve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {invisible.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-body">No one is in this group yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
