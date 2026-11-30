import type { Metadata } from "next";
import { PickupsPage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Pickups | KlimateX Waste", description: "Request a pickup and see your pickup history." };

export default function Page() {
  return <PickupsPage />;
}
