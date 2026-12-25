import { breadcrumbJsonLd, graphOf, ldJson } from "@/lib/seo";

/** Structured data for a page. */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}

/** Breadcrumb markup for an info page one or two steps below the home page. */
export function CrumbLd({ trail }: { trail: { name: string; path: string }[] }) {
  return <JsonLd data={graphOf(breadcrumbJsonLd(trail))} />;
}
