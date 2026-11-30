import { BarChart3, Home, LayoutDashboard, Recycle, ShoppingBag, type LucideIcon } from "lucide-react";
import type { Role } from "./api";

export type Workspace = { title: string; summary: string; icon: LucideIcon; nav: string[] };

/** The roles the recycling product has a workspace for. The API still knows older roles; they get a plain notice. */
export type ProductRole = "household" | "collector" | "buyer" | "lender" | "admin";

/** One workspace per role. Each is a section of the same app, sharing one layout and one sign-in. */
export const workspaces: Record<ProductRole, Workspace> = {
  household: {
    title: "Household",
    summary: "Your recycling, payouts and waste climate grade.",
    icon: Home,
    nav: ["Home"],
  },
  collector: {
    title: "Collector",
    summary: "Weigh and photograph each pickup. Every verified kilo builds your credit history.",
    icon: Recycle,
    nav: ["Requests", "New pickup", "Score and loan"],
  },
  buyer: {
    title: "Producer",
    summary: "Buy traceable recovery lots and prove what you recovered.",
    icon: ShoppingBag,
    nav: ["Lots", "My lots", "Verify"],
  },
  lender: {
    title: "Lender dashboard",
    summary: "Green credit: who recycles reliably, and who the bank can't see yet.",
    icon: BarChart3,
    nav: ["Green credit", "Loan approvals"],
  },
  admin: {
    title: "Operations console",
    summary: "Recycling totals, grades and this month's recovery lots.",
    icon: LayoutDashboard,
    nav: ["Recycling", "Lots"],
  },
};

export const roles = Object.keys(workspaces) as ProductRole[];

export const isProductRole = (role: Role): role is ProductRole => role in workspaces;

/** Where each role lands after signing in. Producers go to the lots marketplace. */
export const homeFor = (role: Role) => (!isProductRole(role) ? "/app/unavailable/" : role === "buyer" ? "/app/marketplace/" : `/app/${role}/`);
