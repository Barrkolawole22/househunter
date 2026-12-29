import { LegalPage, LegalSection, LegalList } from "@/components/legal/LegalPage";
import { LEGAL_COMPANY, LEGAL_FIGURES } from "@/lib/legal-config";

export const metadata = { title: "Privacy Policy — GoodNeighbour" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      currentHref="/privacy"
      intro="This policy explains what personal information GoodNeighbour collects, why, who we share it with, and the choices and rights you have under the Nigeria Data Protection Act, 2023."
    >
      <LegalSection heading="1. Who we are">
        <p>
          {LEGAL_COMPANY.name} ({LEGAL_COMPANY.address}) is the data controller for the personal information described
          here. For privacy questions or to exercise your rights, email {LEGAL_COMPANY.privacyEmail}.
        </p>
      </LegalSection>

      <LegalSection heading="2. What we collect">
        <p>
          <strong>Account details:</strong> your name, email address, phone number and a securely hashed password. If you
          sign in with Google we receive your name, email address, profile picture and Google account ID from Google.
        </p>
        <p>
          <strong>Profile details:</strong> an optional profile photo and social media handles you choose to add.
        </p>
        <p>
          <strong>Identity verification:</strong> if you verify your identity, your NIN and a selfie are sent to our
          identity verification provider. We keep the outcome of the check, the name it matched, a reference and a
          one-way hash of your NIN (not the number itself).
        </p>
        <p>
          <strong>Listing information (if you post):</strong> photos, video, the property address and map location,
          tenancy documents, your move-out date and inspection availability.
        </p>
        <p>
          <strong>Capture location (if you post):</strong> each photo and video taken with the in-app camera is recorded
          with the latitude, longitude, accuracy and time at which you took it. We use this only to check that the listing
          was recorded at the property. Our staff see these records; renters don&apos;t. The property&apos;s own map pin is
          still shown to renters who have paid the viewing deposit.
        </p>
        <p>
          <strong>Activity on GoodNeighbour:</strong> listings you save, applications and bookings, in-app messages,
          inspection checklists, ratings, reports, support tickets and notifications.
        </p>
        <p>
          <strong>Payments:</strong> wallet transactions and payment references. Card details are handled by Paystack and
          are not stored by us. If you link a bank account for withdrawals and refunds, we keep the bank, account number and account name, and Paystack checks the name.
        </p>
        <p>
          <strong>Consent records:</strong> when you confirmed you are 18 or older and when you accepted deposit and
          posting terms.
        </p>
        <p>
          <strong>Technical data:</strong> your IP address and basic request information (used for security and abuse
          prevention), and a sign-in token stored in your browser so you stay logged in.
        </p>
      </LegalSection>

      <LegalSection heading="3. Why we use it">
        <LegalList
          items={[
            "to create and secure your account and verify your phone number;",
            "to run the marketplace: show listings, schedule inspections, enable chat, and handle deposits, refunds and withdrawals;",
            "to verify identity and help prevent fraud, fake listings and abuse;",
            "to send you service messages by email, SMS and in the app, such as one-time codes, inspection confirmations, reminders and message alerts;",
            "to resolve disputes, answer support requests and enforce our terms;",
            "to meet legal and financial record-keeping obligations;",
            "to improve and keep the service reliable and safe.",
          ]}
        />
        <p>
          Our legal bases are: performing our contract with you, your consent (for example for identity verification),
          our legitimate interests in running a safe marketplace, and legal obligations.
        </p>
      </LegalSection>

      <LegalSection heading="4. Who sees your information">
        <p>
          <strong>Other users.</strong> A poster&apos;s name, verification status, rating and listing details are visible to
          registered users. A poster&apos;s contact details and your in-app chat with them become available only once an
          inspection is scheduled. Posters see an applicant&apos;s name, verification level and rating, but not their
          phone number or email.
        </p>
        <p>
          <strong>Service providers</strong> that process data for us:
        </p>
        <LegalList
          items={[
            "Paystack — payment processing;",
            "Termii — sending one-time codes by SMS;",
            "our email delivery provider — sending service emails;",
            "Google — Sign in with Google and Google Maps for locations;",
            "Cloudflare — hosting and streaming listing videos;",
            "our identity verification provider (currently Youverify) — NIN and selfie checks.",
          ]}
        />
        <p>
          <strong>Authorities.</strong> We may disclose information where the law requires it or to protect people from
          harm or fraud. We do not sell your personal information.
        </p>
      </LegalSection>

      <LegalSection heading="5. Transfers outside Nigeria">
        <p>
          Some of our providers process data outside Nigeria. Where that happens we take steps to make sure your
          information stays protected as the Nigeria Data Protection Act requires.
        </p>
      </LegalSection>

      <LegalSection heading="6. How long we keep it">
        <p>
          We keep your information while your account is active. If you delete your account we remove your personal
          details from it, but we keep transaction and audit records (which other users&apos; records and our financial
          reporting depend on) for as long as the law and our legitimate record-keeping need. One-time codes expire
          shortly after they are issued.
        </p>
        <LegalList
          items={[
            `Server and access logs are kept for ${LEGAL_FIGURES.logRetentionDays} days.`,
            `Security and audit records (sign-in security events, admin actions, disputes and payments) are kept for at least ${LEGAL_FIGURES.auditRetentionMonths} months.`,
            `Database backups are kept daily for ${LEGAL_FIGURES.backupDailyDays} days, then one per month for ${LEGAL_FIGURES.backupMonthlyMonths} months. Details you asked us to delete may remain in a backup until that backup expires.`,
          ]}
        />
      </LegalSection>

      <LegalSection heading="7. Your rights">
        <p>Under the Nigeria Data Protection Act you can:</p>
        <LegalList
          items={[
            "ask for a copy of your data — use Profile → Download my data;",
            "correct inaccurate details — use Profile → Edit;",
            "ask us to delete your account — use Profile → Delete account (money owed to you is paid to your linked bank account; it is blocked while you have an active listing, an undecided claim or a pending poster payment);",
            "receive your data in a portable format;",
            "object to certain uses of your data or withdraw consent you gave (withdrawing consent does not affect what we did before);",
            "complain to the Nigeria Data Protection Commission (NDPC) if you think your rights have been breached.",
          ]}
        />
        <p>You can also email {LEGAL_COMPANY.privacyEmail} and we will respond within a reasonable time.</p>
      </LegalSection>

      <LegalSection heading="8. Security">
        <p>
          We protect your information with encryption in transit, hashed passwords, rate limiting, temporary account
          lockout after repeated failed logins, and the option to log out of all devices. No system is perfectly secure.
          If a breach is likely to put you at risk we will notify you and the NDPC as the law requires.
        </p>
      </LegalSection>

      <LegalSection heading="9. Children">
        <p>GoodNeighbour is for people aged 18 and over. We do not knowingly collect information from anyone under 18.</p>
      </LegalSection>

      <LegalSection heading="10. Cookies and similar storage">
        <p>
          We store a sign-in token in your browser and may cache pages for faster loading. We do not currently use
          advertising cookies or third-party analytics. We share data only with the services that run GoodNeighbour for us: Paystack (payments), Youverify (NIN checks), Brevo (text messages), Google (sign-in and maps), Cloudflare (video and file storage), Sentry (error reports, if enabled) and our email provider. Each receives only what it needs for that job.
        </p>
      </LegalSection>

      <LegalSection heading="11. Changes to this policy">
        <p>
          We may update this policy. If a change is significant we will tell you in the app or by email, and we will
          update the date at the top.
        </p>
      </LegalSection>

      <LegalSection heading="12. Contact us">
        <p>
          {LEGAL_COMPANY.name}, {LEGAL_COMPANY.address}. Email: {LEGAL_COMPANY.privacyEmail}.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
