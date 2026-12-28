import Link from "next/link";
import type { Metadata } from "next";
import { SitePage, SITE_LINKS } from "@/components/site/SiteChrome";
import s from "@/components/site/site.module.css";
import { ContactForm } from "./ContactForm";
import { appHref } from "@/lib/hosts";

export const metadata: Metadata = {
  title: "Contact support | GoodNeighbour",
  description: "Send our support team a message. You don't need an account: we reply by email and in the app.",
};

export default function ContactPage() {
  return (
    <SitePage active="contact">
      <section className={s.hero}>
        <div className={s.wrap}>
          <div className={s.eyebrow}>Contact support</div>
          <h1 className={`${s.h1} ${s.serif}`}>
            Talk to a <em>real person.</em>
          </h1>
          <p className={s.lead}>
            Send us a message and it opens a support ticket our team answers. You don&apos;t need an account. If you
            aren&apos;t signed in, we&apos;ll email you a private link to follow the conversation and reply.
          </p>
        </div>
      </section>

      <section className={s.section}>
        <div className={`${s.wrap} ${s.split}`}>
          <ContactForm />
          <aside className={s.panel} aria-label="Quick answers">
            <div className={s.h3}>Quick answers</div>
            <ul>
              <li><Link href={`${SITE_LINKS.how}#deposit`}>What happens to my viewing deposit?</Link></li>
              <li><Link href={SITE_LINKS.fees}>How the service fee is worked out</Link></li>
              <li><Link href={`${SITE_LINKS.how}#posters`}>Posting your place, step by step</Link></li>
              <li><Link href={SITE_LINKS.refund}>Refund &amp; Deposit Policy</Link></li>
              <li><Link href={`${SITE_LINKS.guidelines}#appeals`}>Appealing a suspension</Link></li>
            </ul>
            <div className={s.h3} style={{ marginTop: 24 }}>Already have a ticket?</div>
            <p>
              Signed-in users can see every ticket in <a href={appHref("/support")}>My support tickets</a>. Visitors: use
              the link in the newest email we sent you.
            </p>
            <div className={`${s.callout} ${s.calloutDanger}`}>
              <strong>We never ask for your password, a one-time code, or payment outside the app.</strong>
              Don&apos;t include card numbers or passwords in your message.
            </div>
          </aside>
        </div>
      </section>
    </SitePage>
  );
}
