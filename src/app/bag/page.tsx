import type { Metadata } from "next";
import { BagView } from "@/components/BagView";

export const metadata: Metadata = { title: "Your bag", robots: { index: false, follow: false } };

export default function BagPage() {
  return (
    <div className="wrap page">
      <h1>Your bag</h1>
      <BagView />
    </div>
  );
}
