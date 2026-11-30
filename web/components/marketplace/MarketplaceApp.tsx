"use client";

import { useEffect, useState } from "react";
import { api, getSession, signOut, type User } from "@/lib/api";
import { homeFor } from "@/lib/workspaces";
import { RecoveryLots } from "@/components/waste/producer/RecoveryLots";
import { Topbar, type View } from "./Navigation";

const HEADINGS: Record<View, { title: string; text: string }> = {
  lots: { title: "Recovery lots", text: "Buy weighed, traceable recycled material, one lot at a time." },
  mine: { title: "My lots", text: "Lots you bought, each with a traceability certificate." },
};

/** The producer's workspace: recovery lots to buy, and the ones already bought. */
export function MarketplaceApp() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>("lots");

  // The server confirms who is signed in before anything is shown.
  useEffect(() => {
    if (!getSession()) {
      window.location.replace("/app/");
      return;
    }
    api<User>("/api/auth/me")
      .then((me) => {
        if (me.role !== "buyer") window.location.replace(homeFor(me.role));
        else setUser(me);
      })
      .catch(() => window.location.replace("/app/"));
    if (new URLSearchParams(window.location.search).get("view") === "mine") setView("mine");
  }, []);

  if (!user) return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Loading the marketplace…</div>;

  const leave = async () => {
    await signOut();
    window.location.replace("/app/");
  };

  return (
    <div className="min-h-screen bg-white text-ink">
      <Topbar name={user.name} view={view} onNavigate={setView} onSignOut={leave} />
      <div className="pb-16">
        <main className="mx-auto max-w-[1200px] px-4 pt-7 sm:px-6">
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">{HEADINGS[view].title}</h1>
          <p className="mt-1 text-[14px] text-body">{HEADINGS[view].text}</p>
          <RecoveryLots key={view} buyerName={user.name} scope={view === "mine" ? "mine" : "all"} />
        </main>
      </div>
    </div>
  );
}
