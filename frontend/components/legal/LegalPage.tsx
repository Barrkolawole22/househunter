import Link from "next/link";
import type { ReactNode } from "react";
import { AppScreen } from "@/components/app/AppScreen";
import { LEGAL_IS_DRAFT, LEGAL_LAST_UPDATED } from "@/lib/legal-config";

const LEGAL_LINKS = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/refund-policy", label: "Refund & Deposit Policy" },
  { href: "/community-guidelines", label: "Community Guidelines" },
  { href: "/fees", label: "Fees" },
  { href: "/contact", label: "Contact support" },
];

export function LegalPage({
  title,
  intro,
  currentHref,
  children,
}: {
  title: string;
  intro?: string;
  currentHref: string;
  children: ReactNode;
}) {
  return (
    <AppScreen>
      <div className="px-5 pb-10 pt-6">
        <Link href="/" className="mb-2 inline-block text-caption font-semibold text-primary">
          ← GoodNeighbour
        </Link>
        <h1 className="mb-1 font-display text-heading font-semibold">{title}</h1>
        <div className="mb-4 text-caption text-muted">Last updated: {LEGAL_LAST_UPDATED}</div>

        {LEGAL_IS_DRAFT && (
          <div className="mb-5 rounded-xl border border-accent bg-accent-soft px-3.5 py-2.5 text-caption leading-relaxed text-ink">
            <strong>Draft — pending legal review.</strong> Text in [square brackets] is a placeholder.
          </div>
        )}

        {intro && <p className="mb-5 text-meta leading-relaxed text-ink/75">{intro}</p>}

        {children}

        <div className="mt-8 border-t border-line pt-4 text-meta text-muted">
          {LEGAL_LINKS.filter((l) => l.href !== currentHref).map((l, i) => (
            <span key={l.href}>
              {i > 0 && " · "}
              <Link href={l.href} className="font-semibold text-primary">
                {l.label}
              </Link>
            </span>
          ))}
        </div>
      </div>
    </AppScreen>
  );
}

export function LegalSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 font-display text-body font-semibold">{heading}</h2>
      <div className="space-y-2.5 text-meta leading-relaxed text-ink/75">{children}</div>
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
