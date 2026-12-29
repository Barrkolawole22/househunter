import Link from "next/link";
import { LegalPage, LegalSection, LegalList } from "@/components/legal/LegalPage";
import { LEGAL_COMPANY, LEGAL_FIGURES } from "@/lib/legal-config";

export const metadata = { title: "Terms of Service — GoodNeighbour" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      currentHref="/terms"
      intro="These terms explain how GoodNeighbour works and what we expect from everyone who uses it. Please read them before creating an account, applying to a listing, or posting a place."
    >
      <LegalSection heading="1. About GoodNeighbour">
        <p>
          GoodNeighbour is an online marketplace operated by {LEGAL_COMPANY.name} ({LEGAL_COMPANY.address}). It helps
          people looking for a home (&quot;customers&quot;) connect with people who are moving out of a property
          (&quot;posters&quot;) and can introduce them to it.
        </p>
        <p>
          GoodNeighbour is not a landlord, an estate agent, or a party to any tenancy agreement. A tenancy is agreed
          directly between the renter and the landlord. We do not guarantee that any listing is accurate, available or
          suitable for you.
        </p>
        <p>
          These terms, our Privacy Policy and our Refund &amp; Deposit Policy together form your agreement with us.
        </p>
      </LegalSection>

      <LegalSection heading="2. Your account">
        <LegalList
          items={[
            "You must be at least 18 years old.",
            "The information you give us must be accurate and kept up to date.",
            "Each phone number and email address can be linked to one account only. We verify your phone number with a one-time code. You can browse without it, but you must verify it before adding money, applying or posting.",
            "You can sign up with email and password or with your Google account.",
            "You are responsible for keeping your login secure and for activity on your account. Tell us straight away if you think someone else has access.",
            "One account can do everything: browse, apply, book inspections and post a listing.",
          ]}
        />
      </LegalSection>

      <LegalSection heading="3. Identity verification">
        <p>
          Some features, including posting a listing, may require identity verification using your National
          Identification Number (NIN) and a selfie. These are sent to our identity verification provider to confirm
          they match. We keep the result of the check and a one-way hash of your NIN, not the number in readable form.
        </p>
        <p>
          A verification badge shows that a check was passed. It is not a guarantee of anyone&apos;s conduct or
          honesty.
        </p>
      </LegalSection>

      <LegalSection heading="4. Posting a listing">
        <p>If you post a place, you confirm and agree that:</p>
        <LegalList
          items={[
            "you currently live at the property or are otherwise entitled to list it, and you can introduce the next tenant to the landlord;",
            "your photos, video, tenancy documents, address and description are accurate, current and show the real property, and you have disclosed any material defects;",
            `you will pay a one-time commitment fee (currently ${LEGAL_FIGURES.commitmentFee}), which is non-refundable once paid;`,
            "listings are reviewed before they go live, and we may reject, remove or suspend any listing;",
            "you will keep your inspection dates up to date and attend the inspections that are booked. Repeatedly rescheduling or missing inspections can lead to your listing being deactivated;",
            "you will keep your move-out date accurate and tell us immediately if it changes.",
          ]}
        />
        <p>
          After a renter accepts your place you agree to provide the landlord&apos;s contact (or personally introduce
          the renter), be reachable to support the first handover, and keep your move-out date accurate. The poster
          incentive ({LEGAL_FIGURES.posterIncentive}) is held until the renter confirms in the app that this has been
          done. We may withhold or reverse it if these responsibilities are not met or the information you
          gave was false.
        </p>
      </LegalSection>

      <LegalSection heading="5. Applying and inspecting a place">
        <LegalList
          items={[
            `A viewing deposit (currently ${LEGAL_FIGURES.viewingDeposit}) unlocks viewing access and is committed when you apply. What happens to it is set out in the Refund & Deposit Policy.`,
            "You choose an inspection time from the poster's available dates. Both sides are expected to attend on time.",
            "Contact details and in-app chat for a listing become available once an inspection is scheduled.",
            "Do not rely on a listing alone. Check the property and the address when you inspect it.",
            "If something was not disclosed in the listing, or the address does not match the map, record it with clear photos or video and your reason before you leave. Without documented evidence you may not be able to recover your deposit.",
            "After an inspection, both sides are asked to complete a short checklist and may leave an optional rating.",
          ]}
        />
      </LegalSection>

      <LegalSection heading="6. Fees and payments">
        <LegalList
          items={[
            "The GoodNeighbour service fee for each listing is shown on the listing before you apply. If you accept a place, your viewing deposit counts toward it, and any balance is paid separately.",
            "Card and bank payments are processed by our payment provider, Paystack. We do not store your card details.",
            "Your wallet balance is a record of money you have paid to GoodNeighbour to use on the platform. It is not a bank account and does not earn interest.",
            "You must link a Nigerian bank account in your own name before adding money to your wallet. Withdrawals and refunds are paid to it.",
            `You can request a withdrawal of your withdrawable balance in the app. ${LEGAL_FIGURES.withdrawalSummary} We may delay or decline a withdrawal where needed to prevent fraud, complete verification, or comply with the law.`,
          ]}
        />
      </LegalSection>

      <LegalSection heading="7. Staying on the platform">
        <p>
          Use GoodNeighbour to arrange inspections, communicate and pay. You must not use another user&apos;s contact
          details to avoid our fees, to take payments outside the platform, or to harass them. Doing so breaks these
          terms and the <Link href="/community-guidelines">Community Guidelines</Link>, and can lead to suspension or closure under section 11.
        </p>
        <p>
          We may read messages where a message is reported or flagged for abuse, or where we need to resolve a dispute
          or protect someone&apos;s safety.
        </p>
      </LegalSection>

      <LegalSection heading="8. Rules of conduct">
        <p>
          Our <Link href="/community-guidelines">Community Guidelines</Link> form part of these terms and set out the
          rules in more detail. In particular, you must not:
        </p>
        <LegalList
          items={[
            "post false, misleading or duplicate listings, or list a place you have no right to list;",
            "impersonate another person or business, or provide false identity details;",
            "ask for or take payment outside GoodNeighbour for a viewing, deposit or fee;",
            "harass, threaten or discriminate against anyone;",
            "upload unlawful content or content that infringes someone else's rights;",
            "scrape, overload, probe or interfere with the service;",
            "create new accounts to avoid a suspension or a block;",
            "misuse the report and block tools.",
          ]}
        />
        <p>
          You can report a listing or a user, and block a user, from the listing page. Blocked users cannot see each
          other&apos;s listings or apply to each other.
        </p>
      </LegalSection>

      <LegalSection heading="9. Ratings and feedback">
        <p>
          Ratings and feedback must be honest and based on your own experience. We may remove content that is abusive,
          false or irrelevant.
        </p>
      </LegalSection>

      <LegalSection heading="10. Disputes">
        <p>
          If something goes wrong, first try to resolve it with the other person in the in-app chat. If that does not
          work, <Link href="/contact">contact support</Link>{" "}or use the &quot;Escalate to support&quot; link in any inspection email.
        </p>
        <p>
          Claims about a viewing deposit are reviewed by our team under the Refund &amp; Deposit Policy. A deposit under
          claim stays held until we decide. As between you and GoodNeighbour, our decision on platform funds is final,
          without affecting any rights you have under the law.
        </p>
      </LegalSection>

      <LegalSection heading="11. Suspension, closing your account and deleting it">
        <p>
          <strong>
            We only suspend or close an account for a breach of these terms or of our{" "}
            <Link href="/community-guidelines">Community Guidelines</Link>.
          </strong>{" "}
          We do not close accounts for asking for a refund, making a complaint or disagreeing with a decision.
        </p>
        <LegalList
          items={[
            "Depending on how serious the breach is and whether it has happened before, we may warn you, ask for changes to or remove a listing, hold a payment while we look into it, suspend the account, or close it. Fraud, impersonation, threats, violence and discrimination can lead straight to suspension or closure.",
            "We tell you which rule we believe was broken, unless that would put someone at risk, help a fraud, or break the law.",
            "If your account is closed, money that is yours (your withdrawable balance, refunds owed and deposits held on open applications) is still paid out to your linked bank account, unless the law or an open fraud investigation prevents it. Reusable credit cannot be withdrawn and is lost when the account is closed. The commitment fee is non-refundable in every case.",
            "You can appeal through the contact support page. Someone who was not involved in the original decision will review it.",
          ]}
        />
        <p>
          You can delete your account from your profile. When you do:
        </p>
        <LegalList
          items={[
            "your open applications are cancelled, and your withdrawable balance and held deposits are queued to be paid to your linked bank account after our team checks it. The usual minimum withdrawal does not apply;",
            <strong key="credit">any reusable credit is lost and is not paid out;</strong>,
            "your personal details are removed from the account, but we keep transaction and audit records, including the bank details of a refund, because other users' records and our financial reporting depend on them.",
          ]}
        />
        <p>
          You cannot delete your account while you have an active listing, a claim still being decided, a poster
          payment still pending, or money owed to you with no linked bank account. Resolve those first.
        </p>
      </LegalSection>

      <LegalSection heading="12. Your content">
        <p>
          You keep ownership of what you upload (photos, video, documents, text). You give GoodNeighbour a non-exclusive
          licence to host, display and process it so we can run the service, including showing your listing to other
          users. GoodNeighbour and its branding belong to us.
        </p>
      </LegalSection>

      <LegalSection heading="13. Our responsibility">
        <p>
          GoodNeighbour is provided on an &quot;as is&quot; basis to the extent the law allows. We are not responsible for
          the acts of users or landlords, the accuracy of a listing, or how a tenancy turns out. Nothing in these terms
          excludes liability that cannot be excluded under Nigerian law.
        </p>
        <p>To the extent the law allows, our total liability to you for any claim arising from GoodNeighbour is limited to the fees you paid us in the 12 months before the claim. We are not liable for indirect or consequential losses, such as loss of profit or opportunity.</p>
      </LegalSection>

      <LegalSection heading="14. Changes to these terms">
        <p>
          We may update these terms. If a change is significant we will tell you in the app or by email. Using
          GoodNeighbour after a change means you accept it.
        </p>
      </LegalSection>

      <LegalSection heading="15. Governing law">
        <p>
          These terms are governed by the laws of the Federal Republic of Nigeria, and the courts of{" "}
          {LEGAL_COMPANY.courtsState} have jurisdiction, subject to any rights you have that cannot be limited by
          contract. Before starting court action, please contact us through the contact support page. We will try to resolve the matter within 30 days.
        </p>
      </LegalSection>

      <LegalSection heading="16. Contact us">
        <p>
          {LEGAL_COMPANY.name}, {LEGAL_COMPANY.address}. For help with your account, a payment or a listing, use the{" "}
          <Link href="/contact">contact support page</Link>; it opens a ticket our team answers in the app and by email.
          For data-protection requests, email {LEGAL_COMPANY.privacyEmail}.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
