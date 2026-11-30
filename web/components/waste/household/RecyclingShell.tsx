"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Bell, FileBadge, CircleHelp, Headphones, Home, LogOut, Menu, Recycle, User, Wallet } from "lucide-react";
import { api, getSession, signOut, type User as SessionUser } from "@/lib/api";
import { initialsOf } from "@/lib/marketplace";
import { formatPhone } from "@/lib/payout";
import { homeFor } from "@/lib/workspaces";
import { errorText, loadHouseholdWaste, loadPickupRequests, loadPrices, type HouseholdWaste, type PickupRequest, type Price } from "@/lib/waste";

type Icon = ComponentType<{ size?: number; className?: string }>;

type Family = {
  user: SessionUser;
  waste: HouseholdWaste;
  prices: Price[];
  requests: PickupRequest[];
  live: boolean;
  reload: () => Promise<void>;
};

const FamilyContext = createContext<Family | null>(null);

export function useFamily(): Family {
  const context = useContext(FamilyContext);
  if (!context) throw new Error("useFamily must be used inside RecyclingShell");
  return context;
}

export const BASE = "/app/household/";

const NAV: { label: string; icon: Icon; href: string }[] = [
  { label: "Home", icon: Home, href: BASE },
  { label: "Pickups", icon: Recycle, href: `${BASE}pickups/` },
  { label: "Earnings", icon: Wallet, href: `${BASE}earnings/` },
  { label: "Certificate", icon: FileBadge, href: `${BASE}certificate/` },
  { label: "Notifications", icon: Bell, href: `${BASE}notifications/` },
  { label: "Payment details", icon: Wallet, href: `${BASE}settings/payments/` },
  { label: "Profile", icon: User, href: `${BASE}settings/` },
];
const SUPPORT: typeof NAV = [
  { label: "Help", icon: CircleHelp, href: `${BASE}help/` },
  { label: "Contact support", icon: Headphones, href: `${BASE}support/` },
];

function Sidebar({ path, onNavigate }: { path: string; onNavigate: () => void }) {
  const item = (n: (typeof NAV)[number]) => {
    const active = path === n.href;
    const NavIcon = n.icon;
    return (
      <Link key={n.label} href={n.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-medium transition ${active ? "bg-forest text-white" : "text-ink hover:bg-mint"}`}>
        <NavIcon size={18} /> {n.label}
      </Link>
    );
  };
  return (
    <>
      <Link href="/" className="px-2" onClick={onNavigate}>
        <Image src="/logo.svg" alt="KlimateX Waste" width={140} height={35} priority className="h-7 w-auto" />
      </Link>
      <p className="mt-1 px-2 text-xs text-muted">Recycling</p>
      <nav aria-label="Household" className="mt-7 flex-1 space-y-0.5 overflow-y-auto">
        {NAV.map(item)}
        <p className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Support</p>
        {SUPPORT.map(item)}
      </nav>
    </>
  );
}

/** The family app: one sign-in check, one load of the family's recycling, shared by every page. */
export function RecyclingShell({ children }: { children: ReactNode }) {
  const path = (usePathname() ?? BASE).replace(/\/?$/, "/");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [data, setData] = useState<Omit<Family, "user" | "reload"> | null>(null);
  const [error, setError] = useState("");
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (!getSession()) {
      window.location.replace("/app/");
      return;
    }
    api<SessionUser>("/api/auth/me")
      .then((me) => (me.role === "household" ? setUser(me) : window.location.replace(homeFor(me.role))))
      .catch(() => window.location.replace("/app/"));
  }, []);

  const reload = useCallback(async () => {
    try {
      const [waste, prices, requests] = await Promise.all([loadHouseholdWaste(), loadPrices(), loadPickupRequests()]);
      setData({ waste: waste.data, prices: prices.data, requests: requests.data, live: waste.live && prices.live });
      setError("");
    } catch (e) {
      setError(errorText(e, "Your recycling couldn't be loaded."));
    }
  }, []);

  useEffect(() => {
    if (user) void reload();
  }, [user, reload]);

  if (!user || (!data && !error)) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Loading your recycling…</div>;
  }
  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-sm text-body">{error}</p>
        <button type="button" onClick={() => void reload()} className="rounded-lg bg-forest px-4 py-2.5 text-sm font-medium text-white">Try again</button>
      </div>
    );
  }

  const leave = async () => {
    await signOut();
    window.location.replace("/app/");
  };
  const held = data.waste.pickups.filter((p) => p.fraud_flags.length > 0).length;

  return (
    <FamilyContext.Provider value={{ user, ...data, reload }}>
      <div className="min-h-screen bg-[#f6f8f5] text-ink lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-[#fbfcfa] px-4 pb-4 pt-6 lg:flex">
          <Sidebar path={path} onNavigate={() => undefined} />
        </aside>

        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="absolute inset-0 bg-black/40" />
            <aside className="absolute inset-y-0 left-0 flex w-[280px] flex-col bg-[#fbfcfa] px-4 pb-4 pt-6 shadow-2xl">
              <Sidebar path={path} onNavigate={() => setDrawer(false)} />
            </aside>
          </div>
        )}

        <div className="min-w-0">
          <header className="sticky top-0 z-30 border-b border-line bg-[#f6f8f5]/95 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-[1100px] items-center gap-3 px-4 sm:px-6">
              <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" className="rounded-lg p-2 text-ink hover:bg-mint lg:hidden">
                <Menu size={20} />
              </button>
              <Link href={BASE} aria-label="Home" className="lg:hidden">
                <Image src="/logo.svg" alt="KlimateX Waste" width={112} height={28} className="h-6 w-auto" />
              </Link>
              <div className="ml-auto flex items-center gap-2.5">
                <Link href={`${BASE}notifications/`} aria-label={`Notifications${held ? `: ${held} being checked` : ""}`} className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white hover:bg-mint">
                  <Bell size={18} />
                  {held > 0 && <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-forest px-1 text-[10px] font-semibold text-white">{held}</span>}
                </Link>
                <Link href={`${BASE}settings/`} className="flex h-10 items-center gap-2 rounded-xl border border-line bg-white pl-1.5 pr-3 hover:bg-mint">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest text-[11px] font-semibold text-white">{initialsOf(user.name)}</span>
                  <span className="hidden text-[13.5px] font-medium sm:block">{user.name}</span>
                </Link>
                <button type="button" onClick={leave} aria-label="Sign out" title={`Sign out ${user.phone ? formatPhone(user.phone) : user.name}`} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-body hover:bg-mint">
                  <LogOut size={17} />
                </button>
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-[1100px] space-y-5 px-4 pb-16 pt-6 sm:px-6">{children}</main>
        </div>
      </div>
    </FamilyContext.Provider>
  );
}
