import "dotenv/config";

function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`Missing required env var: ${name}`);
  return v;
}

const nodeEnv = process.env.NODE_ENV ?? "development";

// JWT_SECRET has no safe default in production — a guessable/shared secret lets
// anyone forge a valid login token for any account, admin included. Dev/test keep
// the convenience fallback so local setup isn't blocked on generating a secret.
const jwtSecret =
  nodeEnv === "production"
    ? req("JWT_SECRET") // throws if unset — refuses to boot rather than run insecurely
    : req("JWT_SECRET", "dev_secret_change_me");

export const env = {
  nodeEnv,
  port: Number(process.env.PORT ?? 4000),
  mongodbUri: req("MONGODB_URI", "mongodb://localhost:27017/househunter"),
  jwtSecret,
  // Tokens were signed with no expiry, so one lifted out of localStorage stayed valid
  // forever and bumping tokenVersion was the only way to kill it. Bounding the lifetime
  // means a leaked token stops working on its own. Override with JWT_EXPIRES_IN.
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",

  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY ?? "",
  paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY ?? "",

  kycProvider: process.env.KYC_PROVIDER ?? "youverify",
  kycApiKey: process.env.KYC_API_KEY ?? "",
  kycBaseUrl: process.env.KYC_BASE_URL ?? "",

  // Dev-only escape hatch: when true, verifyNin() short-circuits to "passed" instead of
  // calling Youverify. Double-gated so it can never fire in a deployed environment even
  // if the flag survives in a shared .env by mistake — see services/kyc.ts.
  kycBypass: process.env.KYC_BYPASS === "true" && process.env.NODE_ENV !== "production",

  // Termii for phone OTP at registration (see services/sms.ts). If TERMII_API_KEY is
  // unset, the OTP is logged to the console instead of sent — same graceful-degradation
  // pattern as SMTP/KYC below, so registration is never blocked in local dev.
  // SMS_PROVIDER: "brevo" or "termii". Each needs its own key; with the chosen
  // provider's key blank, codes are printed to the console instead of sent.
  smsProvider: (process.env.SMS_PROVIDER ?? "termii").toLowerCase(),
  termiiApiKey: process.env.TERMII_API_KEY ?? "",
  termiiSenderId: process.env.TERMII_SENDER_ID ?? "HouseHunter",
  brevoApiKey: process.env.BREVO_API_KEY ?? "",
  // Brevo: up to 11 letters/numbers, registered for Nigeria under SMS > Sender ID.
  brevoSmsSender: process.env.BREVO_SMS_SENDER ?? "HouseHunter",
  otpExpiryMinutes: Number(process.env.OTP_EXPIRY_MINUTES ?? 10),
  otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS ?? 5),

  // Only one backend process should run the cron jobs. Default true for the usual
  // single-process setup; set false on every extra process when you scale out.
  runScheduledJobs: process.env.RUN_SCHEDULED_JOBS !== "false",
  cfAccountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? "",
  cfStreamToken: process.env.CLOUDFLARE_STREAM_API_TOKEN ?? "",

  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY ?? "",

  withdrawalMinAmount: Number(process.env.WITHDRAWAL_MIN_AMOUNT ?? 30000),
  occupantCommitmentFee: Number(process.env.OCCUPANT_COMMITMENT_FEE ?? 1000),
  moveOutMaxDays: Number(process.env.MOVE_OUT_MAX_DAYS ?? 30),
  lifecycleCheckinDaysBefore: Number(process.env.LIFECYCLE_CHECKIN_DAYS_BEFORE ?? 3),
  disputeWindowHours: Number(process.env.DISPUTE_WINDOW_HOURS ?? 48),

  // B1 fix: Service Fee is now a fixed % of the annual rent shown on the listing itself
  // (a number every renter can already see and sanity-check), not a self-reported
  // "equivalent agency fee" the occupant has an incentive to inflate. Default of 2%
  // preserves the old typical magnitude (20% of a ~10%-of-rent agency fee ≈ 2% of rent).
  // Service Fee is capped at this % of the listing's annual rent (B1: anchored to the
  // rent shown on the listing itself, never the self-reported "equivalent agency fee").
  serviceFeePercentOfRent: Number(process.env.SERVICE_FEE_PERCENT_OF_RENT ?? 20),

  // Hardcoded, flat viewing-access deposit — same for every listing, reusable across
  // listings until the renter accepts a house (see services/listingService.ts's
  // computeFees). Not a percentage of anything.
  // Flat payout to the poster once the renter's two confirmations land (doc §10).
  // Capped at the service fee in platformOccupantSplit so it can never exceed it.
  occupantIncentiveAmount: Number(process.env.OCCUPANT_INCENTIVE_AMOUNT ?? 25000),
  viewingDepositAmount: Number(process.env.VIEWING_DEPOSIT_AMOUNT ?? 30000),

  // Below this rent, the Service Fee collapses to just the viewing deposit itself
  // (the poster still gets the flat occupantIncentiveAmount out of it) rather than a
  // separate 20%-of-rent fee on top.
  lowRentThreshold: Number(process.env.LOW_RENT_THRESHOLD ?? 150000),

  // B4: after this many days with no activity, locked_to_reuse wallet funds are
  // auto-refunded (moved to withdrawable_refunded) rather than sitting as indefinite
  // platform liability. See jobs/scheduledJobs.ts.
  unclaimedFundsDays: Number(process.env.UNCLAIMED_FUNDS_DAYS ?? 180),

  // B3: explicit, founder-reversible choice on the speed-vs-safety trade-off — does a
  // listing require the landlord confirmation call to complete before it can go live
  // and start collecting Viewing Deposits? Defaults to the safer option (gated); set to
  // "false" to prioritize approval throughput over that guarantee. See
  // routes/admin/listings.ts's approve handler — this is the only place it's read.
  // Batch 16: staff two-step sign-in. Off by default so nobody is locked out by the
  // update: staff can turn it on for themselves under Admin > Security. Set
  // REQUIRE_STAFF_2FA=true once every admin/CS account has it set up, and the admin
  // and CS areas will refuse anyone without it.
  // Batch 17: where "technical" escalations from the support inbox are also emailed
  // (e.g. your developer). Optional: admins are always notified in the app.
  // Batch 17: marketing email pacing. Your email provider limits how many you can send:
  // Brevo's free plan allows 300 a day, for example. Sending pauses when the daily
  // limit is reached and carries on the next day. 0 = no daily limit.
  marketingPerMinute: Math.max(1, Number(process.env.MARKETING_PER_MINUTE ?? 60)),
  marketingDailyLimit: Math.max(0, Number(process.env.MARKETING_DAILY_LIMIT ?? 0)),
  techAlertEmail: process.env.TECH_ALERT_EMAIL ?? "",
  requireStaff2fa: process.env.REQUIRE_STAFF_2FA === "true",
  // How long one code unlocks the admin/CS area before it asks again.
  staff2faHours: Math.max(1, Number(process.env.STAFF_2FA_HOURS ?? 12)),
  requireLandlordConfirmationBeforeLive: process.env.REQUIRE_LANDLORD_CONFIRMATION_BEFORE_LIVE !== "false",

  // B6: cold start has no trust signal beyond the founder's own manual review (landlord
  // calls, video/NIN checks). Rather than discovering the bottleneck only once it's
  // already broken, this is an explicit, visible trigger: once pending_review listings
  // reach this count, the admin dashboard surfaces it as an attention item so the
  // decision to hire/automate/expand gets made on purpose, in advance. Tune this to
  // whatever one person can realistically call/review per day.
  manualReviewCapacityThreshold: Number(process.env.MANUAL_REVIEW_CAPACITY_THRESHOLD ?? 15),

  // A-fix: max new listings one occupant account can create per rolling 24h window.
  listingCreationLimitPer24h: Number(process.env.LISTING_CREATION_LIMIT_PER_24H ?? 3),

  // Used as the Paystack callback_url base so the browser gets redirected back into
  // the app after checkout, instead of stranding the user on Paystack's own page with
  // no way back (and, on local dev, no webhook reachable to credit anything either —
  // see routes/payments.ts's /api/payments/verify fallback).
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:3000",
  // "Continue with Google" — ID-token flow, so only the public Client ID is needed
  // (audience check against Google's own signing keys via google-auth-library). No
  // client secret involved.
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  // App-level daily DB backup (jobs/scheduledJobs.ts autoBackupDatabase) — a JSON dump
  // of every collection, gzip-compressed, written to BACKUP_DIR. This is a fallback
  // for a self-hosted MongoDB with no other backup story; if you're on MongoDB Atlas,
  // its own continuous backups are strictly better and this becomes a harmless extra
  // copy. On a host with an ephemeral disk (e.g. some PaaS free tiers), BACKUP_DIR
  // won't survive a restart — point it at a mounted volume, or skip this and rely on
  // the platform's own backup feature instead.
  backupDir: process.env.BACKUP_DIR ?? "./backups",
  // Tiered retention (the common daily + monthly pattern): every daily backup is kept
  // for BACKUP_RETENTION_DAYS, then one backup per calendar month is kept for
  // BACKUP_MONTHLY_RETENTION_MONTHS so a problem noticed late can still be traced back.
  backupRetentionDays: Number(process.env.BACKUP_RETENTION_DAYS ?? 30),
  backupMonthlyRetentionMonths: Number(process.env.BACKUP_MONTHLY_RETENTION_MONTHS ?? 12),
  // Matches any private-LAN origin on port 3000 in dev (e.g. http://192.168.1.124:3000)
  // — shared by the CORS config below and by resolveClientOrigin (utils/requestOrigin.ts),
  // which uses the same allowlist to pick a Paystack callback_url that returns the
  // user to whichever origin (localhost or LAN IP) they actually started from, instead
  // of a single fixed env.frontendUrl that breaks their session if it doesn't match.
  devLanOriginPattern: /^http:\/\/(192\.168|10\.\d+|172\.(1[6-9]|2\d|3[01]))\.[\d.]+:3000$/,
  // CORS allowlist. Defaults to FRONTEND_URL (+ localhost in dev, for convenience) —
  // set ALLOWED_ORIGINS (comma-separated) to add staging/other domains without
  // touching code. This is deliberately NOT wildcarded in production.
  // An ALLOWED_ORIGINS line that's present but empty used to give an empty list
  // (blocking every site), because `??` only falls back when the variable is unset.
  // Empty now falls back the same as unset.
  allowedOrigins: (() => {
    const listed = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
    if (listed.length > 0) return listed;
    return [
      process.env.FRONTEND_URL || "http://localhost:3000",
      ...(nodeEnv !== "production" ? ["http://localhost:3000"] : []),
    ];
  })(),

  // SMTP for transactional email (inspection-booking notification to the occupant,
  // etc). If SMTP_HOST is unset, services/email.ts logs and no-ops instead of
  // crashing — same graceful-degradation pattern as the other optional integrations.
  smtpHost: process.env.SMTP_HOST ?? "",
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER ?? "",
  smtpPass: process.env.SMTP_PASS ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "HouseHunter <no-reply@househunter.ng>",

  // ---- Batch 2 ----------------------------------------------------------------

  // Where uploaded files go. "local" (default) keeps today's behaviour: the uploads/
  // folder next to the server, served by @fastify/static. "s3" sends new uploads to
  // any S3-compatible bucket (AWS S3, Cloudflare R2, Backblaze B2, DigitalOcean
  // Spaces). Files already on local disk keep working in either mode, because the
  // static route stays registered for them. See services/fileStorage.ts.
  storageDriver: (process.env.STORAGE_DRIVER ?? "local") as "local" | "s3",
  s3Bucket: process.env.S3_BUCKET ?? "",
  s3Region: process.env.S3_REGION ?? "auto", // R2 uses "auto"
  s3Endpoint: process.env.S3_ENDPOINT ?? "", // R2: https://<account-id>.r2.cloudflarestorage.com
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  // Public base URL that serves the bucket's PUBLIC objects (listing photos,
  // avatars), e.g. an R2 custom domain like https://media.househunter.ng. Private
  // objects (tenancy agreements, dispute evidence) are never given a public URL:
  // they are streamed through the API after the privateUploads access check.
  s3PublicBaseUrl: (process.env.S3_PUBLIC_BASE_URL ?? "").replace(/\/+$/, ""),

  // Error monitoring. Blank = off; errors still go to the Fastify log as before.
  sentryDsn: process.env.SENTRY_DSN ?? "",
  sentryEnvironment: process.env.SENTRY_ENVIRONMENT ?? nodeEnv,

  // Web push (browser notifications). Generate a pair once with:
  //   npx web-push generate-vapid-keys
  // Blank = push is off and the app falls back to in-app + email exactly as before.
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY ?? "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  vapidSubject: process.env.VAPID_SUBJECT ?? "mailto:support@househunter.ng",

  // Referral reward, in naira, credited to the REFERRER as reusable viewing credit
  // (wallet.locked_to_reuse: spendable on viewing deposits, never withdrawable as
  // cash) the first time someone they referred completes a lease, as renter or as
  // poster. 0 = tracking only, no money moves. This is a business decision, so it
  // ships off. See services/referralService.ts.
  referralRewardAmount: Number(process.env.REFERRAL_REWARD_AMOUNT ?? 0),

  // How many saved searches one account may keep. Each is checked against every
  // listing that goes live, so this bounds the per-approval fan-out.
  savedSearchLimitPerUser: Number(process.env.SAVED_SEARCH_LIMIT_PER_USER ?? 10),

  // Escape hatch for db/connection.ts's replica-set check. Production refuses to
  // start on a standalone MongoDB because every wallet operation would fail; set
  // this to "true" only to keep a site up while you migrate, never as a fix.
  allowStandaloneMongo: process.env.ALLOW_STANDALONE_MONGO === "true",
};
