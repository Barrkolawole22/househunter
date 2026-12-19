import Link from "next/link";
import s from "./site.module.css";
import { appHref, homeHref } from "@/lib/hosts";

/** Batch 17: the public site's header and footer, matching the homepage. */
export const SITE_LINKS = {
  home: homeHref,
  browse: appHref("/"),
  how: "/how-it-works",
  fees: "/fees",
  contact: "/contact",
  signIn: appHref("/login"),
  post: appHref("/post/consent"),
  terms: "/terms",
  privacy: "/privacy",
  refund: "/refund-policy",
  guidelines: "/community-guidelines",
};

function Logo() {
  return (
    <svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32" fill="none">
      <path d="M4 15 16 5l12 10v12a1 1 0 0 1-1 1h-7v-8h-8v8H5a1 1 0 0 1-1-1z" stroke="#A3CB62" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="16" cy="15" r="2.6" fill="#A3CB62" />
    </svg>
  );
}

export function SiteHeader({ active }: { active?: "how" | "fees" | "contact" | "guidelines" }) {
  const cls = (key: string) => `${s.navLink} ${active === key ? s.navActive : ""}`;
  return (
    <header className={s.header}>
      <div className={`${s.wrap} ${s.nav}`}>
        <Link href={SITE_LINKS.home} className={`${s.logo} ${s.serif}`}>
          <Logo />
          HouseHunter
        </Link>
        <nav aria-label="Main" className={s.navLinks}>
          <Link href={SITE_LINKS.browse} className={cls("browse")}>Browse homes</Link>
          <Link href={SITE_LINKS.how} className={cls("how")} aria-current={active === "how" ? "page" : undefined}>How it works</Link>
          <Link href={SITE_LINKS.fees} className={cls("fees")} aria-current={active === "fees" ? "page" : undefined}>Fees</Link>
          <Link href={SITE_LINKS.contact} className={cls("contact")} aria-current={active === "contact" ? "page" : undefined}>Contact</Link>
          <Link href={SITE_LINKS.signIn} className={s.navLink}>Sign in</Link>
          <Link href={SITE_LINKS.post} className={s.navCta}>Post your place</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className={s.wrap}>
        <div className={s.footRow}>
          <div className={s.footBrand}>
            <div className={`${s.footLogo} ${s.serif}`}>HouseHunter</div>
            <p className={s.footTag}>Homes across Nigeria, posted by the people moving out. Live in Lagos and Ibadan.</p>
          </div>
          <div className={s.footCol}>
            <span className={s.footHead}>Find</span>
            <Link href={SITE_LINKS.browse}>Browse homes</Link>
            <Link href={SITE_LINKS.how}>How it works</Link>
            <Link href={SITE_LINKS.fees}>Fees</Link>
          </div>
          <div className={s.footCol}>
            <span className={s.footHead}>Leave</span>
            <Link href={SITE_LINKS.post}>Post your place</Link>
            <Link href={SITE_LINKS.signIn}>Sign in</Link>
          </div>
          <div className={s.footCol}>
            <span className={s.footHead}>Help</span>
            <Link href={SITE_LINKS.contact}>Contact support</Link>
            <Link href={SITE_LINKS.refund}>Refund &amp; deposit policy</Link>
            <Link href={SITE_LINKS.guidelines}>Community guidelines</Link>
          </div>
          <div className={s.footCol}>
            <span className={s.footHead}>Legal</span>
            <Link href={SITE_LINKS.terms}>Terms of service</Link>
            <Link href={SITE_LINKS.privacy}>Privacy policy</Link>
          </div>
        </div>
        <div className={s.footBottom}>
          <span>© {new Date().getFullYear()} HouseHunter Technologies Ltd</span>
          <span>12 Admiralty, Lekki Expressway, Lagos</span>
        </div>
      </div>
    </footer>
  );
}

export function SitePage({ children, active }: { children: React.ReactNode; active?: "how" | "fees" | "contact" | "guidelines" }) {
  return (
    <div className={s.page}>
      <SiteHeader active={active} />
      {children}
      <SiteFooter />
    </div>
  );
}
