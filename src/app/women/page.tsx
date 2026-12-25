import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { Collection } from "@/components/Collection";
import { site } from "@/config/site";

export const metadata: Metadata = {
  ...pageMeta({
    title: "Women's branded clothes at factory-second prices",
    description: "Original brand tops, kurtas, dresses and jeans for women, at factory-second prices. Every flaw shown before you buy.",
    path: "/women",
    robots: site.showSamples ? { index: false, follow: true } : undefined,
  }),
};

export default function Women() {
  return <Collection gender="women" title="Women" lede="Original brand tops, dresses, T-shirts and jeans. Brand quality, with the flaw shown up close." />;
}
