import Link from "next/link";
import { LegalPage, LegalSection, LegalList } from "@/components/legal/LegalPage";
import { LEGAL_FIGURES } from "@/lib/legal-config";

export const metadata = { title: "Refund & Deposit Policy — GoodNeighbour" };

export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="Refund & Deposit Policy"
      currentHref="/refund-policy"
      intro="This policy explains what the viewing deposit is, where it goes in each situation, and how refunds and withdrawals work. It is part of our Terms of Service."
    >
      <LegalSection heading="1. The viewing deposit">
        <LegalList
          items={[
            `The viewing deposit is a flat ${LEGAL_FIGURES.viewingDeposit}, the same for every listing.`,
            "It is taken from your wallet once, when you first apply, and then held. The same deposit covers every listing you apply to while it is held: applying to more listings, or messaging more posters, does not take it again.",
            "Held money cannot be withdrawn and does not show in your usable balance, but you can see it on your profile and in your transaction history.",
            "If you accept a house, the deposit counts toward the service fee. The balance, if any, is paid separately.",
          ]}
        />
      </LegalSection>

      <LegalSection heading="2. Where your deposit goes">
        <p>
          The deposit moves only when the last of your open applications ends. While any application is still open,
          the deposit stays held for it, whatever happens to the others. When the last one ends, the deposit goes to
          one of the places below, depending on how that application ended.
        </p>
        <p>
          <strong>Refunded to your balance (you can withdraw it)</strong>
        </p>
        <LegalList
          items={[
            "the poster tells us they cannot attend the inspection you booked, while your deposit is still held (the time slot is also reopened);",
            "another applicant is accepted for the listing;",
            "our team approves a claim that you had a valid, documented reason not to proceed (see section 5);",
            "the listing turns out to be unavailable through no fault of yours.",
          ]}
        />
        <p>
          <strong>Becomes reusable credit (you can use it on other listings, but not withdraw it)</strong>
        </p>
        <LegalList
          items={[
            "you inspect the place and decide not to proceed without a valid, documented reason;",
            "our team denies a claim you made;",
            `no decision is recorded within ${LEGAL_FIGURES.autoReleaseHours} hours after your inspection time — we release the deposit to you as reusable credit so it is not stuck;`,
            "the deposit is forfeited under these rules.",
          ]}
        />
        <p>
          <strong>Applied to the service fee</strong>
        </p>
        <LegalList items={["you accept a house."]} />
      </LegalSection>

      <LegalSection heading="3. Money under a claim stays held">
        <p>
          While a claim is open, the deposit stays <strong>held</strong>: it is not refunded and it is not turned into
          reusable credit. It only moves when our team decides — refunded if the claim is approved, or released as
          reusable credit if it is denied. If a decision takes longer than our {LEGAL_FIGURES.disputeReviewHours}-hour
          target, we escalate it internally; we never release or convert the deposit automatically because of delay.
        </p>
      </LegalSection>

      <LegalSection heading="4. Unused credit">
        <p>
          Reusable credit that stays unused for {LEGAL_FIGURES.unusedCreditRefundDays} days is refunded to your
          withdrawable balance.
        </p>
      </LegalSection>

      <LegalSection heading="5. Valid, documented reasons">
        <p>A reason is valid when it is something you could not have known from the listing, for example:</p>
        <LegalList
          items={[
            "the address does not match the location shown on the listing;",
            "the property is materially different from the listing, or has a significant issue that was not disclosed;",
            "the poster does not show up for a booked inspection.",
          ]}
        />
        <p>
          Document it before you leave: take clear photos or a short video and write down your reason. If the address
          did not match, at least one photo or video is required. You submit this in the post-inspection checklist in
          the app. Our team aims to decide claims within {LEGAL_FIGURES.disputeReviewHours} hours.
        </p>
      </LegalSection>

      <LegalSection heading="6. Withdrawals">
        <LegalList
          items={[
            "Only your withdrawable balance can be withdrawn. Reusable credit cannot.",
            "Withdrawals are paid to the bank account linked on your profile. You must link one before adding money.",
            "Request a withdrawal from your profile. " + LEGAL_FIGURES.withdrawalSummary,
            "We may delay or decline a withdrawal to prevent fraud, finish verification or comply with the law. If a withdrawal fails, the money returns to your withdrawable balance.",
          ]}
        />
      </LegalSection>

      <LegalSection heading="7. If your account is deleted or closed">
        <LegalList
          items={[
            "Open applications are cancelled. Your withdrawable balance and held deposits are paid to your linked bank account after our team checks them, with no minimum amount.",
            <strong key="credit">Reusable credit is lost and is not paid out. Use it before you delete your account.</strong>,
          ]}
        />
      </LegalSection>

      <LegalSection heading="8. Posters">
        <LegalList
          items={[
            `The one-time commitment fee for posting (currently ${LEGAL_FIGURES.commitmentFee}) is non-refundable once paid, including if a listing is later rejected or removed.`,
            `The poster incentive is ${LEGAL_FIGURES.posterIncentive}. It is held until the renter confirms in the app that the handover steps were completed, and we may withhold or reverse it if they were not.`,
          ]}
        />
      </LegalSection>

      <LegalSection heading="9. Payment problems">
        <p>
          If a payment goes through but your wallet is not credited, <Link href="/contact" className="font-semibold text-primary">contact support</Link> with your payment reference. We do
          not credit payments that did not complete.
        </p>
      </LegalSection>

      <LegalSection heading="10. Questions">
        <p>
          Use the{" "}
          <Link href="/contact" className="font-semibold text-primary">
            contact support page
          </Link>
          . It opens a ticket, and our team replies in the app and by email. Fees are explained in full on the{" "}
          <Link href="/fees" className="font-semibold text-primary">
            Fees page
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
