import type { Metadata } from "next";
import { PaymentsPage } from "@/components/household/PaymentsPage";

export const metadata: Metadata = { title: "Payment details | KlimateX Waste", description: "Where your recycling earnings are paid." };

export default function Page() {
  return <PaymentsPage />;
}
