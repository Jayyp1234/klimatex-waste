import { ApiError, api } from "./api";
import { API_BASE } from "./links";

/**
 * The recycling stream as producers, lenders, operations and the public see it (endpoints under /api/waste).
 * Money is in kobo. Every read returns `live: false` when the API can't be reached and sample data is shown instead,
 * so screens can say so. Pilot data is synthetic either way.
 */

export type Loaded<T> = { data: T; live: boolean };

export type Impact = {
  verified_kg: number;
  co2e_avoided_kg: number;
  paid_kobo: number;
  households: number;
  collectors: number;
  lots_sold: number;
  grade_distribution: Record<string, number>;
  synthetic: boolean;
};

export type Lot = {
  id: number;
  serial: string;
  material: string;
  label: string | null;
  kg: number;
  price_kobo: number;
  status: string;
  month: string;
  pickups_count: number;
  co2e_avoided_kg: number;
  buyer: string | null;
  bought_at: string | null;
};

export type LotItem = { id: string; date: string | null; kg: number; collector: string | null; area: string | null; hash: string | null };
export type LotCollector = { name: string; kg: number; pickups: number };
export type LotDetail = Lot & { items: LotItem[]; collectors: LotCollector[] };
export type LotProof = { lot: Lot; items: LotItem[]; collectors: LotCollector[]; proof: [string, string][]; valid: boolean | null };

export type Quadrant = "green_visible" | "green_invisible" | "not_green_visible" | "not_green_invisible";
export type Person = {
  id: string;
  loan_id: number | null;
  area: string | null;
  name: string;
  role: string;
  green_score: number;
  access_probability: number;
  quadrant: Quadrant;
  loan_status: string;
  loan_kobo: number | null;
  loan_weeks: number | null;
};
export type Portfolio = {
  quadrants: Record<Quadrant, number>;
  people: Person[];
  model: { source: string; auc: number | null; cutoff: number | null; green_cutoff: number | null; note: string | null; auc_grouped_cv: number | null; auc_nigeria: number | null };
};

/* ---------- helpers ---------- */

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const first = (o: Raw, ...keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null);

/** The API is missing (not deployed, or this laptop is offline), as opposed to refusing the request. */
const unreachable = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status === 404 || e.status >= 500);

async function open<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`);
  } catch {
    throw new ApiError(0, "KlimateX Waste can't be reached right now. Try again shortly.");
  }
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, json?.error?.message ?? "Something went wrong. Try again.");
  return json?.data as T;
}

async function withFallback<T>(load: () => Promise<T>, sample: () => T): Promise<Loaded<T>> {
  try {
    return { data: await load(), live: true };
  } catch (e) {
    if (unreachable(e)) return { data: sample(), live: false };
    throw e;
  }
}

export const naira = (kobo: number) => `₦${Math.round(kobo / 100).toLocaleString("en-NG")}`;
export const kilos = (kg: number) => `${kg.toLocaleString("en-NG", { maximumFractionDigits: kg < 100 ? 1 : 0 })} kg`;
export const co2e = (kg: number) => (kg >= 1000 ? `${(kg / 1000).toFixed(2)} tCO₂e` : `${Math.round(kg).toLocaleString("en-NG")} kg CO₂e`);
export const isSold = (lot: Pick<Lot, "status">) => ["sold", "bought", "locked", "purchased"].includes(lot.status.toLowerCase());
export const monthLabel = (month: string) => {
  const d = new Date(`${month.slice(0, 7)}-01T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? month : d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
};
export const lotName = (lot: Pick<Lot, "material" | "label">) => lot.label ?? materialLabel(lot.material);
export const materialLabel = (m: string) => {
  const known: Record<string, string> = { pet: "PET plastic", hdpe: "HDPE plastic", ldpe: "LDPE film", pp: "PP plastic" };
  return known[m.toLowerCase()] ?? m.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
};
export const verifyPath = (serial: string) => `/lots/?serial=${encodeURIComponent(serial)}`;

/* ---------- normalisers: accept small differences in what the API names things ---------- */

function toLot(raw: unknown): Lot {
  const o = obj(raw);
  const buyer = first(o, "buyer", "buyer_name", "bought_by");
  return {
    id: num(o.id),
    serial: String(o.serial ?? ""),
    material: String(first(o, "material", "class") ?? ""),
    label: str(o.label),
    kg: num(first(o, "kg", "weight_kg", "total_kg")),
    price_kobo: num(o.price_kobo),
    status: String(o.status ?? "open"),
    month: String(o.month ?? ""),
    pickups_count: num(first(o, "pickups_count", "items_count")),
    co2e_avoided_kg: num(o.co2e_avoided_kg),
    buyer: typeof buyer === "object" ? str(obj(buyer).name) : str(buyer),
    bought_at: str(first(o, "bought_at", "sold_at", "locked_at")),
  };
}

function toItem(raw: unknown, index: number): LotItem {
  const o = obj(raw);
  const collector = first(o, "collector", "collector_name");
  return {
    id: String(first(o, "pickup_id", "pickup_item_id", "id", "ref") ?? index + 1),
    date: str(first(o, "at", "date", "collected_at", "picked_at", "created_at")),
    kg: num(first(o, "kg", "weight_kg")),
    collector: typeof collector === "object" ? str(obj(collector).name) : str(collector),
    area: str(first(o, "area", "location", "lga", "household_area", "household_ref")),
    hash: str(first(o, "photo_hash", "hash", "ledger_hash", "entry_hash")),
  };
}

function toCollectors(raw: unknown, items: LotItem[]): LotCollector[] {
  const given = arr(raw).map((c) => ({ name: String(first(c, "name", "collector") ?? "Collector"), kg: num(first(c, "kg", "weight_kg")), pickups: num(first(c, "pickups", "pickups_count", "items")) }));
  if (given.length) return given;
  const by = new Map<string, LotCollector>();
  for (const i of items) {
    if (!i.collector) continue;
    const c = by.get(i.collector) ?? { name: i.collector, kg: 0, pickups: 0 };
    c.kg += i.kg;
    c.pickups += 1;
    by.set(i.collector, c);
  }
  return [...by.values()];
}

function toDetail(raw: unknown): LotDetail {
  const o = obj(raw);
  const lot = toLot(o.lot ?? o);
  const items = arr(first(o, "items", "pickups") ?? obj(o.lot).items).map(toItem);
  return { ...lot, pickups_count: lot.pickups_count || items.length, items, collectors: toCollectors(o.collectors ?? obj(o.lot).collectors, items) };
}

function toProof(raw: unknown): LotProof {
  const o = obj(raw);
  const detail = toDetail(o);
  const p = obj(first(o, "ledger_proof", "proof", "ledger"));
  const nice = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const proof: [string, string][] = [];
  for (const [k, v] of Object.entries(p)) {
    if (v === null || typeof v === "boolean") continue;
    if (typeof v !== "object") proof.push([nice(k), String(v)]);
    else for (const [k2, v2] of Object.entries(obj(v))) if (v2 !== null && typeof v2 !== "object") proof.push([`${nice(k)}: ${k2.replace(/_/g, " ")}`, String(v2)]);
  }
  const flag = first(p, "chain_ok", "valid", "chain_valid", "verified", "intact");
  return { lot: detail, items: detail.items, collectors: detail.collectors, proof, valid: typeof flag === "boolean" ? flag : null };
}

function toPortfolio(raw: unknown): Portfolio {
  const o = obj(raw);
  const people = arr(o.people).map((p) => ({
    id: String(p.id),
    loan_id: p.loan_id === null || p.loan_id === undefined ? null : num(p.loan_id),
    area: str(p.area),
    name: String(p.name ?? ""),
    role: String(p.role ?? "collector"),
    green_score: num(p.green_score),
    access_probability: num(p.access_probability),
    quadrant: String(p.quadrant ?? "not_green_invisible") as Quadrant,
    loan_status: String(p.loan_status ?? "none"),
    loan_kobo: num(first(p, "loan_principal_kobo", "principal_kobo", "loan_kobo")) || null,
    loan_weeks: num(first(p, "loan_term_weeks", "term_weeks")) || null,
  }));
  const q = obj(o.quadrants);
  const count = (key: Quadrant) => (Array.isArray(q[key]) ? (q[key] as unknown[]).length : q[key] !== undefined ? num(q[key]) : people.filter((p) => p.quadrant === key).length);
  const m = obj(o.model);
  return {
    quadrants: { green_visible: count("green_visible"), green_invisible: count("green_invisible"), not_green_visible: count("not_green_visible"), not_green_invisible: count("not_green_invisible") },
    people,
    model: { source: String(m.source ?? "fallback"), auc: m.auc === null || m.auc === undefined ? null : num(m.auc), cutoff: num(first(m, "access_cutoff", "cutoff")) || null, green_cutoff: num(m.green_cutoff) || null, note: str(m.note), auc_grouped_cv: num(m.auc_grouped_cv) || null, auc_nigeria: num(m.auc_nigeria_held_out) || null },
  };
}

/* ---------- sample data, shown only when the API can't be reached ---------- */

const sample = {
  impact: (): Impact => ({
    verified_kg: 4820, co2e_avoided_kg: 6410, paid_kobo: 38560000, households: 120, collectors: 14, lots_sold: sampleLots.filter(isSold).length,
    grade_distribution: { A: 9, B: 17, C: 26, D: 24, E: 21, F: 14, G: 9 }, synthetic: true,
  }),
  people: [
    { id: "1", loan_id: 1, area: "Lagos", name: "Tunde Bakare", role: "collector", green_score: 82, access_probability: 0.07, quadrant: "green_invisible", loan_status: "none" },
    { id: "2", loan_id: 2, area: "Lagos", name: "Ngozi Eze", role: "collector", green_score: 76, access_probability: 0.05, quadrant: "green_invisible", loan_status: "none" },
    { id: "3", loan_id: null, area: "Lagos", name: "Adaeze Okafor", role: "household", green_score: 71, access_probability: 0.21, quadrant: "green_visible", loan_status: "none" },
    { id: "4", loan_id: null, area: "Lagos", name: "Ikorodu Aggregators", role: "aggregator", green_score: 88, access_probability: 0.31, quadrant: "green_visible", loan_status: "none" },
    { id: "5", loan_id: 5, area: "Lagos", name: "Sani Musa", role: "collector", green_score: 64, access_probability: 0.09, quadrant: "green_invisible", loan_status: "none" },
    { id: "6", loan_id: null, area: "Lagos", name: "Bola Adewale", role: "household", green_score: 38, access_probability: 0.24, quadrant: "not_green_visible", loan_status: "none" },
    { id: "7", loan_id: null, area: "Lagos", name: "Kemi Lawal", role: "household", green_score: 29, access_probability: 0.06, quadrant: "not_green_invisible", loan_status: "none" },
    { id: "8", loan_id: 8, area: "Lagos", name: "Emeka Obi", role: "collector", green_score: 44, access_probability: 0.08, quadrant: "not_green_invisible", loan_status: "none" },
  ] as Person[],
};

const sampleLots: Lot[] = [
  { id: 1, serial: "KXW-LOT-2026-11-PET-0001", material: "PET", kg: 412.5, price_kobo: 14437500, label: null, status: "open", month: "2026-11", pickups_count: 6, co2e_avoided_kg: 618, buyer: null, bought_at: null },
  { id: 2, serial: "KXW-LOT-2026-11-HDPE-0001", material: "HDPE", kg: 268, price_kobo: 8040000, label: null, status: "open", month: "2026-11", pickups_count: 5, co2e_avoided_kg: 375, buyer: null, bought_at: null },
  { id: 3, serial: "KXW-LOT-2026-10-PET-0001", material: "PET", kg: 386, price_kobo: 13510000, label: null, status: "open", month: "2026-10", pickups_count: 6, co2e_avoided_kg: 579, buyer: null, bought_at: null },
  { id: 4, serial: "KXW-LOT-2026-11-PAPER-0001", material: "Paper", kg: 530, price_kobo: 4240000, label: null, status: "open", month: "2026-11", pickups_count: 7, co2e_avoided_kg: 371, buyer: null, bought_at: null },
  { id: 5, serial: "KXW-LOT-2026-11-METAL-0001", material: "Metal", kg: 142, price_kobo: 5680000, label: null, status: "open", month: "2026-11", pickups_count: 4, co2e_avoided_kg: 256, buyer: null, bought_at: null },
];

function sampleDetail(lot: Lot): LotDetail {
  const names = ["Tunde Bakare", "Ngozi Eze", "Sani Musa"];
  const areas = ["Ikorodu", "Bariga", "Mushin", "Agege"];
  const n = lot.pickups_count;
  const items: LotItem[] = Array.from({ length: n }, (_, i) => ({
    id: `PK-${lot.id}${String(i + 1).padStart(3, "0")}`,
    date: `${lot.month}-${String(3 + i * 4).padStart(2, "0")}`,
    kg: Math.round((lot.kg / n) * 10) / 10,
    collector: names[i % names.length],
    area: areas[i % areas.length],
    hash: null,
  }));
  return { ...lot, items, collectors: toCollectors(null, items) };
}

/* ---------- calls ---------- */

export const fetchImpact = () => withFallback(async () => ({ ...sample.impact(), ...(await open<Impact>("/api/waste/impact")) }), sample.impact);

export const fetchLots = () => withFallback(async () => arr(await open<unknown>("/api/waste/lots").then((d) => (Array.isArray(d) ? d : (obj(d).lots ?? obj(d).items)))).map(toLot), () => sampleLots.map((l) => ({ ...l })));

export const fetchLot = (id: number) =>
  withFallback(async () => toDetail(await open<unknown>(`/api/waste/lots/${id}`)), () => sampleDetail(sampleLots.find((l) => l.id === id) ?? sampleLots[0]));

/** Buys the lot, which locks it. Offline, the purchase is only acted out on this screen. */
export async function buyLot(lot: Lot, live: boolean, buyerName: string): Promise<void> {
  if (live) {
    await api(`/api/waste/lots/${lot.id}/buy`, { method: "POST" });
    return;
  }
  const mine = sampleLots.find((l) => l.id === lot.id);
  if (mine) Object.assign(mine, { status: "sold", buyer: buyerName, bought_at: new Date().toISOString() });
}

export async function buildLots(month: string, live: boolean): Promise<string> {
  if (!live) return "Sample data: lots can only be built when the API is running.";
  const result = obj(await api<unknown>("/api/waste/lots/build", { method: "POST", body: { month } }));
  const built = first(result, "built", "created", "lots_built", "count");
  const n = Array.isArray(built) ? built.length : Array.isArray(result.lots) ? (result.lots as unknown[]).length : built !== undefined ? num(built) : null;
  return n === null ? "Lots built." : n === 0 ? "No new lots: every verified pickup is already in a lot." : `${n} lot${n === 1 ? "" : "s"} built from verified pickups.`;
}

export const verifyLot = (serial: string) =>
  withFallback(
    async () => toProof(await open<unknown>(`/api/waste/verify/lot/${encodeURIComponent(serial)}`)),
    (): LotProof => {
      const lot = sampleLots.find((l) => l.serial === serial);
      if (!lot) throw new ApiError(404, "No lot exists with that serial. Check it and try again.");
      const d = sampleDetail(lot);
      return { lot: d, items: d.items, collectors: d.collectors, proof: [], valid: null };
    },
  );

export const fetchPortfolio = () =>
  withFallback(async () => toPortfolio(await api<unknown>("/api/waste/lender/portfolio")), () => toPortfolio({ people: sample.people.map((p) => ({ ...p })), model: { source: "fallback", auc: null } }));

export async function approveLoan(person: Person, live: boolean): Promise<void> {
  if (live) {
    await api(`/api/waste/lender/loans/${person.loan_id}/approve`, { method: "POST" });
    return;
  }
  const mine = sample.people.find((p) => p.id === person.id);
  if (mine) mine.loan_status = "approved";
}

/** Illustrative only: not a real Access Bank product or price. Matches the collector's offer screen. */
export const TRICYCLE_LOAN = { amount_kobo: 85000000, weeks: 52, purpose: "cargo tricycle" };
