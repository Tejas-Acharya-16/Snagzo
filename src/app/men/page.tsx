import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { Collection } from "@/components/Collection";
import { site } from "@/config/site";

export const metadata: Metadata = {
  ...pageMeta({
    title: "Men's branded clothes, 70 to 90% off",
    description: "Original brand baggy jeans, oversized tees, joggers and shirts for men, 70 to 90% off the tag price. Every flaw shown before you buy.",
    path: "/men",
    robots: site.showSamples ? { index: false, follow: true } : undefined,
  }),
};

export default function Men() {
  return <Collection gender="men" title="Men" lede="Original brand jeans, tees, joggers and shirts. Brand quality, with the flaw shown up close." />;
}
