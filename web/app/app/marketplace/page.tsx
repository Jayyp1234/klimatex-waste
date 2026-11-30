import type { Metadata } from "next";
import { MarketplaceApp } from "@/components/marketplace/MarketplaceApp";

export const metadata: Metadata = {
  title: "Recovery lots | KlimateX Waste",
  description: "Buy weighed, traceable recovery lots and prove what you recovered.",
};

export default function MarketplacePage() {
  return <MarketplaceApp />;
}
