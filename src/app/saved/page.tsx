import type { Metadata } from "next";
import { SavedView } from "@/components/SavedView";

export const metadata: Metadata = { title: "Saved pieces", robots: { index: false, follow: false } };

export default function SavedPage() {
  return (
    <div className="wrap page">
      <h1>Saved pieces</h1>
      <SavedView />
    </div>
  );
}
