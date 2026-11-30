import { ApiError, api, getSession } from "./api";
import { API_BASE } from "./links";

/**
 * The recycling side of KlimateX Waste: types and calls for /api/waste.
 * Money is always kobo integers. If the recycling service can't be reached, every call
 * answers with sample data and `live: false`, and the screens say so.
 */

export type Price = { material: string; label: string; kobo_per_kg: number };
export type Item = { material: string; kg: number; missorted?: boolean };

export type HouseholdPickup = {
  id: number | string;
  at: string;
  collector_name: string;
  items: Item[];
  payout_kobo: number;
  payout_status: string;
  fraud_flags: string[];
};

export type HouseholdWaste = {
  name: string;
  potential_grade: string;
  grade: string;
  grade_score: number;
  grade_before: string;
  co2e_avoided_kg: number;
  verified_kg: number;
  earned_kobo: number;
  by_material: { material: string; kg: number; kobo: number }[];
  weekly: { week: string; kg: number; grade: string }[];
  pickups: HouseholdPickup[];
};

export type PickupRequest = {
  id: number | string;
  status: string;
  materials: string[];
  preferred_date: string | null;
  note: string;
  household_id: number | null;
  household_name: string;
  household_phone: string;
  area: string;
  created_at: string | null;
};

export type PickupInput = {
  household_phone: string;
  request_id?: number | string;
  items: { material: string; kg: number }[];
  photo_hash: string;
  photo_class?: string;
  photo_confidence?: number;
  confirmed_by_collector?: boolean;
  lat: number | null;
  lng: number | null;
  idempotency_key: string;
};

export type PickupResult = {
  pickup: { id: number | string; at?: string } | null;
  fraud: { passed: boolean; flags: string[] };
  payout: { kobo: number; status: string; reference: string } | null;
  household_grade: { before: string; after: string } | null;
  collector_score: { before: number; after: number } | null;
};

export type LoanOffer = { amount_kobo: number; term_weeks: number; purpose: string; illustrative: boolean };
export type Loan = { id: number | string; status: string; principal_kobo: number; repaid_kobo: number };

export type CollectorWaste = {
  name: string;
  score: number;
  band: string;
  parts: { name: string; value: number; max: number }[];
  verified_kg: number;
  weeks_active: number;
  pickups: { id: number | string; at: string; who: string; kg: number; kobo: number; status: string }[];
  sales: { id: number | string; at: string; what: string; kg: number; kobo: number }[];
  loan_offer: LoanOffer | null;
  loan: Loan | null;
};

export type Loaded<T> = { data: T; live: boolean };

/* ───────────────────────── helpers ───────────────────────── */

export const formatKobo = (kobo: number) => `₦${(Math.round(kobo) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
export const formatKg = (kg: number) => `${kg.toLocaleString("en-NG", { maximumFractionDigits: 1 })} kg`;
export const wasteDate = (iso: string | null) =>
  iso ? new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso.replace(" ", "T")).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "No date";

const FALLBACK_LABELS: Record<string, string> = {
  plastic: "Plastic",
  paper: "Paper and cartons",
  metal: "Cans and metal",
  glass: "Glass",
  organic_food: "Food scraps",
  organic_garden: "Garden waste",
  ewaste: "Old electronics",
  residual: "Mixed rubbish",
};

export function materialLabel(material: string, prices: Price[] = []): string {
  return prices.find((p) => p.material === material)?.label ?? FALLBACK_LABELS[material] ?? material.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export const flagLabel = (flag: string) => flag.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** A–G colours, green to red, shared by every grade badge. */
export const GRADE_COLOURS: Record<string, string> = {
  A: "#1a7f3c",
  B: "#4ca22b",
  C: "#9cc222",
  D: "#e6c700",
  E: "#f0a21c",
  F: "#e8641f",
  G: "#d3302a",
};

/** Grade score bands (0-100), the same cut-offs as the grade engine. */
export const GRADE_BANDS = [
  { grade: "A", range: "92–100", min: 92 },
  { grade: "B", range: "81–91", min: 81 },
  { grade: "C", range: "69–80", min: 69 },
  { grade: "D", range: "55–68", min: 55 },
  { grade: "E", range: "39–54", min: 39 },
  { grade: "F", range: "21–38", min: 21 },
  { grade: "G", range: "0–20", min: 0 },
];

/** SHA-256 of a file, as lowercase hex. The server uses it to spot a photo used twice. */
export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newIdempotencyKey(): string {
  return typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/* ───────────────────────── tolerant readers ───────────────────────── */

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v !== "" && Number.isFinite(Number(v)) ? Number(v) : fallback);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : fallback);
const id = (v: unknown): number | string => (typeof v === "number" || typeof v === "string" ? v : "");

const readItems = (v: unknown): Item[] => list(v).map((i) => ({ material: str(obj(i).material), kg: num(obj(i).kg), missorted: Boolean(obj(i).missorted) }));
const readFlags = (v: unknown): string[] => list(v).map((f) => (typeof f === "string" ? f : str(obj(f).check ?? obj(f).code ?? obj(f).flag ?? obj(f).name, "flag")));

function readPrices(v: unknown): Price[] {
  return list(v).map((p) => {
    const r = obj(p);
    const material = str(r.material);
    return { material, label: str(r.label) || materialLabel(material), kobo_per_kg: num(r.kobo_per_kg) };
  });
}

function readHousehold(v: unknown): HouseholdWaste {
  const r = obj(v);
  return {
    name: str(r.name),
    potential_grade: str(r.potential_grade, "A"),
    grade: str(r.grade, "G"),
    grade_score: num(r.grade_score),
    grade_before: str(r.grade_before, str(r.grade, "G")),
    co2e_avoided_kg: num(r.co2e_avoided_kg),
    verified_kg: num(r.verified_kg),
    earned_kobo: num(r.earned_kobo),
    by_material: list(r.by_material).map((m) => ({ material: str(obj(m).material), kg: num(obj(m).kg), kobo: num(obj(m).kobo) })),
    weekly: list(r.weekly).map((w) => ({ week: str(obj(w).week), kg: num(obj(w).kg), grade: str(obj(w).grade) })),
    pickups: list(r.pickups).map((p) => {
      const x = obj(p);
      return {
        id: id(x.id),
        at: str(x.at),
        collector_name: str(x.collector_name, "Collector"),
        items: readItems(x.items),
        payout_kobo: num(x.payout_kobo),
        payout_status: str(x.payout_status, "pending"),
        fraud_flags: readFlags(x.fraud_flags),
      };
    }),
  };
}

function readRequests(v: unknown): PickupRequest[] {
  const rows = Array.isArray(v) ? v : list(obj(v).requests);
  return rows.map((q) => {
    const r = obj(q);
    const household = obj(r.household);
    return {
      id: id(r.id),
      status: str(r.status, "open"),
      materials: list(r.materials).map((m) => str(m)),
      preferred_date: str(r.preferred_date) || null,
      note: str(r.note),
      household_id: r.household_id == null ? null : num(r.household_id),
      household_name: str(r.household_name) || str(household.name),
      household_phone: str(r.household_phone) || str(household.phone),
      area: str(r.area) || str(household.area),
      created_at: str(r.created_at) || null,
    };
  });
}

function readResult(v: unknown): PickupResult {
  const r = obj(v);
  const fraud = obj(r.fraud);
  const grade = r.household_grade ? obj(r.household_grade) : null;
  const score = r.collector_score ? obj(r.collector_score) : null;
  const payout = r.payout ? obj(r.payout) : null;
  const pickup = r.pickup ? obj(r.pickup) : null;
  return {
    pickup: pickup ? { id: id(pickup.id), at: str(pickup.at) || undefined } : null,
    fraud: { passed: Boolean(fraud.passed), flags: readFlags(fraud.flags) },
    payout: payout ? { kobo: num(payout.kobo), status: str(payout.status, "pending"), reference: str(payout.reference) } : null,
    household_grade: grade ? { before: str(grade.before), after: str(grade.after) } : null,
    collector_score: score ? { before: num(score.before), after: num(score.after) } : null,
  };
}

function readCollector(v: unknown): CollectorWaste {
  const r = obj(v);
  const offer = r.loan_offer ? obj(r.loan_offer) : null;
  const loan = r.loan ? obj(r.loan) : null;
  return {
    name: str(r.name, "Collector"),
    score: num(r.score),
    band: str(r.band),
    parts: Object.entries(obj(r.parts)).map(([name, value]) => {
      const p = obj(value);
      return typeof value === "object" && value !== null
        ? { name: str(p.label) || name, value: num(p.value ?? p.score ?? p.points), max: p.max == null ? 100 : num(p.max) }
        : { name, value: num(value), max: 100 };
    }),
    verified_kg: num(r.verified_kg),
    weeks_active: num(r.weeks_active),
    pickups: list(r.pickups).map((p) => {
      const x = obj(p);
      const items = readItems(x.items);
      return {
        id: id(x.id),
        at: str(x.at),
        who: str(x.household_name) || str(x.household) || "Household",
        kg: x.total_kg != null ? num(x.total_kg) : x.kg != null ? num(x.kg) : items.reduce((s, i) => s + i.kg, 0),
        kobo: num(x.payout_kobo ?? x.kobo),
        status: str(x.payout_status ?? x.status),
      };
    }),
    sales: list(r.sales).map((s) => {
      const x = obj(s);
      return {
        id: id(x.id),
        at: str(x.at ?? x.sold_at),
        what: [str(x.material) && materialLabel(str(x.material)), str(x.aggregator_name ?? x.buyer_name ?? x.buyer)].filter(Boolean).join(" · ") || "Sale",
        kg: num(x.kg),
        kobo: num(x.price_kobo ?? x.kobo ?? x.amount_kobo),
      };
    }),
    loan_offer: offer ? { amount_kobo: num(offer.amount_kobo), term_weeks: num(offer.term_weeks), purpose: str(offer.purpose), illustrative: offer.illustrative !== false } : null,
    loan: loan ? { id: id(loan.id), status: str(loan.status), principal_kobo: num(loan.principal_kobo), repaid_kobo: num(loan.repaid_kobo) } : null,
  };
}

/* ───────────────────────── live or sample ───────────────────────── */

let probe: Promise<{ live: boolean; prices: Price[] }> | null = null;

/** One public call decides whether the recycling service is there. Everything else follows it. */
function service(): Promise<{ live: boolean; prices: Price[] }> {
  if (!probe) {
    probe = api<unknown>("/api/waste/prices")
      .then((raw) => ({ live: true, prices: readPrices(raw) }))
      .catch(() => {
        probe = null; // try again on the next call, the service may just be starting
        return { live: false, prices: MOCK_PRICES };
      });
  }
  return probe;
}

async function read<T>(path: string, parse: (raw: unknown) => T, sample: () => T): Promise<Loaded<T>> {
  const { live } = await service();
  if (!live) return { data: sample(), live: false };
  return { data: parse(await api<unknown>(path)), live: true };
}

export const loadPrices = (): Promise<Loaded<Price[]>> => service().then((s) => ({ data: s.prices, live: s.live }));
export const loadHouseholdWaste = () => read("/api/waste/mine", readHousehold, () => MOCK_HOUSEHOLD);
export const loadPickupRequests = () => read("/api/waste/pickup-requests", readRequests, () => mockRequests);
export const loadCollectorWaste = () => read("/api/waste/collector/mine", readCollector, () => mockCollector);

export async function requestPickup(input: { materials: string[]; preferred_date: string; note: string }): Promise<Loaded<null>> {
  const { live } = await service();
  if (!live) {
    mockRequests = [{ id: `sample-${mockRequests.length + 1}`, status: "open", ...input, household_id: 12, household_name: "Adaeze", household_phone: "07000010012", area: "Surulere", created_at: new Date().toISOString() }, ...mockRequests];
    return { data: null, live: false };
  }
  await api("/api/waste/pickup-requests", { method: "POST", body: input });
  return { data: null, live: true };
}

export async function acceptRequest(requestId: number | string): Promise<Loaded<null>> {
  const { live } = await service();
  if (!live) {
    mockRequests = mockRequests.map((r) => (r.id === requestId ? { ...r, status: "accepted" } : r));
    return { data: null, live: false };
  }
  await api(`/api/waste/pickup-requests/${requestId}/accept`, { method: "POST", body: {} });
  return { data: null, live: true };
}

export async function submitPickup(input: PickupInput): Promise<Loaded<PickupResult>> {
  const { live, prices } = await service();
  if (!live) {
    const kobo = Math.round(input.items.reduce((s, i) => s + i.kg * (prices.find((p) => p.material === i.material)?.kobo_per_kg ?? 0), 0));
    mockCollector = { ...mockCollector, score: Math.min(100, mockCollector.score + 2) };
    return {
      live: false,
      data: {
        pickup: { id: "sample" },
        fraud: { passed: true, flags: [] },
        payout: { kobo, status: "paid", reference: `SAMPLE-${input.idempotency_key.slice(0, 8).toUpperCase()}` },
        household_grade: { before: "G", after: "E" },
        collector_score: { before: mockCollector.score - 2, after: mockCollector.score },
      },
    };
  }
  return { data: readResult(await api<unknown>("/api/waste/pickups", { method: "POST", body: input })), live: true };
}

export async function acceptLoan(): Promise<Loaded<null>> {
  const { live } = await service();
  if (!live) {
    const offer = mockCollector.loan_offer;
    if (offer) mockCollector = { ...mockCollector, loan_offer: null, loan: { id: "sample", status: "active", principal_kobo: offer.amount_kobo, repaid_kobo: 0 } };
    return { data: null, live: false };
  }
  await api("/api/waste/collector/loan/accept", { method: "POST", body: {} });
  return { data: null, live: true };
}

/* ───────────────────────── photo sorting check ───────────────────────── */

export type SortingCheck =
  | { available: true; top_class: string; confidence: number; needs_confirmation: boolean; mismatch: boolean }
  | { available: false };

/** Below this the collector must confirm what is in the bag. */
export const SORTING_THRESHOLD = 0.6;

const CLASSIFY_URLS = [
  process.env.NEXT_PUBLIC_CLASSIFY_URL,
  `${API_BASE}/api/waste/classify`,
  process.env.NODE_ENV === "development" ? "http://localhost:8000/classify" : undefined,
].filter((u): u is string => Boolean(u));

/**
 * Asks the sorting model what the photo shows. The model only assists: the scale sets the weight,
 * and a low-confidence or mismatched answer needs the collector to confirm. If no model answers,
 * the check is reported as unavailable; nothing is made up.
 */
export async function checkSorting(photo: File, declared: string): Promise<SortingCheck> {
  const token = getSession()?.access_token;
  for (const url of CLASSIFY_URLS) {
    try {
      const body = new FormData();
      body.append("photo", photo);
      const own = url.startsWith(API_BASE) && API_BASE !== "" ? true : url.startsWith("/");
      const response = await fetch(`${url}?declared_class=${encodeURIComponent(declared)}`, {
        method: "POST",
        body,
        headers: own && token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) continue;
      const json = obj(await response.json());
      const r = json.data ? obj(json.data) : json;
      const top = str(r.top_class ?? r.photo_class ?? r.class);
      if (!top) continue;
      const confidence = num(r.confidence ?? r.photo_confidence);
      return {
        available: true,
        top_class: top,
        confidence,
        needs_confirmation: r.needs_confirmation == null ? confidence < SORTING_THRESHOLD : Boolean(r.needs_confirmation),
        mismatch: top !== declared,
      };
    } catch {
      // Try the next place the model might be running.
    }
  }
  return { available: false };
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;
export const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/* ───────────────────────── sample data (shown only when the service is unreachable) ───────────────────────── */

const MOCK_PRICES: Price[] = [
  { material: "plastic", label: "Plastic", kobo_per_kg: 15000 },
  { material: "paper", label: "Paper and cartons", kobo_per_kg: 6000 },
  { material: "metal", label: "Cans and metal", kobo_per_kg: 25000 },
  { material: "glass", label: "Glass", kobo_per_kg: 3000 },
  { material: "organic_food", label: "Food scraps", kobo_per_kg: 2000 },
  { material: "organic_garden", label: "Garden waste", kobo_per_kg: 1000 },
  { material: "ewaste", label: "Old electronics", kobo_per_kg: 0 },
];

const MOCK_HOUSEHOLD: HouseholdWaste = {
  name: "Adaeze",
  potential_grade: "A",
  grade: "E",
  grade_score: 32.3,
  grade_before: "G",
  co2e_avoided_kg: 19.8,
  verified_kg: 41.5,
  earned_kobo: 312000,
  by_material: [
    { material: "plastic", kg: 14.2, kobo: 213000 },
    { material: "paper", kg: 9.5, kobo: 57000 },
    { material: "organic_food", kg: 15.0, kobo: 30000 },
    { material: "glass", kg: 2.8, kobo: 12000 },
  ],
  weekly: [
    { week: "2026-10-19", kg: 4.1, grade: "G" },
    { week: "2026-10-26", kg: 5.6, grade: "G" },
    { week: "2026-11-02", kg: 6.9, grade: "F" },
    { week: "2026-11-09", kg: 7.4, grade: "F" },
    { week: "2026-11-16", kg: 8.3, grade: "E" },
    { week: "2026-11-23", kg: 9.2, grade: "E" },
  ],
  pickups: [
    { id: 3, at: "2026-11-24", collector_name: "Tunde", items: [{ material: "plastic", kg: 3.4 }, { material: "organic_food", kg: 5.8 }], payout_kobo: 62600, payout_status: "paid", fraud_flags: [] },
    { id: 2, at: "2026-11-17", collector_name: "Tunde", items: [{ material: "plastic", kg: 2.9 }, { material: "paper", kg: 5.4, missorted: true }], payout_kobo: 75900, payout_status: "paid", fraud_flags: [] },
    { id: 1, at: "2026-11-10", collector_name: "Tunde", items: [{ material: "paper", kg: 4.1 }, { material: "glass", kg: 2.8 }], payout_kobo: 33000, payout_status: "held", fraud_flags: ["weight_outlier"] },
  ],
};

let mockRequests: PickupRequest[] = [
  { id: "sample-a", status: "open", materials: ["plastic", "paper"], preferred_date: "2026-12-01", note: "Blue gate, ring the bell.", household_id: 12, household_name: "Adaeze", household_phone: "07000010012", area: "Surulere", created_at: "2026-11-29T09:00:00Z" },
  { id: "sample-b", status: "open", materials: ["organic_food"], preferred_date: "2026-12-02", note: "", household_id: 14, household_name: "Ngozi", household_phone: "07000010014", area: "Yaba", created_at: "2026-11-29T15:30:00Z" },
];

let mockCollector: CollectorWaste = {
  name: "Tunde",
  score: 61,
  band: "Good",
  parts: [
    { name: "volume", value: 46, max: 100 },
    { name: "consistency", value: 78, max: 100 },
    { name: "payment_reliability", value: 96, max: 100 },
    { name: "sorting_quality", value: 88, max: 100 },
    { name: "climate_impact", value: 31, max: 100 },
    { name: "repayment", value: 50, max: 100 },
  ],
  verified_kg: 842,
  weeks_active: 11,
  pickups: [
    { id: 3, at: "2026-11-24", who: "Adaeze", kg: 9.2, kobo: 62600, status: "paid" },
    { id: 2, at: "2026-11-17", who: "Adaeze", kg: 8.3, kobo: 75900, status: "paid" },
  ],
  sales: [{ id: 1, at: "2026-11-20", what: "Plastic · Ikorodu aggregator", kg: 120, kobo: 2160000 }],
  loan_offer: { amount_kobo: 45000000, term_weeks: 26, purpose: "Cargo tricycle", illustrative: true },
  loan: null,
};
