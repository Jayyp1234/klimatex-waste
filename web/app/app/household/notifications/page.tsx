import type { Metadata } from "next";
import { NotificationsPage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Notifications | KlimateX", description: "Payments, pickups and checks." };

export default function Page() {
  return <NotificationsPage />;
}
