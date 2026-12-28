import Link from "next/link";
import type { Metadata } from "next";
import { SitePage, SITE_LINKS } from "@/components/site/SiteChrome";
import s from "@/components/site/site.module.css";
import { LEGAL_COMPANY } from "@/lib/legal-config";
import { getSiteFigures, naira } from "@/lib/site-figures";

export const metadata: Metadata = {
  title: "Community Guidelines | GoodNeighbour",
  description:
    "The rules everyone on GoodNeighbour agrees to: honest listings, fair and respectful conduct, staying on the platform, and how we enforce them.",
};

const SECTIONS = [
  ["honest", "Honest listings"],
  ["right", "Only post a home you can show"],
  ["platform", "Keep it on GoodNeighbour"],
  ["inspections", "Inspections"],
  ["respect", "Respect and fair treatment"],
  ["prohibited", "Listings we don't allow"],
  ["fraud", "Fraud, impersonation and scams"],
  ["accounts", "One person, one account"],
  ["privacy", "Privacy"],
  ["reviews", "Reports and confirmations"],
  ["enforcement", "How we enforce these guidelines"],
  ["appeals", "Appeals"],
] as const;

export default async function CommunityGuidelinesPage() {
  const f = await getSiteFigures();
  return (
    <SitePage active="guidelines">
      <section className={s.hero}>
        <div className={s.wrap}>
          <div className={s.eyebrow}>Community Guidelines</div>
          <h1 className={`${s.h1} ${s.serif}`}>
            House rules for <em>finding a house.</em>
          </h1>
          <p className={s.lead}>
            GoodNeighbour works because renters can trust what they see and posters can trust who turns up. These
            guidelines apply to everyone: renters, posters and our own team. Together with the{" "}
            <Link href={SITE_LINKS.terms} className={s.link}>Terms of Service</Link>, they are the{" "}
            <strong>only</strong> grounds on which we suspend or close an account.
          </p>
        </div>
      </section>

      <section className={s.section}>
        <div className={`${s.wrap} ${s.policy}`}>
          <nav aria-label="Contents" className={s.toc}>
            <div className={s.kicker}>Contents</div>
            <ol>
              {SECTIONS.map(([id, label]) => (
                <li key={id}><a href={`#${id}`}>{label}</a></li>
              ))}
            </ol>
          </nav>

          <div className={s.prose}>
            <h2 id="honest">1. Honest listings</h2>
            <ul>
              <li>Photos must be recent, of the actual home, and show it as it is now. No stock images, other people&apos;s photos, or edits that hide damage.</li>
              <li>The rent, bedrooms, area, facilities and move-out date must be accurate. If something changes, update the listing.</li>
              <li>Disclose anything a reasonable renter would want to know: flooding, ongoing repairs, shared facilities, restrictions the landlord has told you about, extra charges the landlord collects.</li>
              <li>The location (GPS pin or state and area) must be the real location of the home.</li>
              <li>Don&apos;t post the same home more than once, or keep a listing up after the place is taken.</li>
            </ul>

            <h2 id="right">2. Only post a home you can show</h2>
            <ul>
              <li>You must be the current occupant of the home you post, or have the occupant&apos;s clear permission.</li>
              <li>Record the live photos and video yourself, at the home. Faking your location, or filming a screen or printed picture, gets the listing removed and can close your account.</li>
              <li>Be ready to let renters inspect at the times you list, and to introduce the renter you&apos;ve chosen to the landlord.</li>
              <li>Upload a genuine tenancy document when asked. It&apos;s only seen by our team.</li>
              <li>We may contact your landlord to confirm the home is coming up. Don&apos;t post a place your landlord has told you can&apos;t be re-let.</li>
            </ul>

            <h2 id="platform">3. Keep it on GoodNeighbour</h2>
            <p>Chat, bookings and payments stay on GoodNeighbour until the handover. This is what lets us protect deposits and settle disputes.</p>
            <ul>
              <li>Don&apos;t ask for, offer, or accept payment for viewings, &ldquo;inspection fees&rdquo; or &ldquo;agency fees&rdquo; outside the app.</li>
              <li>Don&apos;t share contact details in listings or chat to move the deal off the platform before the inspection.</li>
              <li>Don&apos;t arrange the tenancy directly with someone you met through GoodNeighbour to avoid the service fee. A deposit can be forfeited for this.</li>
              <li>Rent and any landlord charges are paid to the landlord directly after the handover, never to the poster or anyone claiming to be from GoodNeighbour.</li>
            </ul>

            <h2 id="inspections">4. Inspections</h2>
            <ul>
              <li>Turn up at the time you booked or offered. If you can&apos;t, tell the other person and cancel in the app as early as you can.</li>
              <li>Posters who can&apos;t attend a booked inspection must report it in the app so the renter is refunded. Repeatedly missing inspections can get a listing removed.</li>
              <li>Renters: inspect respectfully, don&apos;t bring a crowd, and don&apos;t take photos of the occupant&apos;s belongings or personal documents beyond what you need to document a problem.</li>
              <li>Report honestly afterwards. Only claim a valid reason you can support with photos or video.</li>
              <li>Leave immediately if you feel unsafe, and tell us.</li>
            </ul>

            <h2 id="respect">5. Respect and fair treatment</h2>
            <ul>
              <li>Be courteous in chat and in person. No insults, threats, harassment or unwanted advances.</li>
              <li>
                Don&apos;t refuse, rank or treat people differently because of their tribe, ethnicity, religion, sex,
                disability, marital status or where they come from. If a landlord has a lawful requirement, state it plainly in the listing.
              </li>
              <li>No hate speech or sexual content anywhere on GoodNeighbour, including photos and profile details.</li>
              <li>Treat our support team with the same respect. We can stop a conversation that becomes abusive.</li>
            </ul>

            <h2 id="prohibited">6. Listings we don&apos;t allow</h2>
            <ul>
              <li>Homes that aren&apos;t actually available, or that you have no right to show.</li>
              <li>Short-let, hotel or hourly lets; land, shops or offices (GoodNeighbour is for residential rent).</li>
              <li>Properties under a court order, demolition notice, or dispute you know about.</li>
              <li>Anything illegal, unsafe to live in, or promoting illegal activity.</li>
              <li>&ldquo;Listings&rdquo; that are really adverts for an agent, a service or another website.</li>
            </ul>

            <h2 id="fraud">7. Fraud, impersonation and scams</h2>
            <ul>
              <li>Don&apos;t pretend to be someone else, a landlord you aren&apos;t, or a member of GoodNeighbour staff.</li>
              <li>Don&apos;t use someone else&apos;s NIN, phone number, card or account.</li>
              <li>Don&apos;t fake documents, payment receipts, confirmations or reports.</li>
              <li>Don&apos;t try to get a deposit back, or an incentive paid, by misleading us.</li>
              <li>Don&apos;t abuse refunds, chargebacks or promotions, or try to break or overload the platform.</li>
            </ul>
            <div className={`${s.callout} ${s.calloutDanger}`}>
              <strong>Our staff will never ask for your password, a one-time code, or a payment outside the app.</strong>
              If anyone does, stop and report it through <Link href={SITE_LINKS.contact} className={s.link}>Contact support</Link>.
            </div>

            <h2 id="accounts">8. One person, one account</h2>
            <ul>
              <li>Use your real name and keep your phone number and email current.</li>
              <li>One account per person. Don&apos;t open new accounts to get around a suspension, a forfeited deposit or a removed listing.</li>
              <li>Keep your login to yourself. You&apos;re responsible for what happens on your account.</li>
              <li>You must be 18 or older.</li>
            </ul>

            <h2 id="privacy">9. Privacy</h2>
            <ul>
              <li>Use other people&apos;s contact details only to arrange the inspection and handover on GoodNeighbour.</li>
              <li>Don&apos;t share another user&apos;s details, chat messages, documents or photos of them without their permission.</li>
              <li>Don&apos;t photograph or post the occupant&apos;s belongings, children or documents.</li>
              <li>See our <Link href={SITE_LINKS.privacy} className={s.link}>Privacy Policy</Link> for how we handle your data.</li>
            </ul>

            <h2 id="reviews">10. Reports and confirmations</h2>
            <ul>
              <li>Use the Report button on a listing or profile when something breaks these guidelines. Our team reviews every report.</li>
              <li>Don&apos;t make false or retaliatory reports.</li>
              <li>Renters: confirm the landlord introduction and handover honestly. Posters rely on these confirmations to be paid, and can appeal an unfair refusal.</li>
            </ul>

            <h2 id="enforcement">11. How we enforce these guidelines</h2>
            <p>
              We look at what happened, how serious it was, whether it was deliberate, and whether it has happened before.
              Depending on that, we may:
            </p>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr><th scope="col">Step</th><th scope="col">What it means</th><th scope="col">Typical reasons</th></tr>
                </thead>
                <tbody>
                  <tr><td className={s.strong}>Warning</td><td>A message explaining what went wrong and what to change.</td><td>A first, minor issue: an outdated photo, a missed inspection with notice.</td></tr>
                  <tr><td className={s.strong}>Listing changes or removal</td><td>We ask for changes, pause or take down a listing. Renters waiting on it are refunded.</td><td>Inaccurate details, an unavailable home, repeated no-shows.</td></tr>
                  <tr><td className={s.strong}>Holding payments</td><td>An incentive or withdrawal is held while we look into it.</td><td>A disputed handover, suspected fraud.</td></tr>
                  <tr><td className={s.strong}>Suspension</td><td>You can&apos;t sign in or use GoodNeighbour for a period, or until the issue is resolved.</td><td>Serious or repeated breaches, moving deals off the platform, abuse.</td></tr>
                  <tr><td className={s.strong}>Account closure</td><td>The account is closed permanently.</td><td>Fraud, impersonation, threats or violence, discrimination, or serious breaches after a suspension.</td></tr>
                </tbody>
              </table>
            </div>
            <div className={s.callout}>
              <strong>We only suspend or close accounts for breaking these Community Guidelines or our Terms of Service.</strong>
              We don&apos;t close accounts for asking for refunds, making honest complaints, or disagreeing with a decision.
              When we act, we tell you which rule was broken, unless doing so would put someone at risk or help a fraud.
              Money that is yours (your withdrawable balance and refunds owed) is still paid out after a closure, unless the law
              or an open fraud investigation prevents it. The {naira(f.commitment)} commitment fee is non-refundable in every case.
            </div>
            <p>
              Serious cases can skip steps: fraud, threats or violence lead straight to suspension or closure. Where we
              suspect a crime, we may share information with the police or other authorities as the law allows.
            </p>

            <h2 id="appeals">12. Appeals</h2>
            <p>
              If you think we got it wrong, <Link href={SITE_LINKS.contact} className={s.link}>contact support</Link>{" "}and choose
              &ldquo;Account &amp; verification&rdquo;. Tell us what happened and attach anything that helps. Someone who wasn&apos;t
              involved in the original decision will review it and reply. A suspended account can still use the contact form.
            </p>
            <p className={s.note}>
              These guidelines are part of our <Link href={SITE_LINKS.terms} className={s.link}>Terms of Service</Link>. We may update
              them; if a change is significant, we&apos;ll tell you before it applies. {LEGAL_COMPANY.name}.
            </p>
          </div>
        </div>
      </section>
    </SitePage>
  );
}
