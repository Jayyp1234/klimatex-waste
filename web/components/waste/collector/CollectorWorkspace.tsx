"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, ClipboardList, Gauge, Landmark, LoaderCircle, MapPin, Plus, Scale } from "lucide-react";
import { DataNote } from "@/components/waste/household/parts";
import { PayoutPill } from "@/components/waste/household/RecyclingPage";
import {
  acceptLoan,
  acceptRequest,
  errorText,
  flagLabel,
  formatKg,
  formatKobo,
  loadCollectorWaste,
  loadPickupRequests,
  loadPrices,
  materialLabel,
  wasteDate,
  type CollectorWaste,
  type PickupRequest,
  type Price,
} from "@/lib/waste";
import { NewPickup } from "./NewPickup";

type Tab = "requests" | "pickup" | "score";
type State = { me: CollectorWaste; requests: PickupRequest[]; prices: Price[]; live: boolean };

const TABS: { id: Tab; label: string; icon: typeof Plus }[] = [
  { id: "requests", label: "Requests", icon: ClipboardList },
  { id: "pickup", label: "New pickup", icon: Plus },
  { id: "score", label: "Score and loan", icon: Gauge },
];

const card = "rounded-2xl border border-line bg-white p-4 sm:p-5";

/** The collector's phone screen: accept requests, record a weighed pickup, watch the score and loan. */
export function CollectorWorkspace() {
  const [tab, setTab] = useState<Tab>("requests");
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState<PickupRequest | null>(null);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [me, requests, prices] = await Promise.all([loadCollectorWaste(), loadPickupRequests(), loadPrices()]);
      setState({ me: me.data, requests: requests.data, prices: prices.data, live: me.live && prices.live });
      setError("");
    } catch (e) {
      setError(errorText(e, "Your workspace couldn't be loaded. Refresh to try again."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // The app shell's menu links to #requests, #new-pickup and #score-and-loan; follow them.
  useEffect(() => {
    const follow = () => {
      const hash = window.location.hash.slice(1);
      if (hash === "requests") setTab("requests");
      else if (hash.startsWith("new")) setTab("pickup");
      else if (hash.startsWith("score") || hash === "loan") setTab("score");
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  if (!state) {
    return (
      <div className={card}>
        {error ? <p className="text-sm text-red-800">{error}</p> : <p className="flex items-center gap-2 text-sm text-body"><LoaderCircle size={16} className="animate-spin" /> Loading</p>}
      </div>
    );
  }

  const { me, requests, prices, live } = state;
  const start = (r: PickupRequest | null) => {
    setRequest(r);
    setFormKey((k) => k + 1);
    setTab("pickup");
  };

  return (
    <div className="mx-auto max-w-[720px] space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-forest px-4 py-3.5 text-white">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{me.name}</p>
          <p className="text-xs text-white/70">{formatKg(me.verified_kg)} verified · {me.weeks_active} week{me.weeks_active === 1 ? "" : "s"} active</p>
        </div>
        <button type="button" onClick={() => setTab("score")} className="shrink-0 rounded-xl bg-white/10 px-3 py-1.5 text-right hover:bg-white/15">
          <span className="block text-[11px] text-white/70">Green Credit Score</span>
          <span className="text-[20px] font-semibold leading-tight">{Math.round(me.score)}{me.band && <span className="ml-1.5 text-xs font-medium text-lime">{me.band}</span>}</span>
        </button>
      </div>

      <div role="tablist" aria-label="Collector" className="sticky top-0 z-10 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-white p-1">
        {TABS.map(({ id, label, icon: TabIcon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => (id === "pickup" && tab !== "pickup" ? start(null) : setTab(id))}
            className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-medium transition ${tab === id ? "bg-forest text-white" : "text-ink hover:bg-mint"}`}>
            <TabIcon size={16} /> {label}
          </button>
        ))}
      </div>

      <DataNote live={live} />

      {tab === "requests" && <Requests requests={requests} prices={prices} onChanged={load} onStart={start} />}
      {tab === "pickup" && <NewPickup key={formKey} prices={prices} request={request} onDone={() => { setRequest(null); void load(); }} />}
      {tab === "score" && <Score me={me} onChanged={load} live={live} />}
    </div>
  );
}

function Requests({ requests, prices, onChanged, onStart }: { requests: PickupRequest[]; prices: Price[]; onChanged: () => Promise<void>; onStart: (r: PickupRequest | null) => void }) {
  const [busy, setBusy] = useState<number | string | null>(null);
  const [error, setError] = useState("");
  const shown = requests.filter((r) => ["open", "accepted", "pending"].includes(r.status.toLowerCase()));

  async function accept(r: PickupRequest) {
    setBusy(r.id);
    setError("");
    try {
      await acceptRequest(r.id);
      await onChanged();
    } catch (e) {
      setError(errorText(e, "That request couldn't be accepted. It may already be taken."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-800">{error}</p>}
      {shown.length === 0 && (
        <div className={`${card} text-center`}>
          <p className="text-[15px] font-medium">No pickup requests right now</p>
          <p className="mt-1 text-sm text-body">You can still record a pickup for any household with their phone number.</p>
        </div>
      )}
      {shown.map((r) => {
        const accepted = r.status.toLowerCase() === "accepted";
        return (
          <article key={r.id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold">{r.household_name || "Household"}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-body">
                  {r.area && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {r.area}</span>}
                  <span className="inline-flex items-center gap-1"><CalendarDays size={13} /> {wasteDate(r.preferred_date)}</span>
                </p>
              </div>
              <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${accepted ? "bg-[#e4f3d5] text-[#27500a]" : "bg-[#faeeda] text-[#633806]"}`}>{accepted ? "Yours" : "Open"}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {r.materials.map((m) => <span key={m} className="rounded-full bg-mint px-2.5 py-1 text-[12.5px] font-medium text-forest">{materialLabel(m, prices)}</span>)}
            </div>
            {r.note && <p className="mt-2.5 text-[13.5px] text-body">“{r.note}”</p>}
            <div className="mt-4">
              {accepted ? (
                <button type="button" onClick={() => onStart(r)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-semibold text-white hover:bg-forest-hover">
                  <Scale size={16} /> Weigh this pickup
                </button>
              ) : (
                <button type="button" disabled={busy === r.id} onClick={() => void accept(r)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-forest text-sm font-semibold text-forest hover:bg-mint disabled:opacity-60">
                  {busy === r.id ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Accept request
                </button>
              )}
            </div>
          </article>
        );
      })}
      <button type="button" onClick={() => onStart(null)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white text-sm font-medium hover:bg-mint">
        <Plus size={16} /> Record a pickup without a request
      </button>
    </div>
  );
}

function Score({ me, onChanged, live }: { me: CollectorWaste; onChanged: () => Promise<void>; live: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const offer = me.loan_offer;
  const loan = me.loan;

  async function take() {
    setBusy(true);
    setError("");
    try {
      await acceptLoan();
      await onChanged();
    } catch (e) {
      setError(errorText(e, "The offer couldn't be accepted. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3.5">
      <section className={card}>
        <p className="text-[13px] font-medium text-body">Green Credit Score</p>
        <p className="mt-1 flex items-baseline gap-2.5">
          <span className="text-[44px] font-semibold leading-none tracking-tight">{Math.round(me.score)}</span>
          <span className="text-sm text-body">out of 100</span>
          {me.band && <span className="rounded-md bg-[#e4f3d5] px-2 py-0.5 text-xs font-semibold text-[#27500a]">{me.band}</span>}
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-mint-strong"><div className="h-full rounded-full bg-leaf" style={{ width: `${Math.max(0, Math.min(100, me.score))}%` }} /></div>
        <p className="mt-3 text-[13px] text-body">Built from your verified pickups. Every weighed, checked bag adds to it. A lender can read it as your work record.</p>
        {me.parts.length > 0 && (
          <ul className="mt-4 space-y-3 border-t border-line pt-4">
            {me.parts.map((p) => {
              const share = p.max > 0 ? p.value / p.max : 0;
              return (
                <li key={p.name}>
                  <div className="flex items-center justify-between text-[13.5px]">
                    <span>{flagLabel(p.name)}</span>
                    <span className="font-semibold">{Math.round(p.value)}<span className="font-normal text-muted"> / {p.max}</span></span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mint-strong"><div className="h-full rounded-full bg-lime" style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} /></div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {offer && !loan && (
        <section className="rounded-2xl border border-leaf bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Landmark size={18} className="text-leaf" /> Loan offer</p>
            {offer.illustrative && <span className="rounded-md bg-[#faeeda] px-2 py-0.5 text-xs font-medium text-[#633806]">Illustrative</span>}
          </div>
          <p className="mt-2 text-[30px] font-semibold leading-tight tracking-tight">{formatKobo(offer.amount_kobo)}</p>
          <p className="mt-1 text-sm text-body">{offer.purpose ? `For: ${offer.purpose.toLowerCase()}. ` : ""}Repaid over {offer.term_weeks} weeks from your recycling income.</p>
          <p className="mt-2 text-xs text-muted">Amount and terms are illustrative. This is a demonstration, not a real credit offer.</p>
          {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
          <button type="button" disabled={busy} onClick={() => void take()} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-[15px] font-semibold text-white hover:bg-forest-hover disabled:opacity-60">
            {busy ? <LoaderCircle size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} Accept offer
          </button>
        </section>
      )}

      {loan && (
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Landmark size={18} className="text-leaf" /> Your loan</p>
            <span className="rounded-md bg-[#e4f3d5] px-2 py-0.5 text-xs font-medium text-[#27500a]">{flagLabel(loan.status || "active")}</span>
          </div>
          <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight">{formatKobo(loan.principal_kobo)}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-mint-strong"><div className="h-full rounded-full bg-leaf" style={{ width: `${loan.principal_kobo > 0 ? Math.min(100, (loan.repaid_kobo / loan.principal_kobo) * 100) : 0}%` }} /></div>
          <p className="mt-2 text-sm text-body">{formatKobo(loan.repaid_kobo)} repaid · {formatKobo(Math.max(0, loan.principal_kobo - loan.repaid_kobo))} left</p>
          <p className="mt-2 text-xs text-muted">Illustrative terms{live ? "" : " · sample data"}.</p>
        </section>
      )}

      {!offer && !loan && (
        <section className={card}>
          <p className="flex items-center gap-2 text-[15px] font-semibold"><Landmark size={18} className="text-muted" /> No loan offer yet</p>
          <p className="mt-1 text-sm text-body">Keep recording verified pickups. An offer appears here when your score is high enough.</p>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        <h3 className="border-b border-line px-4 py-3.5 text-[15px] font-semibold sm:px-5">Recent pickups</h3>
        {me.pickups.length === 0 ? <p className="px-5 py-8 text-center text-sm text-body">No pickups recorded yet.</p> : (
          <ul className="divide-y divide-line">
            {me.pickups.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                <span className="min-w-0"><span className="block truncate font-medium">{p.who}</span><span className="text-xs text-body">{wasteDate(p.at)} · {formatKg(p.kg)}</span></span>
                <span className="flex shrink-0 items-center gap-2.5"><span className="font-semibold">{formatKobo(p.kobo)}</span>{p.status && <PayoutPill status={p.status} />}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {me.sales.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-line bg-white">
          <h3 className="border-b border-line px-4 py-3.5 text-[15px] font-semibold sm:px-5">Sales to aggregators</h3>
          <ul className="divide-y divide-line">
            {me.sales.slice(0, 8).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                <span className="min-w-0"><span className="block truncate font-medium">{s.what}</span><span className="text-xs text-body">{wasteDate(s.at)} · {formatKg(s.kg)}</span></span>
                <span className="shrink-0 font-semibold">{formatKobo(s.kobo)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
