"use client";

import Image from "next/image";
import Link from "next/link";
import { LogOut } from "lucide-react";

export type View = "lots" | "mine";

const TABS: { label: string; view: View }[] = [
  { label: "Lots", view: "lots" },
  { label: "My lots", view: "mine" },
];

/** The producer's top bar: the same slim bar the other workspaces use, with its sections as tabs. */
export function Topbar({ name, view, onNavigate, onSignOut }: { name: string; view: View; onNavigate: (view: View) => void; onSignOut: () => void }) {
  const tab = (active: boolean, mobile: boolean) =>
    `${mobile ? "shrink-0 py-2.5 text-[13.5px]" : "flex items-center text-[14px]"} border-b-2 font-medium transition-colors ${active ? "border-forest text-forest" : "border-transparent text-body hover:text-ink"}`;
  const items = (mobile: boolean) => (
    <>
      {TABS.map((t) => (
        <button key={t.view} type="button" aria-current={view === t.view ? "page" : undefined} onClick={() => onNavigate(t.view)} className={tab(view === t.view, mobile)}>{t.label}</button>
      ))}
      <Link href="/lots/" className={tab(false, mobile)}>Verify</Link>
    </>
  );
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white print:hidden">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="KlimateX Waste home" className="shrink-0">
          <Image src="/logo.svg" alt="KlimateX Waste" width={150} height={32} priority className="h-7 w-auto" />
        </Link>
        <nav aria-label="Producer" className="ml-4 hidden h-full items-stretch gap-6 md:flex">{items(false)}</nav>
        <div className="ml-auto flex min-w-0 items-center gap-3">
          <span className="hidden truncate text-[13px] font-medium text-ink lg:block">{name}</span>
          <button type="button" onClick={onSignOut} className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-body hover:bg-mint hover:text-ink">
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
      <nav aria-label="Producer sections" className="flex gap-5 overflow-x-auto border-t border-line px-4 [scrollbar-width:none] md:hidden">{items(true)}</nav>
    </header>
  );
}
