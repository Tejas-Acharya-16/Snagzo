import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { notFound } from "next/navigation";
import { POLICIES, POLICY_SLUGS } from "@/content/policies";
import { site } from "@/config/site";
import { CrumbLd } from "@/components/JsonLd";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return POLICY_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const p = POLICIES[slug];
  return p ? pageMeta({ title: p.title, description: p.intro.slice(0, 155), path: `/policies/${slug}`, type: "article" }) : { title: "Not found" };
}

export default async function Policy({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const policy = POLICIES[slug];
  if (!policy) notFound();
  return (
    <div className="wrap page narrow">
      <CrumbLd trail={[{ name: policy.title, path: `/policies/${slug}` }]} />
      <h1>{policy.title}</h1>
      <p className="lede">{policy.intro}</p>
      {!site.policiesReviewed && (
        <p className="draft" role="note">Draft. The owner is still checking this page. It is not final.</p>
      )}
      {policy.sections.map((s) => (
        <section key={s.h}>
          <h2 id={s.id}>{s.h}</h2>
          {s.p.map((t, i) => <p key={i}>{t}</p>)}
        </section>
      ))}
    </div>
  );
}
