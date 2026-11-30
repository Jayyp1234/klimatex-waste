"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Camera, CheckCircle2, LoaderCircle, MapPin, ScanSearch, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { GradeChange } from "@/components/waste/household/parts";
import {
  checkSorting,
  errorText,
  flagLabel,
  formatKg,
  formatKobo,
  materialLabel,
  newIdempotencyKey,
  sha256Hex,
  submitPickup,
  type PickupRequest,
  type PickupResult,
  type Price,
  type SortingCheck,
} from "@/lib/waste";

type Photo = { file: File; url: string; hash: string };
type Place = { state: "asking" | "ok" | "off"; lat: number | null; lng: number | null };

const input = "block h-12 w-full rounded-xl border border-line bg-white px-3.5 text-[16px] text-ink outline-none focus:border-leaf";
const primary = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest px-5 text-[15px] font-semibold text-white hover:bg-forest-hover disabled:opacity-50";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-5 sm:p-6">
      <h3 className="flex items-center gap-2.5 text-[16px] font-semibold">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-forest text-[13px] font-semibold text-white">{n}</span>
        {title}
      </h3>
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

export function NewPickup({ prices, request, onDone }: { prices: Price[]; request: PickupRequest | null; onDone: () => void }) {
  const [phone, setPhone] = useState(request?.household_phone ?? "");
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [check, setCheck] = useState<SortingCheck | "checking" | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [place, setPlace] = useState<Place>({ state: "asking", lat: null, lng: null });
  const [key, setKey] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ data: PickupResult; live: boolean; kg: number } | null>(null);
  const checkRun = useRef(0);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setPlace({ state: "off", lat: null, lng: null });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => setPlace({ state: "ok", lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setPlace({ state: "off", lat: null, lng: null }),
      { timeout: 8000, maximumAge: 60000 },
    );
  }, []);

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  const items = useMemo(
    () => prices.map((p) => ({ material: p.material, kg: Number(weights[p.material]) })).filter((i) => Number.isFinite(i.kg) && i.kg > 0),
    [prices, weights],
  );
  const totalKg = items.reduce((s, i) => s + i.kg, 0);
  const estimate = Math.round(items.reduce((s, i) => s + i.kg * (prices.find((p) => p.material === i.material)?.kobo_per_kg ?? 0), 0));
  const declared = items.length ? items.reduce((a, b) => (b.kg > a.kg ? b : a)).material : "";

  async function runCheck(file: File, against: string) {
    const run = ++checkRun.current;
    setCheck("checking");
    setConfirmed(false);
    const answer = await checkSorting(file, against);
    if (run === checkRun.current) setCheck(answer);
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    const hash = await sha256Hex(file);
    setPhoto({ file, url: URL.createObjectURL(file), hash });
    void runCheck(file, declared);
  }

  // Same rule as the server: an unsure answer, or a class that was not weighed, needs the collector to confirm.
  const settled = typeof check === "object" && check !== null ? check : null;
  const sorted = settled && settled.available ? settled : null;
  const mismatch = sorted !== null && items.length > 0 && !items.some((i) => i.material === sorted.top_class);
  const needsConfirm = settled !== null && (sorted === null || sorted.needs_confirmation || mismatch);
  const ready = phone.replace(/\D/g, "").length >= 10 && items.length > 0 && photo !== null && check !== "checking" && (!needsConfirm || confirmed);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || !photo) return;
    setBusy(true);
    setError("");
    try {
      const response = await submitPickup({
        household_phone: phone.replace(/[^\d+]/g, ""),
        ...(request ? { request_id: request.id } : {}),
        items,
        photo_hash: photo.hash,
        ...(sorted ? { photo_class: sorted.top_class, photo_confidence: sorted.confidence } : {}),
        confirmed_by_collector: needsConfirm ? confirmed : false,
        lat: place.lat,
        lng: place.lng,
        idempotency_key: key,
      });
      setResult({ data: response.data, live: response.live, kg: totalKg });
    } catch (e) {
      // The same key goes out again on retry, so a pickup that did land is never paid twice.
      setError(errorText(e, "The pickup couldn't be saved. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setResult(null);
    setPhone("");
    setWeights({});
    setPhoto(null);
    setCheck(null);
    setConfirmed(false);
    setKey(newIdempotencyKey());
    onDone();
  }

  if (result) return <Result result={result.data} live={result.live} kg={result.kg} items={items} prices={prices} phone={phone} onAgain={again} />;

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <Step n={1} title="Whose waste is this?">
        <label className="block text-[13px] font-medium text-body">
          Household phone number
          <input type="tel" inputMode="tel" autoComplete="off" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0700 001 0012" className={`mt-1.5 ${input}`} />
        </label>
        {request && <p className="mt-2 text-[13px] text-body">From {request.household_name || "a"} pickup request{request.area ? ` in ${request.area}` : ""}.</p>}
      </Step>

      <Step n={2} title="Weigh each material">
        <p className="mb-3 text-[13px] text-body">Type what the scale shows, in kilos. Leave the rest empty.</p>
        <div className="space-y-2">
          {prices.map((p) => (
            <label key={p.material} className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-medium">{p.label}</span>
                <span className="block text-xs text-muted">{p.kobo_per_kg > 0 ? `${formatKobo(p.kobo_per_kg)} / kg` : "No payout"}</span>
              </span>
              <span className="relative w-[124px] shrink-0">
                <input type="number" inputMode="decimal" min="0" max="500" step="0.1" value={weights[p.material] ?? ""} aria-label={`${p.label} in kilos`}
                  onChange={(e) => setWeights((w) => ({ ...w, [p.material]: e.target.value }))} placeholder="0.0" className={`${input} pr-10 text-right`} />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">kg</span>
              </span>
            </label>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl bg-mint px-3.5 py-3 text-sm">
          <span className="text-[15px] font-semibold tabular-nums">{formatKg(totalKg)} <span className="font-normal text-body">on the scale</span></span>
          <span className="text-right"><span className="text-[15px] font-semibold tabular-nums">≈ {formatKobo(estimate)}</span><span className="block text-xs text-body">to the household, illustrative</span></span>
        </div>
      </Step>

      <Step n={3} title="Photograph the bag">
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-leaf bg-mint px-4 py-4 text-[15px] font-medium text-forest hover:bg-mint-strong">
          <Camera size={18} /> {photo ? "Retake photo" : "Take or upload a photo"}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void onPhoto(e.target.files?.[0])} />
        </label>
        {photo && (
          <div className="mt-3 flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt="The bag you photographed" className="h-24 w-24 shrink-0 rounded-xl border border-line object-cover" />
            <div className="min-w-0 flex-1 text-[13.5px]">
              <SortingResult check={check} declared={declared} mismatch={mismatch} prices={prices} />
              <p className="mt-1.5 truncate font-mono text-[11px] text-muted" title={photo.hash}>Photo ID {photo.hash.slice(0, 16)}…</p>
            </div>
          </div>
        )}
        {photo && sorted && mismatch && (
          <button type="button" onClick={() => void runCheck(photo.file, declared)} className="mt-2 text-[13px] font-medium text-leaf hover:underline">Check the photo again</button>
        )}
        {needsConfirm && (
          <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-[#f1d9a6] bg-[#fdf6e6] p-3.5 text-[14px] text-[#5c3d00]">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#0b3f2a]" />
            <span>I looked inside the bag. It holds what I weighed and typed above.</span>
          </label>
        )}
      </Step>

      <p className="flex items-center gap-2 px-1 text-[12.5px] text-body">
        <MapPin size={14} className={place.state === "ok" ? "text-leaf" : "text-muted"} />
        {place.state === "ok" ? "Your location will be saved with this pickup." : place.state === "asking" ? "Finding your location…" : "Location is off. The pickup is saved without it."}
      </p>

      {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-800"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}</p>}

      <button type="submit" disabled={!ready || busy} className={primary}>
        {busy ? <LoaderCircle size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} Save pickup and pay household
      </button>
      {!ready && <p className="px-1 text-center text-[12.5px] text-muted">Add the phone number, at least one weight and a photo{needsConfirm && !confirmed ? ", then confirm the bag" : ""}.</p>}
    </form>
  );
}

function SortingResult({ check, declared, mismatch, prices }: { check: SortingCheck | "checking" | null; declared: string; mismatch: boolean; prices: Price[] }) {
  if (check === "checking" || check === null) {
    return <p className="flex items-center gap-2 text-body"><LoaderCircle size={15} className="animate-spin" /> Checking the sorting…</p>;
  }
  if (!check.available) {
    return (
      <>
        <p className="flex items-center gap-1.5 font-semibold"><ScanSearch size={15} /> Sorting check not available</p>
        <p className="mt-0.5 text-body">The photo model didn&apos;t answer, so no result is shown. Check the bag yourself and confirm below.</p>
      </>
    );
  }
  const pct = Math.round(check.confidence * 100);
  const seen = materialLabel(check.top_class, prices).toLowerCase();
  if (mismatch) {
    return (
      <>
        <p className="flex items-center gap-1.5 font-semibold text-[#8a5a00]"><TriangleAlert size={15} /> Looks like {seen} ({pct}% sure)</p>
        <p className="mt-0.5 text-body">That isn&apos;t one of the materials you weighed{declared ? ` (mostly ${materialLabel(declared, prices).toLowerCase()})` : ""}. Check the bag and confirm below.</p>
      </>
    );
  }
  if (check.needs_confirmation) {
    return (
      <>
        <p className="flex items-center gap-1.5 font-semibold text-[#8a5a00]"><ScanSearch size={15} /> Not sure: maybe {seen} ({pct}% sure)</p>
        <p className="mt-0.5 text-body">The AI check is unsure. Confirm what is in the bag below.</p>
      </>
    );
  }
  return (
    <>
      <p className="flex items-center gap-1.5 font-semibold text-leaf"><CheckCircle2 size={15} /> Looks like {seen} ({pct}% sure)</p>
      <p className="mt-0.5 text-body">AI sorting check matches what you weighed.</p>
    </>
  );
}

function Result({ result, live, kg, items, prices, phone, onAgain }: { result: PickupResult; live: boolean; kg: number; items: { material: string; kg: number }[]; prices: Price[]; phone: string; onAgain: () => void }) {
  const { fraud, payout, household_grade: grade, collector_score: score } = result;
  const rise = score ? score.after - score.before : 0;
  const row = "flex items-baseline justify-between gap-4 py-2 text-[14.5px]";
  const label = "text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted";
  return (
    <div className="space-y-4">
      {!live && <p className="text-[12.5px] text-[#8a5a00]">Sample result. The recycling service can&apos;t be reached, so nothing was saved or paid.</p>}

      <article className="overflow-hidden rounded-2xl bg-white">
        <header className={`px-5 py-4 text-white sm:px-6 ${fraud.passed ? "bg-forest" : "bg-[#7a4a00]"}`}>
          <p className="flex items-center gap-2 text-[18px] font-semibold">
            {fraud.passed ? <ShieldCheck size={22} className="text-lime" /> : <ShieldAlert size={22} />}
            {fraud.passed ? "Pickup verified" : "Held for review"}
          </p>
          <p className="mt-0.5 text-[13px] text-white/75">{result.pickup?.id ? `Pickup ${result.pickup.id} · ` : ""}household {phone}</p>
        </header>

        <div className="px-5 py-5 sm:px-6">
          <p className={label}>Weighed</p>
          <dl className="mt-1 divide-y divide-dashed divide-line">
            {items.map((i) => (
              <div key={i.material} className={row}><dt>{materialLabel(i.material, prices)}</dt><dd className="tabular-nums">{formatKg(i.kg)}</dd></div>
            ))}
            <div className={`${row} font-semibold`}><dt>Total on the scale</dt><dd className="tabular-nums">{formatKg(kg)}</dd></div>
          </dl>

          <p className={`${label} mt-5`}>Checks</p>
          {fraud.passed ? (
            <p className="mt-1.5 flex items-center gap-2 text-[14.5px]"><CheckCircle2 size={16} className="text-leaf" /> Weight, photo and history checks passed</p>
          ) : (
            <ul className="mt-1.5 space-y-1.5">
              {fraud.flags.map((f) => <li key={f} className="flex items-center gap-2 text-[14.5px] text-[#7a4a00]"><TriangleAlert size={15} /> {flagLabel(f)}</li>)}
              <li className="text-[13px] text-body">Nothing is paid until our team reviews it.</li>
            </ul>
          )}

          <div className="mt-5 border-t-2 border-ink pt-4">
            <p className={label}>Paid to the household</p>
            {payout ? (
              <>
                <p className="mt-1 text-[40px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{formatKobo(payout.kobo)}</p>
                <p className="mt-2 text-[13px] text-body">
                  {payout.status.toLowerCase() === "paid" ? "Sent to their Access wallet" : `Status: ${flagLabel(payout.status)}`}
                  {payout.reference && <> · <span className="font-mono text-[12px]">{payout.reference}</span></>}
                </p>
              </>
            ) : <p className="mt-1 text-[15px]">No payout yet. It is released once the checks pass.</p>}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
            <div>
              <p className={label}>Household grade</p>
              {grade && grade.after ? (
                <div className="mt-2"><GradeChange before={grade.before} after={grade.after} size={48} /><p className="mt-1.5 text-[13px] text-body">{grade.before && grade.before !== grade.after ? `Up from ${grade.before} to ${grade.after}` : `Stays at ${grade.after}`}</p></div>
              ) : <p className="mt-2 text-sm text-body">No change</p>}
            </div>
            <div>
              <p className={label}>Your score</p>
              {score ? (
                <>
                  <p className="mt-2 flex items-baseline gap-2 text-[26px] font-semibold leading-none tabular-nums">
                    <span className="text-[17px] font-medium text-muted">{score.before.toFixed(1)}</span>
                    <ArrowRight size={16} className="self-center text-muted" aria-hidden />
                    {score.after.toFixed(1)}
                  </p>
                  <p className="mt-1.5 text-[13px] text-body">{rise > 0 ? `Up ${rise.toFixed(1)}` : rise < 0 ? `Down ${Math.abs(rise).toFixed(1)}` : "No change"} on your Green Credit Score</p>
                </>
              ) : <p className="mt-2 text-sm text-body">No change</p>}
            </div>
          </div>
        </div>
        <p className="border-t border-dashed border-line px-5 py-3 text-[12px] text-muted sm:px-6">Synthetic pilot data. Prices are illustrative.</p>
      </article>

      <button type="button" onClick={onAgain} className={primary}>Record another pickup</button>
    </div>
  );
}
