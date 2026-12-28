import Link from "next/link";
import type { Metadata } from "next";
import { SitePage, SITE_LINKS } from "@/components/site/SiteChrome";
import s from "@/components/site/site.module.css";
import { LEGAL_FIGURES } from "@/lib/legal-config";
import { getSiteFigures, naira, breakEvenRent } from "@/lib/site-figures";

export const metadata: Metadata = {
  title: "How GoodNeighbour works: renting and posting, step by step",
  description:
    "How renting and posting work on GoodNeighbour: viewing deposit, inspections, refunds, the service fee, the poster commitment fee and incentive, and how we keep it safe.",
};

function Step({ n, title, children, tags }: { n: number; title: string; children: React.ReactNode; tags?: { label: string; warn?: boolean }[] }) {
  return (
    <li className={s.step}>
      <span className={`${s.stepNum} ${s.serif}`}>{String(n).padStart(2, "0")}</span>
      <div>
        <div className={s.stepTitle}>{title}</div>
        {tags && (
          <div>
            {tags.map((t) => (
              <span key={t.label} className={`${s.tag} ${t.warn ? s.tagWarn : ""}`}>{t.label}</span>
            ))}
          </div>
        )}
        <div className={s.stepText}>{children}</div>
      </div>
    </li>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details>
      <summary>{q}</summary>
      <div className={s.faqBody}>{children}</div>
    </details>
  );
}

export default async function HowItWorksPage() {
  const f = await getSiteFigures();
  const deposit = naira(f.deposit);

  return (
    <SitePage active="how">
      <section className={s.hero}>
        <div className={s.wrap}>
          <div className={s.eyebrow}>How it works</div>
          <h1 className={`${s.h1} ${s.serif}`}>
            One home, two people who <em>need each other.</em>
          </h1>
          <p className={s.lead}>
            On GoodNeighbour, tenants who are moving out post the place they live in. People looking for a home see it
            properly, ask the person who lives there, and inspect it before committing to anything. Here is exactly how
            it works, what it costs, and what happens to your money at each step.
          </p>
          <nav aria-label="On this page" className={s.jump}>
            <a href="#renters">Looking for a home</a>
            <a href="#deposit">Where your deposit goes</a>
            <a href="#posters">Moving out and posting</a>
            <a href="#safety">Verification and safety</a>
            <a href="#faq">Questions</a>
          </nav>
        </div>
      </section>

      <section id="renters" className={s.section}>
        <div className={s.wrap}>
          <div className={s.kicker}>Looking for a home</div>
          <h2 className={`${s.h2} ${s.serif}`}>From browsing to <em>moving in</em></h2>
          <p className={s.sub}>
            Browsing is free. You only pay when you want to inspect, and the deposit you pay then counts toward the
            service fee if you take the place.
          </p>
          <ol className={s.steps}>
            <Step n={1} title="Create an account and verify your phone" tags={[{ label: "Free" }]}>
              <p>
                Sign up with your email or Google. We text a code to confirm your phone number, because posters and
                our team need to reach you about inspections. You must be 18 or older.
              </p>
            </Step>
            <Step n={2} title="Browse, filter and save" tags={[{ label: "Free" }]}>
              <p>
                Search Lagos and Ibadan by area, bedrooms and rent, or use the map. Save searches and we&apos;ll alert
                you when a matching home goes live. Add homes to your watchlist to hear about price changes, and when
                a place is taken or the move-out date is close.
              </p>
            </Step>
            <Step n={3} title={`Fund the ${deposit} viewing deposit`} tags={[{ label: "Counts toward the fee" }]}>
              <p>
                The viewing deposit is a flat {deposit}, the same for every listing. Paying it into your GoodNeighbour
                wallet (by card, transfer or USSD through Paystack) unlocks the full details of every listing: the exact
                address, the inspection times and the poster&apos;s contact details.
              </p>
              <p>It isn&apos;t a fee. It&apos;s held while you inspect, and it comes back, carries over or counts toward the fee, as explained below.</p>
            </Step>
            <Step n={4} title="Apply and book an inspection time">
              <p>
                Choose one of the times the poster has made available. When you apply, the deposit moves from your
                usable balance to <strong>held</strong>. <strong>One deposit covers all your open applications</strong>:
                applying to more homes or messaging more posters doesn&apos;t take another {deposit}.
              </p>
            </Step>
            <Step n={5} title="Chat and get reminders">
              <p>
                Once an inspection is booked, the in-app chat opens. Ask about light, water, the landlord and the
                neighbours. We remind you 24 hours and 12 hours before the viewing, by email and in the app. Keep all
                messages and payments on GoodNeighbour, so we can help if something goes wrong.
              </p>
            </Step>
            <Step n={6} title="Inspect, and document anything wrong" tags={[{ label: "Important", warn: true }]}>
              <p>
                Check the property and the address. If something wasn&apos;t disclosed, or the address doesn&apos;t
                match the listing, take clear photos or a short video and note the reason <strong>before you leave</strong>.
                Without documented evidence you may not be able to get your deposit back.
              </p>
            </Step>
            <Step n={7} title="Decide: proceed, decline, or make a claim">
              <p>After the viewing you complete a short checklist in the app:</p>
              <ul>
                <li><strong>Proceed</strong> if you want the place.</li>
                <li><strong>Decline</strong> if it&apos;s not for you. Without a valid reason, your deposit becomes reusable credit for other listings.</li>
                <li>
                  <strong>Claim</strong> if you had a valid, documented reason (for example the address didn&apos;t
                  match, or the poster didn&apos;t show up). Our team aims to decide within {LEGAL_FIGURES.disputeReviewHours} hours, and the deposit stays
                  held until we do.
                </li>
              </ul>
              <p>
                If you don&apos;t respond within {LEGAL_FIGURES.autoReleaseHours} hours of the inspection time, the deposit is released to you as
                reusable credit so it isn&apos;t stuck.
              </p>
            </Step>
            <Step n={8} title="Accept and pay the balance of the service fee">
              <p>
                The service fee is <strong>{f.feePercent}% of one year&apos;s rent</strong>. Your {deposit} deposit
                counts toward it and you pay the rest. For rents under {naira(f.lowRent)} a year, the deposit is the whole
                fee. The total is never less than the deposit, so it works out above {f.feePercent}% for rents under{" "}
                {naira(breakEvenRent(f))}. <Link href={SITE_LINKS.fees} className={s.link}>See worked examples</Link>.
              </p>
              <p>When you accept, every other open application on that home is closed and those renters are refunded automatically.</p>
            </Step>
            <Step n={9} title="Handover">
              <p>
                The poster introduces you to the landlord (or gives you their contact) and is around for the first
                handover. You confirm both in the app. The tenancy itself is agreed directly between you and the
                landlord: GoodNeighbour isn&apos;t the landlord or an estate agent.
              </p>
            </Step>
          </ol>
        </div>
      </section>

      <section id="deposit" className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <div className={s.kicker}>Your deposit</div>
          <h2 className={`${s.h2} ${s.serif}`}>Where your {deposit} <em>goes</em></h2>
          <p className={s.sub}>
            The deposit only moves when the last of your open applications ends. While any application is still open,
            it stays held for that one, whatever happens to the others.
          </p>
          <div className={s.outcomes}>
            <div className={`${s.outcome} ${s.outGreen}`}>
              <h3>Refunded</h3>
              <p>Back in your balance, and you can withdraw it.</p>
              <ul>
                <li>The poster tells us they can&apos;t attend the inspection you booked.</li>
                <li>Another applicant is accepted for the home.</li>
                <li>We approve your claim of a valid, documented reason.</li>
                <li>The listing turns out to be unavailable, or we take it down.</li>
              </ul>
            </div>
            <div className={`${s.outcome} ${s.outAmber}`}>
              <h3>Reusable credit</h3>
              <p>Use it on other listings. It can&apos;t be withdrawn yet.</p>
              <ul>
                <li>You inspect and decline without a valid, documented reason.</li>
                <li>We deny a claim you made.</li>
                <li>You don&apos;t respond within {LEGAL_FIGURES.autoReleaseHours} hours of the inspection.</li>
                <li>The deposit is forfeited under our rules (for example, arranging the tenancy off the platform).</li>
              </ul>
              <p style={{ marginTop: 12 }}>Credit left unused for {LEGAL_FIGURES.unusedCreditRefundDays} days is refunded to your withdrawable balance.</p>
            </div>
            <div className={`${s.outcome} ${s.outInk}`}>
              <h3>Applied to the fee</h3>
              <p>Spent on the home you take.</p>
              <ul>
                <li>You accept a home. The deposit counts toward the service fee and you pay any balance.</li>
              </ul>
            </div>
          </div>
          <div className={s.callout}>
            <strong>Money under a claim stays held.</strong>
            It&apos;s not refunded or turned into credit until our team decides. If a decision takes longer than our{" "}
            {LEGAL_FIGURES.disputeReviewHours}-hour target, we escalate it internally. We never release or convert a deposit because of our own delay.
          </div>
          <p className={s.note}>
            The full rules are in the <Link href={SITE_LINKS.refund} className={s.link}>Refund &amp; Deposit Policy</Link>.
          </p>
        </div>
      </section>

      <section id="posters" className={s.section}>
        <div className={s.wrap}>
          <div className={s.kicker}>Moving out</div>
          <h2 className={`${s.h2} ${s.serif}`}>Post your place, <em>get paid</em> when it&apos;s let</h2>
          <p className={s.sub}>
            Your landlord needs a new tenant anyway. List the place you&apos;re leaving, show people round, and earn{" "}
            {naira(f.incentive)} when a renter you introduce takes it.
          </p>
          <ol className={s.steps}>
            <Step n={1} title="Agree to the posting terms">
              <p>
                You confirm you&apos;re the current occupant, that you have the right to show the place, and that what you
                post is accurate. See the <Link href={SITE_LINKS.guidelines} className={s.link}>Community Guidelines</Link>.
              </p>
            </Step>
            <Step n={2} title="Verify your phone number" tags={[{ label: "Required" }]}>
              <p>A listing can&apos;t go live until your phone number is verified. Renters and our team need to reach you.</p>
            </Step>
            <Step n={3} title="Add the details">
              <p>
                The rent, bedrooms and area, and your tenancy agreement, which is kept private and only seen by our team.
              </p>
              <p>
                <strong>Do this at the property.</strong> You pin its location, then take at least 3 photos and 1 video with
                the in-app camera, within 150 m of the pin and with location on. After that you can also add photos or a
                video from your gallery. Open GoodNeighbour in Chrome or Safari: the browser inside WhatsApp or Instagram
                can block the camera.
              </p>
            </Step>
            <Step n={4} title="Choose your inspection times">
              <p>Renters can only book from the times you list. We&apos;ll remind you when none are left.</p>
            </Step>
            <Step n={5} title={`Pay the ${naira(f.commitment)} commitment fee`} tags={[{ label: "Non-refundable", warn: true }]}>
              <p>
                A one-time {naira(f.commitment)} fee for each listing. It shows you&apos;re serious and keeps fake listings out.{" "}
                <strong>It is non-refundable once paid</strong>, including if the listing is later rejected or removed.
              </p>
            </Step>
            <Step n={6} title="Our team reviews it">
              <p>
                We check the photos, documents and location, and may call your landlord to confirm the place is
                genuinely coming up. You&apos;ll get an email when it&apos;s live, or if we need changes.
              </p>
            </Step>
            <Step n={7} title="Optional: get the NIN Verified badge">
              <p>
                Verify your NIN and the Verified badge shows on all your listings. Many renters filter for verified
                posters, so it helps your place get seen.
              </p>
            </Step>
            <Step n={8} title="Show the place">
              <p>
                Be there for booked inspections and answer questions in the chat. If you can&apos;t make a booked time,
                tell us in the app straight away: the renter is refunded and the slot reopens. Repeatedly missing
                inspections can get a listing taken down.
              </p>
            </Step>
            <Step n={9} title={`Hand over and get your ${naira(f.incentive)}`}>
              <p>
                When a renter accepts, introduce them to the landlord (or give them the landlord&apos;s contact) and be
                reachable for the first handover. Your {naira(f.incentive)} is held until the renter confirms both in
                the app, then paid into your GoodNeighbour wallet, ready to withdraw.
              </p>
              <p>If a renter won&apos;t confirm without a good reason, you can appeal and our team will review it.</p>
            </Step>
            <Step n={10} title="Keep your move-out date up to date">
              <p>
                A few days before your move-out date we ask you to confirm the place is still available. If the date
                passes without confirmation, the listing may be suspended, and anyone waiting on it is refunded.
              </p>
            </Step>
          </ol>
        </div>
      </section>

      <section id="safety" className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <div className={s.kicker}>Trust</div>
          <h2 className={`${s.h2} ${s.serif}`}>Verification and <em>safety</em></h2>
          <div className={s.cards}>
            <div className={s.card}>
              <div className={s.h3}>Verified phones</div>
              <p className={s.cardText}>Every poster has a verified phone number before a listing goes live.</p>
            </div>
            <div className={s.card}>
              <div className={s.h3}>NIN badge</div>
              <p className={s.cardText}>Posters can verify their NIN for the Verified badge. We store a fingerprint of the number, never the number itself.</p>
            </div>
            <div className={s.card}>
              <div className={s.h3}>Listings reviewed</div>
              <p className={s.cardText}>Our team checks every listing before it goes live, and can call the landlord to confirm it.</p>
            </div>
            <div className={s.card}>
              <div className={s.h3}>Payments through Paystack</div>
              <p className={s.cardText}>Deposits and fees are paid through Paystack and held by GoodNeighbour, never handed to a stranger.</p>
            </div>
            <div className={s.card}>
              <div className={s.h3}>Report anything</div>
              <p className={s.cardText}>Report a listing or a person from their page. Our team reviews every report.</p>
            </div>
            <div className={s.card}>
              <div className={s.h3}>Your details stay private</div>
              <p className={s.cardText}>Posters don&apos;t see your phone number or email until an inspection is booked.</p>
            </div>
          </div>
          <div className={`${s.callout} ${s.calloutDanger}`}>
            <strong>GoodNeighbour staff will never ask for your password or a code, and never ask you to pay outside the app.</strong>
            Anyone who does is not us. Report it through <Link href={SITE_LINKS.contact} className={s.link}>Contact support</Link>.
          </div>
        </div>
      </section>

      <section id="faq" className={s.section}>
        <div className={`${s.wrap} ${s.narrow}`}>
          <div className={s.kicker}>Questions</div>
          <h2 className={`${s.h2} ${s.serif}`}>Common questions</h2>
          <div className={s.faq}>
            <Faq q="Is GoodNeighbour an estate agent or a landlord?">
              <p>No. We connect you with the person living in the home. Any tenancy is agreed directly between you and the landlord.</p>
            </Faq>
            <Faq q="Do I pay the deposit for every home I apply to?">
              <p>No. One {deposit} deposit covers all your open applications at the same time.</p>
            </Faq>
            <Faq q="Why can't I see the address or phone number yet?">
              <p>The exact address, inspection times and the poster&apos;s contact unlock once your wallet holds the viewing deposit. Until then you see the area, photos and price.</p>
            </Faq>
            <Faq q="What if the poster doesn't show up?">
              <p>Report it in the post-inspection checklist and make a claim. If the poster told us in advance they couldn&apos;t make it, your deposit is refunded automatically.</p>
            </Faq>
            <Faq q="Can I get the commitment fee back?">
              <p>No. The {naira(f.commitment)} commitment fee is non-refundable once paid, including if the listing is rejected or removed.</p>
            </Faq>
            <Faq q="How long do withdrawals take?">
              <p>{LEGAL_FIGURES.withdrawalSummary} Only your withdrawable balance can be withdrawn; reusable credit stays on the platform for other listings.</p>
            </Faq>
            <Faq q="Can my account be closed?">
              <p>
                We only suspend or close an account for a breach of our <Link href={SITE_LINKS.guidelines} className={s.link}>Community Guidelines</Link> or{" "}
                <Link href={SITE_LINKS.terms} className={s.link}>Terms of Service</Link>. You can also delete your own account from your profile.
              </p>
            </Faq>
            <Faq q="Which cities are you in?">
              <p>Lagos and Ibadan, with more cities coming.</p>
            </Faq>
          </div>
          <p className={s.note} style={{ marginTop: 20 }}>
            Still stuck? <Link href={SITE_LINKS.contact} className={s.link}>Contact support</Link>.
          </p>
        </div>
      </section>

      <div className={s.wrap}>
        <div className={s.cta}>
          <h2 className={`${s.ctaH} ${s.serif}`}>
            Ready to find your <em>next home?</em>
          </h2>
          <div className={s.btnRow}>
            <Link href={SITE_LINKS.browse} className={s.btnLime}>Browse homes</Link>
            <Link href={SITE_LINKS.post} className={s.btnGhost}>Post your place</Link>
          </div>
        </div>
      </div>
    </SitePage>
  );
}
