import type { Metadata } from "next";
import { RecyclingPage } from "@/components/waste/household/RecyclingPage";

export const metadata: Metadata = { title: "Recycling | KlimateX", description: "Your Waste Climate Grade, pickups and recycling payouts." };

export default function Page() {
  return <RecyclingPage />;
}
