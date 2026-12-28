import Link from "next/link";
import type { Metadata } from "next";
import { SitePage, SITE_LINKS } from "@/components/site/SiteChrome";
import s from "@/components/site/site.module.css";
import { LEGAL_FIGURES } from "@/lib/legal-config";
import { getSiteFigures, naira, feesFor, breakEvenRent } from "@/lib/site-figures";

export const metadata: Metadata = {
  title: "GoodNeighbour fees: viewing deposit, service fee and poster fees",
  description:
    "Every GoodNeighbour fee in one place: the viewing deposit, the service fee with worked examples, the poster commitment fee and incentive, refunds and withdrawals.",
};

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details>
      <summary>{q}</summary>
      <div className={s.faqBody}>{children}</div>
    </details>
  );
}

export default async function FeesPage() {
  const f = await getSiteFigures();
  const deposit = naira(f.deposit);
  const examples = [100_000, f.lowRent, 250_000, 450_000, 1_200_000, 3_000_000]
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort((a, b) => a - b);
  const breakEven = breakEvenRent(f);

  return (
    <SitePage active="fees">
      <section className={s.hero}>
        <div className={s.wrap}>
          <div className={s.eyebrow}>Fees</div>
          <h1 className={`${s.h1} ${s.serif}`}>
            Every fee, <em>up front.</em>
          </h1>
          <p className={s.lead}>
            Browsing, saving homes, alerts and chatting are free. You pay a viewing deposit when you want to inspect,
            and a service fee only when you take a home. Posters pay a small commitment fee and earn an incentive when
            their place is let. No inspection fees, no agent fees, no surprise charges at the gate.
          </p>
          <nav aria-label="On this page" className={s.jump}>
            <a href="#renters">For renters</a>
            <a href="#examples">Worked examples</a>
            <a href="#posters">For posters</a>
            <a href="#wallet">Your wallet</a>
            <a href="#faq">Questions</a>
          </nav>
        </div>
      </section>

      <section className={s.section}>
        <div className={s.wrap}>
          <div className={s.cards}>
            <div className={`${s.card} ${s.cardDark}`}>
              <div className={s.cardLabel}>Viewing deposit</div>
              <div className={s.cardNum}>{deposit}</div>
              <div className={s.cardText}>Paid once. Unlocks every listing and covers all your open applications. Counts toward the service fee.</div>
            </div>
            <div className={s.card}>
              <div className={s.cardLabel}>Service fee</div>
              <div className={s.cardNum}>{f.feePercent}%</div>
              <div className={s.cardText}>Of one year&apos;s rent, only when you take a home. Under {naira(f.lowRent)} rent, the deposit is the whole fee.</div>
            </div>
            <div className={s.card}>
              <div className={s.cardLabel}>Commitment fee (posters)</div>
              <div className={s.cardNum}>{naira(f.commitment)}</div>
              <div className={s.cardText}>One-time, per listing. <strong>Non-refundable.</strong></div>
            </div>
            <div className={s.card}>
              <div className={s.cardLabel}>Poster incentive</div>
              <div className={s.cardNum}>+{naira(f.incentive)}</div>
              <div className={s.cardText}>Paid to the poster when their place is let and the handover is confirmed.</div>
            </div>
          </div>
        </div>
      </section>

      <section id="renters" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.prose}`}>
          <div className={s.kicker}>For renters</div>
          <h2 className={`${s.h2} ${s.serif}`}>What renters pay, and <em>when</em></h2>
          <h3>1. The viewing deposit: {deposit}</h3>
          <p>
            A flat {deposit}, the same for every home. You pay it into your GoodNeighbour wallet through Paystack. While
            it&apos;s there, you can see the exact address, inspection times and poster contact on every listing.
          </p>
          <p>
            It&apos;s taken from your wallet once, when you first apply, and then <strong>held</strong>. The same deposit
            covers every home you apply to while it&apos;s held. Depending on how your applications end, it&apos;s
            refunded, becomes reusable credit, or counts toward the fee. See{" "}
            <Link href={`${SITE_LINKS.how}#deposit`}>where your deposit goes</Link>.
          </p>
          <h3>2. The service fee: {f.feePercent}% of a year&apos;s rent</h3>
          <p>
            You only pay a service fee when you accept a home. It&apos;s {f.feePercent}% of one year&apos;s rent, and the{" "}
            {deposit} you already paid as the deposit counts toward it, so you pay the balance on acceptance.
          </p>
          <ul>
            <li><strong>Rent under {naira(f.lowRent)} a year:</strong> the {deposit} deposit is the whole fee. Nothing more to pay.</li>
            <li>
              <strong>Rent from {naira(f.lowRent)}:</strong> {f.feePercent}% of the rent, minus the {deposit} you&apos;ve paid. The
              deposit is spent in full on the home you take, so you never pay less than {deposit} in total. For rents
              under {naira(breakEven)} that works out above {f.feePercent}%.
            </li>
          </ul>
          <h3>What&apos;s free</h3>
          <ul>
            <li>Creating an account, browsing, the map, saved searches and alerts, the watchlist.</li>
            <li>Messaging posters about homes you&apos;ve applied to.</li>
            <li>Inspections. Nobody should ask you for an inspection fee: report anyone who does.</li>
            <li>Applying to more homes while your deposit is held.</li>
          </ul>
        </div>
      </section>

      <section id="examples" className={s.section}>
        <div className={s.wrap}>
          <div className={s.kicker}>Worked examples</div>
          <h2 className={`${s.h2} ${s.serif}`}>What you&apos;d pay <em>in total</em></h2>
          <p className={s.sub}>For a renter who inspects and then accepts the home. Figures come from our current settings.</p>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">Rent a year</th>
                  <th scope="col">Service fee rule</th>
                  <th scope="col">Paid as deposit</th>
                  <th scope="col">Paid on acceptance</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {examples.map((rent) => {
                  const x = feesFor(rent, f);
                  return (
                    <tr key={rent}>
                      <td className={`${s.num} ${s.strong}`}>{naira(rent)}</td>
                      <td>
                        {x.flat
                          ? `Under ${naira(f.lowRent)}: the deposit is the fee`
                          : `${f.feePercent}% = ${naira(x.serviceFee)}${x.serviceFee < f.deposit ? ` (below the deposit, so the deposit applies)` : ""}`}
                      </td>
                      <td className={s.num}>{naira(x.atViewing)}</td>
                      <td className={s.num}>{x.onAcceptance ? naira(x.onAcceptance) : "Nothing"}</td>
                      <td className={`${s.num} ${s.strong}`}>{naira(x.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={s.note}>The rent itself, and any caution fee or agreement fee the landlord charges, is agreed and paid directly between you and the landlord.</p>
        </div>
      </section>

      <section id="posters" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.prose}`}>
          <div className={s.kicker}>For posters</div>
          <h2 className={`${s.h2} ${s.serif}`}>What posters pay, and <em>earn</em></h2>
          <h3>The commitment fee: {naira(f.commitment)}, non-refundable</h3>
          <p>
            A one-time {naira(f.commitment)} for each listing, paid before it goes to review. It keeps fake and careless
            listings out.
          </p>
          <div className={`${s.callout} ${s.calloutWarn}`}>
            <strong>The commitment fee is non-refundable once paid.</strong>
            That includes a listing that&apos;s later rejected, that you remove, or that we take down for breaking the Community Guidelines.
          </div>
          <h3>The poster incentive: {naira(f.incentive)}</h3>
          <p>
            When a renter you showed round accepts your place, you earn a flat {naira(f.incentive)}, paid from the service
            fee (never more than the fee collected). It&apos;s held until the renter confirms in the app that you:
          </p>
          <ul>
            <li>introduced them to the landlord, or gave them the landlord&apos;s contact, and</li>
            <li>were reachable for the first handover.</li>
          </ul>
          <p>
            Then it&apos;s paid into your GoodNeighbour wallet, ready to withdraw. If a renter won&apos;t confirm without a
            good reason, you can appeal and our team will review it. We may withhold or reverse it if the handover
            steps weren&apos;t done.
          </p>
        </div>
      </section>

      <section id="wallet" className={s.section}>
        <div className={`${s.wrap} ${s.prose}`}>
          <div className={s.kicker}>Your wallet</div>
          <h2 className={`${s.h2} ${s.serif}`}>Balances, credit and <em>withdrawals</em></h2>
          <p>Your wallet shows your money in a few places:</p>
          <ul>
            <li><strong>Withdrawable:</strong> money you funded and refunds. You can spend it or withdraw it.</li>
            <li><strong>Reusable credit:</strong> a deposit released after you declined without a valid reason. Use it on other listings; it can&apos;t be withdrawn. Credit left unused for {LEGAL_FIGURES.unusedCreditRefundDays} days is refunded to your withdrawable balance.</li>
            <li><strong>Held:</strong> your deposit while it backs open applications. Not spendable, but it isn&apos;t gone: it comes back as a refund, credit, or counts toward a fee.</li>
          </ul>
          <h3>Withdrawals</h3>
          <p>{LEGAL_FIGURES.withdrawalSummary} A minimum amount applies, shown in the app. If a withdrawal fails, the money returns to your withdrawable balance.</p>
          <h3>Payment problems</h3>
          <p>
            If you paid but your wallet wasn&apos;t credited, <Link href={SITE_LINKS.contact}>contact support</Link> with your
            Paystack reference from the receipt. We check it with Paystack and credit it if it went through.
          </p>
        </div>
      </section>

      <section id="faq" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.narrow}`}>
          <div className={s.kicker}>Questions</div>
          <h2 className={`${s.h2} ${s.serif}`}>Fee questions</h2>
          <div className={s.faq}>
            <Faq q="Is the viewing deposit a fee?">
              <p>No. It&apos;s held while you inspect. It&apos;s refunded, kept as reusable credit, or counted toward the service fee, depending on how your applications end.</p>
            </Faq>
            <Faq q="Do I pay the service fee if I don't take the home?">
              <p>No. The service fee is only charged when you accept a home.</p>
            </Faq>
            <Faq q="Why is my total more than the percentage?">
              <p>The {deposit} deposit is spent in full on the home you take. For rents under {naira(breakEven)}, {f.feePercent}% of the rent is less than {deposit}, so the deposit sets the total.</p>
            </Faq>
            <Faq q="Can posters get the commitment fee back?">
              <p>No. The {naira(f.commitment)} commitment fee is non-refundable once paid.</p>
            </Faq>
            <Faq q="Who do I pay the rent to?">
              <p>Your landlord, directly. GoodNeighbour never collects rent.</p>
            </Faq>
            <Faq q="Where are the full rules?">
              <p>
                In the <Link href={SITE_LINKS.refund} className={s.link}>Refund &amp; Deposit Policy</Link> and the{" "}
                <Link href={SITE_LINKS.terms} className={s.link}>Terms of Service</Link>.
              </p>
            </Faq>
          </div>
        </div>
      </section>

      <div className={s.wrap} style={{ marginTop: 72 }}>
        <div className={s.cta}>
          <h2 className={`${s.ctaH} ${s.serif}`}>
            See a home properly <em>before you pay more.</em>
          </h2>
          <div className={s.btnRow}>
            <Link href={SITE_LINKS.browse} className={s.btnLime}>Browse homes</Link>
            <Link href={SITE_LINKS.how} className={s.btnGhost}>How it works</Link>
          </div>
        </div>
      </div>
    </SitePage>
  );
}
