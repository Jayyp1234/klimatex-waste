"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { api, getSession, signOut, type User } from "@/lib/api";
import { homeFor, workspaces, type ProductRole } from "@/lib/workspaces";

const slug = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** The layout every signed-in workspace shares: a slim top bar with the workspace's sections as tabs. */
export function AppShell({ role, children }: { role: ProductRole; children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [hash, setHash] = useState("");
  const workspace = workspaces[role];

  useEffect(() => {
    if (!getSession()) {
      window.location.replace("/app/");
      return;
    }
    if (role === "buyer") {
      window.location.replace(homeFor("buyer"));
      return;
    }
    api<User>("/api/auth/me")
      .then((me) => {
        if (me.role !== role) window.location.replace(homeFor(me.role));
        else setUser(me);
      })
      .catch(() => window.location.replace("/app/"));
  }, [role]);

  // Tabs are plain #links, so a workspace can follow the hash itself (the collector's views do).
  useEffect(() => {
    const follow = () => setHash(window.location.hash.slice(1));
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Loading your workspace…</div>;
  }

  async function leave() {
    await signOut();
    window.location.replace("/app/");
  }

  const tabs = workspace.nav.map((label) => ({ label, id: slug(label) }));
  const active = tabs.find((t) => t.id === hash)?.id ?? tabs[0]?.id;

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-line bg-white print:hidden">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="KlimateX Waste home" className="shrink-0">
            <Image src="/logo.svg" alt="KlimateX Waste" width={150} height={32} priority className="h-7 w-auto" />
          </Link>
          <nav aria-label="Workspace" className="ml-4 hidden h-full items-stretch gap-6 md:flex">
            {tabs.map((t) => (
              <a key={t.id} href={`#${t.id}`} aria-current={active === t.id ? "page" : undefined} className={`flex items-center border-b-2 text-[14px] font-medium transition-colors ${active === t.id ? "border-forest text-forest" : "border-transparent text-body hover:text-ink"}`}>
                {t.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <span className="hidden min-w-0 text-right lg:block">
              <span className="block truncate text-[13px] font-medium leading-tight text-ink">{user.name}</span>
              <span className="block truncate text-[11.5px] leading-tight text-muted">{user.email}</span>
            </span>
            <button type="button" onClick={leave} className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-body hover:bg-mint hover:text-ink">
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
        <nav aria-label="Workspace sections" className="flex gap-5 overflow-x-auto border-t border-line px-4 [scrollbar-width:none] md:hidden">
          {tabs.map((t) => (
            <a key={t.id} href={`#${t.id}`} aria-current={active === t.id ? "page" : undefined} className={`shrink-0 border-b-2 py-2.5 text-[13.5px] font-medium ${active === t.id ? "border-forest text-forest" : "border-transparent text-body"}`}>
              {t.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-7 sm:px-6">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">{workspace.title}</h1>
        <p className="mt-1 text-[14px] text-body">{workspace.summary}</p>
        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}
