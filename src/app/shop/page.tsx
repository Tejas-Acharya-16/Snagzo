import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { Collection } from "@/components/Collection";
import { site } from "@/config/site";

export const metadata: Metadata = {
  ...pageMeta({
    title: "All pieces: branded clothes with one flaw",
    description: "Original brand clothes for men and women, 70 to 90% off the tag price. Filter by type, size, budget and flaw.",
    path: "/shop",
    robots: site.showSamples ? { index: false, follow: true } : undefined,
  }),
};

export default function Shop() {
  return <Collection title="All pieces" lede="Original brand quality. Most pieces are one of a kind: when it is gone, it is gone." />;
}
