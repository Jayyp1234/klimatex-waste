"use client";

import Image from "next/image";
import Link from "next/link";
import type { ComponentType } from "react";
import { FileBadge, LogOut, Package, ShieldCheck } from "lucide-react";

export type View = "lots" | "mine";

type Item = { label: string; view: View; icon: ComponentType<{ size?: number; className?: string }> };

const main: Item[] = [
  { label: "Lots", view: "lots", icon: Package },
  { label: "My lots", view: "mine", icon: FileBadge },
];

export function Sidebar({ view, onNavigate }: { view: View; onNavigate: (view: View) => void }) {
  const row = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors";
  return (
    <aside className="sticky top-0 hidden h-screen w-[244px] shrink-0 flex-col border-r border-line bg-[#fbfcfa] px-4 pb-4 pt-6 lg:flex">
      <Link href="/" aria-label="KlimateX Waste home" className="px-2">
        <Image src="/logo.svg" alt="KlimateX Waste" width={150} height={37} priority className="h-8 w-auto" />
      </Link>

      <nav aria-label="Producer" className="mt-8 space-y-1">
        {main.map(({ label, view: target, icon: Icon }) => (
          <button key={label} type="button" aria-current={view === target ? "page" : undefined} onClick={() => onNavigate(target)} className={`${row} ${view === target ? "bg-forest text-white" : "text-ink hover:bg-mint"}`}>
            <Icon size={19} />
            {label}
          </button>
        ))}
        <Link href="/lots/" className={`${row} text-ink hover:bg-mint`}>
          <ShieldCheck size={19} />
          Verify
        </Link>
      </nav>

      <div className="mt-auto rounded-xl border border-line bg-white p-3">
        <p className="text-[13px] font-semibold">Synthetic pilot data</p>
        <p className="text-[11px] leading-tight text-muted">Prices are illustrative. No real money moves.</p>
      </div>
    </aside>
  );
}

export function Topbar({ name, initials, onSignOut }: { name: string; initials: string; onSignOut: () => void }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[68px] max-w-[1180px] items-center gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="KlimateX Waste home" className="lg:hidden">
          <Image src="/logo.svg" alt="KlimateX Waste" width={130} height={32} className="h-7 w-auto" />
        </Link>
        <div className="ml-auto flex items-center gap-4">
          <span className="hidden items-center gap-3 text-left sm:flex">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-xs font-semibold text-white">{initials}</span>
            <span>
              <span className="block text-sm font-semibold leading-tight">{name}</span>
              <span className="block text-xs text-muted">Producer</span>
            </span>
          </span>
          <button type="button" onClick={onSignOut} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[13px] font-medium text-ink hover:bg-mint">
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
    </header>
  );
}

export function BottomNav({ view, onNavigate }: { view: View; onNavigate: (view: View) => void }) {
  const tab = "flex flex-col items-center gap-0.5 py-1 text-[10.5px] font-medium";
  const tone = (active: boolean) => (active ? "text-forest" : "text-muted");
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-white px-1 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 lg:hidden">
      <button type="button" onClick={() => onNavigate("lots")} className={`${tab} ${tone(view === "lots")}`}>
        <Package size={20} /> Lots
      </button>
      <button type="button" onClick={() => onNavigate("mine")} className={`${tab} ${tone(view === "mine")}`}>
        <FileBadge size={20} /> My lots
      </button>
      <Link href="/lots/" className={`${tab} ${tone(false)}`}>
        <ShieldCheck size={20} /> Verify
      </Link>
    </nav>
  );
}
