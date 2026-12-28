import Link from "next/link";

const LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/fees", label: "Fees" },
  { href: "/community-guidelines", label: "Community guidelines" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/refund-policy", label: "Refund & deposit policy" },
  { href: "/contact", label: "Contact support" },
];

/** Public footer links — also what Google's OAuth review looks for on the home page. */
export function LegalFooter() {
  return (
    <footer className="mt-10 border-t border-line px-5 pb-8 pt-5 text-center text-meta text-muted lg:px-0">
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center font-medium text-ink/70 hover:text-primary">
            {l.label}
          </Link>
        ))}
      </div>
      <div className="mt-2">© GoodNeighbour</div>
    </footer>
  );
}
