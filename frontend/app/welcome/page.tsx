// HouseHunter homepage for new, logged-out visitors (batch 15; links updated in batch 17).
// Route: /welcome. Self-contained: imports no other app components.
//
// Live data, all optional (the page falls back to examples if any call fails):
//   - fees:            GET  {API}/api/config/public
//   - featured home:   GET  {API}/api/listings/search?verifiedOnly=true  (newest one with a photo)
// The markup is shared with the "Homepage" artboard on the design canvas.
import type { Metadata } from "next";
import s from "./welcome.module.css";
import WelcomeSeen from "./WelcomeSeen";
import { appHref, homeHref } from "@/lib/hosts";

// Fonts load straight from Google Fonts. (next/font fails on Fraunces under Next 16 + Turbopack.)
const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;1,9..144,600&family=Inter:wght@400;500;600;700;800&display=swap";

// ---- Change these if your routes or API are named differently ----------
// Batch 22: on househunter.ng these point to app.househunter.ng (see lib/hosts.ts).
const LINKS = {
  home: homeHref,
  browse: appHref("/"),
  search: "/welcome/search", // tidies the form and redirects into the listings page (see search/route.ts)
  post: appHref("/post/consent"),
  signIn: appHref("/login"),
  terms: "/terms",
  privacy: "/privacy",
  refund: "/refund-policy",
  how: "/how-it-works",
  fees: "/fees",
  contact: "/contact",
  guidelines: "/community-guidelines",
};
const listingHref = (id: string) => appHref(`/listings/${id}`);
const FEATURED_PATH = "/api/listings/search?verifiedOnly=true&sort=newest&limit=12";
const EXAMPLE_RENT = 1200000; // used for the fee illustration only

export const metadata: Metadata = {
  title: "HouseHunter: your next home, before it’s listed",
  description:
    "Homes posted by the tenants moving out. Live in Lagos and Ibadan. Video tours, chat with the occupant, NIN-verified posters and payments through Paystack.",
};

type Obj = Record<string, unknown>;
type Figures = { deposit: number; commitment: number; incentive: number; feePercent: number; lowRent: number };
const DEFAULTS: Figures = { deposit: 30000, commitment: 1000, incentive: 25000, feePercent: 10, lowRent: 150000 };

// Same default as the app itself uses when NEXT_PUBLIC_API_URL is not set.
const apiBase = () => (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

function get(o: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Obj)[k] : undefined), o);
}
function pickNumber(o: unknown, keys: string[]): number | undefined {
  for (const k of keys) {
    const raw = get(o, k);
    if (raw === undefined || raw === null || raw === "") continue;
    const v = Number(raw);
    if (Number.isFinite(v)) return v;
  }
  return undefined;
}
function pickString(o: unknown, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = get(o, k);
    if (typeof v === "string" && v.trim()) return v.trim();
    if (v && typeof v === "object" && typeof (v as Obj).url === "string") return (v as Obj).url as string;
  }
  return undefined;
}

async function getJson(path: string): Promise<unknown> {
  const base = apiBase();
  if (!base) return undefined;
  try {
    const res = await fetch(`${base}${path}`, { next: { revalidate: 300 } });
    return res.ok ? await res.json() : undefined;
  } catch {
    return undefined;
  }
}

async function getFigures(): Promise<Figures> {
  const json = await getJson("/api/config/public");
  if (!json) return DEFAULTS;
  const d = (get(json, "data") as Obj) ?? json;
  return {
    deposit: pickNumber(d, ["viewingDepositAmount", "viewingDeposit", "VIEWING_DEPOSIT_AMOUNT"]) ?? DEFAULTS.deposit,
    commitment: pickNumber(d, ["occupantCommitmentFee", "commitmentFee", "OCCUPANT_COMMITMENT_FEE"]) ?? DEFAULTS.commitment,
    incentive: pickNumber(d, ["posterIncentive", "occupantIncentiveAmount", "incentiveAmount"]) ?? DEFAULTS.incentive,
    feePercent: pickNumber(d, ["serviceFeePercentOfRent", "serviceFeePercent", "SERVICE_FEE_PERCENT_OF_RENT"]) ?? DEFAULTS.feePercent,
    lowRent: pickNumber(d, ["lowRentThreshold", "LOW_RENT_THRESHOLD"]) ?? DEFAULTS.lowRent,
  };
}

type Featured = { href: string; price: string; title: string; meta: string; photo?: string; video?: boolean };

async function getFeatured(): Promise<Featured | undefined> {
  const json = await getJson(FEATURED_PATH);
  if (!json) return undefined;
  const list = [json, get(json, "data"), get(json, "listings"), get(json, "items"), get(json, "results"), get(json, "data.listings"), get(json, "data.items")]
    .find((x) => Array.isArray(x)) as Obj[] | undefined;
  if (!list?.length) return undefined;
  const isVerified = (l: Obj) =>
    [get(l, "poster.ninVerified"), get(l, "posterVerified"), get(l, "verified"), get(l, "isVerified"), get(l, "ninVerified"), get(l, "poster.ninVerified"), get(l, "owner.ninVerified"), get(l, "kycVerified")].some((v) => v === true);
  const PHOTO_KEYS = ["photoUrls.0", "coverPhoto", "photos.0", "images.0", "thumbnail"];
  const withPhoto = (l: Obj) => !!pickString(l, PHOTO_KEYS);
  // The search asks for verified posters only; still skip any that say otherwise.
  const pick = list.find((l) => withPhoto(l) && (isVerified(l) || get(l, "poster.ninVerified") === undefined));
  if (!pick) return undefined;
  const id = pickString(pick, ["slug", "_id", "id"]) ?? String(get(pick, "id") ?? "");
  const rent = pickNumber(pick, ["price", "rent", "annualRent", "rentAmount"]);
  if (!id || !rent) return undefined;
  let photo = pickString(pick, PHOTO_KEYS);
  if (photo && photo.startsWith("/")) photo = `${apiBase()}${photo}`;
  const area = pickString(pick, ["areaTag", "area", "location"]);
  const city = pickString(pick, ["city", "state"]);
  const beds = pickNumber(pick, ["bedrooms", "beds"]);
  const title = pickString(pick, ["title", "name"]) ?? (beds !== undefined ? `${beds} bedroom home` : "Home for rent");
  const video = [get(pick, "video.url"), get(pick, "videoUrl"), get(pick, "hasVideo")].some((v) => v === true || (typeof v === "string" && v !== ""));
  return { href: listingHref(id), price: naira(rent), title, meta: [area, city].filter(Boolean).join(", ") || "Nigeria", photo, video };
}

const naira = (n: number) => `\u20A6${Math.round(n).toLocaleString("en-NG")}`;
const c = (names: string) => names.split(" ").map((k) => s[k] ?? k).join(" ");

const EXAMPLE: Featured = { href: LINKS.browse, price: naira(1800000), title: "2 bedroom flat, Sabo", meta: "Yaba, Lagos · Example listing", video: true };

export default async function WelcomePage() {
  const [fig, featured] = await Promise.all([getFigures(), getFeatured()]);
  const fee = (EXAMPLE_RENT * fig.feePercent) / 100;
  const F = {
    links: LINKS,
    featured: featured ?? EXAMPLE,
    deposit: naira(fig.deposit),
    commitment: naira(fig.commitment),
    incentive: naira(fig.incentive),
    feePercent: fig.feePercent,
    lowRent: naira(fig.lowRent),
    exampleRent: naira(EXAMPLE_RENT),
    exampleFee: naira(fee),
    exampleRest: naira(Math.max(0, fee - fig.deposit)),
    depositPct: `${fee > 0 ? Math.min(100, (fig.deposit / fee) * 100) : 100}%`,
  };

  return (
    <div>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href={FONTS_URL} precedence="default" />
      <WelcomeSeen />
    <div className={c("hh")}>
    <section className={c("hero")}>
    <div className={c("heroGlow")}></div>
    <div className={c("heroGridLines")}></div>
    <div className={c("wrap")}>
    <header className={c("nav")}>
    <a href={F.links.home} className={c("logo serif")}><svg aria-hidden="true" width="30" height="30" viewBox="0 0 32 32" fill="none"><path d="M4 15 16 5l12 10v12a1 1 0 0 1-1 1h-7v-8h-8v8H5a1 1 0 0 1-1-1z" stroke="#A3CB62" strokeWidth="2.4" strokeLinejoin="round"/><circle cx="16" cy="15" r="2.6" fill="#A3CB62"/></svg>HouseHunter</a>
    <nav aria-label="Main" className={c("navLinks")}>
    <a href={F.links.browse} className={c("navLink")}>Browse homes</a>
    <a href={F.links.how} className={c("navLink")}>How it works</a>
    <a href={F.links.fees} className={c("navLink")}>Fees</a>
    <a href={F.links.contact} className={c("navLink")}>Contact</a>
    <a href={F.links.signIn} className={c("navLink")}>Sign in</a>
    <a href={F.links.post} className={c("navCta")}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>Post your place</a>
    </nav>
    </header>

    <div className={c("heroGrid")}>
    <div className={c("heroCopy")}>
    <div className={c("eyebrow")}><span className={c("liveDot")}></span>Now live in Lagos and Ibadan · more cities soon</div>
    <h1 className={c("h1 serif")}>Your next home, <em>before</em> it’s listed.</h1>
    <p className={c("lead")}>When a tenant gives notice, their flat appears here first. Watch the video tour, ask the person who lives there, and book a viewing without chasing agents.</p>
    <form role="search" action={F.links.search} method="get" className={c("search")}>
    <label className={c("field")}><span className={c("fieldLabel")}>City</span><select className={c("fieldInput")} name="city"><option value="">Lagos or Ibadan</option><option value="Lagos">Lagos</option><option value="Ibadan">Ibadan</option></select></label>
    <label className={c("field fieldWide")}><span className={c("fieldLabel")}>Area</span><input className={c("fieldInput")} type="search" name="area" placeholder="Estate, street or area"/></label>
    <label className={c("field")}><span className={c("fieldLabel")}>Bedrooms</span><select className={c("fieldInput")} name="bedrooms"><option value="">Any</option><option value="1_bed">1 bed</option><option value="2_bed">2 beds</option><option value="3_bed">3 beds</option></select></label>
    <label className={c("field")}><span className={c("fieldLabel")}>Budget a year</span><select className={c("fieldInput")} name="maxPrice"><option value="">Any</option><option value="300000">Up to ₦300k</option><option value="500000">Up to ₦500k</option><option value="1000000">Up to ₦1M</option><option value="2000000">Up to ₦2M</option><option value="5000000">Up to ₦5M</option></select></label>
    <button type="submit" className={c("searchBtn")}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>Search</button>
    </form>
    <div className={c("trust")}>
    <span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A3CB62" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>NIN-verified posters</span>
    <span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A3CB62" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="14" height="14" rx="3"/><path d="m17 10 4-2v8l-4-2"/></svg>Video tours</span>
    <span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A3CB62" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/></svg>Payments through Paystack</span>
    </div>
    </div>

    <div className={c("heroArt")}>
    <svg className={c("map")} aria-hidden="true" viewBox="0 0 600 552" fill="none">
    <path d="M28.0 403.2 L28.9 374.0 L31.6 329.0 L41.5 279.5 L68.5 225.5 L69.4 162.5 L91.0 81.5 L127.0 70.2 L190.0 72.5 L257.5 88.2 L311.5 110.7 L356.5 95.0 L424.0 90.5 L460.0 99.5 L496.0 77.0 L518.5 70.2 L545.5 99.5 L563.5 140.0 L545.5 180.5 L518.5 207.5 L505.0 243.5 L482.5 293.0 L455.5 315.5 L437.5 369.5 L406.0 401.0 L383.5 374.0 L343.0 396.5 L311.5 423.5 L293.5 468.5 L280.0 482.0 L244.0 491.0 L208.0 495.5 L176.5 495.5 L149.5 459.5 L127.0 423.5 L104.5 405.5 L59.5 400.1Z" fill="#EEEAE0" fillOpacity="0.04" stroke="#A3CB62" strokeOpacity="0.45" strokeWidth="1.6" strokeLinejoin="round"/>
    <path d="M68.5 167 C90 200 100 230 109 239 C130 262 140 278 154 284 C180 292 195 294 208 293 C212 310 210 325 209.8 338 C210 370 211 400 210 419 C205 445 198 465 190 482" stroke="#9CC7D4" strokeOpacity="0.35" strokeWidth="2"/>
    <path d="M209.8 338 C260 320 300 310 334 302 C380 292 420 280 446.5 270.5" stroke="#9CC7D4" strokeOpacity="0.35" strokeWidth="2"/>
    <path d="M82 357 Q 162.8 221.3 243.6 281.3" stroke="#A3CB62" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 5"/>
    <path d="M82 357 Q 151.75 297 221.5 473.0" stroke="#A3CB62" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 5"/>
    <path d="M82 357 Q 185.95 89.0 289.9 149.0" stroke="#A3CB62" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 5"/>
    <path d="M82 357 Q 163.0 297 244.0 398.7" stroke="#A3CB62" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 5"/>
    <path d="M82 357 Q 120.9 297 159.8 403.7" stroke="#A3CB62" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 5"/>
    <path d="M82 357 Q 161.65 155.6 241.3 215.6" stroke="#A3CB62" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 5"/>
    <g fontFamily="Inter, system-ui, sans-serif" fontSize="10" fontWeight="600" letterSpacing="1.4" fill="#EEEAE0" fillOpacity="0.42">
    <circle cx="243.6" cy="281.3" r="4" fill="#EEEAE0" fillOpacity="0.45"/><text x="231.6" y="285.3" textAnchor="end">ABUJA</text>
    <circle cx="221.5" cy="473.0" r="4" fill="#EEEAE0" fillOpacity="0.45"/><text x="233.5" y="477.0" textAnchor="start">PORT HARCOURT</text>
    <circle cx="289.9" cy="149.0" r="4" fill="#EEEAE0" fillOpacity="0.45"/><text x="301.9" y="153.0" textAnchor="start">KANO</text>
    <circle cx="244.0" cy="398.7" r="4" fill="#EEEAE0" fillOpacity="0.45"/><text x="256.0" y="402.7" textAnchor="start">ENUGU</text>
    <circle cx="159.8" cy="403.7" r="4" fill="#EEEAE0" fillOpacity="0.45"/><text x="171.8" y="397.7" textAnchor="start">BENIN CITY</text>
    <circle cx="241.3" cy="215.6" r="4" fill="#EEEAE0" fillOpacity="0.45"/><text x="229.3" y="219.6" textAnchor="end">KADUNA</text>
    <text x="300" y="236" fontSize="13" letterSpacing="6" fillOpacity="0.22" textAnchor="middle">NIGERIA</text>
    <text x="60" y="540" fontStyle="italic" letterSpacing="3" fillOpacity="0.26">GULF OF GUINEA</text>
    </g>
    <circle className={c("pulse")} cx="58.6" cy="395.6" r="12" fill="#A3CB62" fillOpacity="0.5"/><circle cx="58.6" cy="395.6" r="6" fill="#A3CB62" stroke="#0E1509" strokeWidth="2"/>
    <circle className={c("pulse pulse2")} cx="82" cy="356.9" r="12" fill="#A3CB62" fillOpacity="0.5"/><circle cx="82" cy="356.9" r="6" fill="#A3CB62" stroke="#0E1509" strokeWidth="2"/>
    <path d="M58.6 395.6 Q 60 372 82 356.9" stroke="#A3CB62" strokeWidth="2"/>
    <g fontFamily="Inter, system-ui, sans-serif" fontWeight="700">
    <rect x="94" y="340" width="96" height="24" rx="12" fill="#A3CB62"/><text x="142" y="356" fontSize="11" letterSpacing="1" fill="#0E1509" textAnchor="middle">IBADAN · LIVE</text>
    <rect x="72" y="408" width="90" height="24" rx="12" fill="#A3CB62"/><text x="117" y="424" fontSize="11" letterSpacing="1" fill="#0E1509" textAnchor="middle">LAGOS · LIVE</text>
    </g>
    </svg>

    <div className={c("float fc1")}>
    <a href={F.featured.href} className={c("lcard")}>
    <span className={c("lphoto")}>
    <svg aria-hidden="true" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">
    <rect width="320" height="200" fill="#F0C48C"/>
    <rect y="0" width="320" height="90" fill="#F6D7A8"/>
    <circle cx="250" cy="52" r="22" fill="#FBE7C2"/>
    <rect x="70" y="44" width="170" height="156" fill="#F3EBDD"/>
    <rect x="70" y="44" width="170" height="10" fill="#E0D3BE"/>
    <g fill="#3F6614" fillOpacity="0.22">
    <rect x="86" y="66" width="30" height="24" rx="2"/><rect x="140" y="66" width="30" height="24" rx="2"/><rect x="194" y="66" width="30" height="24" rx="2"/>
    <rect x="86" y="108" width="30" height="24" rx="2"/><rect x="194" y="108" width="30" height="24" rx="2"/>
    <rect x="86" y="150" width="30" height="24" rx="2"/><rect x="140" y="150" width="30" height="24" rx="2"/>
    </g>
    <g fill="#F2A945"><rect x="140" y="108" width="30" height="24" rx="2"/><rect x="194" y="150" width="30" height="24" rx="2"/></g>
    <g stroke="#C9B89C" strokeWidth="2"><path d="M80 96h150M80 138h150M80 180h150"/></g>
    <path d="M28 200 V120" stroke="#5E4A2E" strokeWidth="4"/>
    <path d="M28 122 C14 112 4 116 0 124 M28 122 C40 108 54 110 60 118 M28 122 C22 104 30 94 40 92 M28 122 C30 106 18 98 8 100" stroke="#3F6614" strokeWidth="5" strokeLinecap="round"/>
    <rect y="190" width="320" height="10" fill="#C9B89C"/>
    </svg>
    {F.featured.photo ? (<img className={c("lphotoImg")} src={F.featured.photo} alt=""/>) : null}
    <span className={c("badge badgeVer")}><svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>NIN verified</span>
    {F.featured.video ? (<span className={c("badge badgeVid")}><svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>Video tour</span>) : null}
    </span>
    <span className={c("lbody")}>
    <span className={c("lprice")}>{F.featured.price}</span><span className={c("lper")}> / year</span>
    <span className={c("ltitle")}>{F.featured.title}</span>
    <span className={c("lmeta")}>{F.featured.meta}</span>
    </span>
    </a>
    </div>

    <div className={c("float floatSlow fc2")} aria-hidden="true">
    <div className={c("glass chat")}>
    <div className={c("chatRow")}><span className={c("chatAv")}>T</span><div><div className={c("chatName")}>Tolu · moving out 1 Feb</div><div className={c("chatMsg")}>Light is steady, and the landlord fixed the borehole last month.</div></div></div>
    </div>
    </div>

    <div className={c("float floatSlow fc3")} aria-hidden="true">
    <div className={c("glass chip")}><span className={c("chipIcon")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg></span><span>Poster verified<span className={c("chipSub")}>NIN and phone checked</span></span></div>
    </div>

    <div className={c("float fc4")} aria-hidden="true">
    <div className={c("glass chip")}><span className={c("chipIcon")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></span><span>Viewing booked<span className={c("chipSub")}>Saturday, 11:00</span></span></div>
    </div>
    </div>
    </div>
    </div>

    <div className={c("marquee")} aria-label="Popular areas in Lagos and Ibadan">
    <div className={c("track serif")}>
    <a href={`${F.links.search}?city=Lagos&area=Yaba`}>Yaba<span className={c("mCity")}>Lagos</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Ibadan&area=Bodija`}>Bodija<span className={c("mCity")}>Ibadan</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Lagos&area=Lekki`}>Lekki<span className={c("mCity")}>Lagos</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Ibadan&area=Jericho`}>Jericho<span className={c("mCity")}>Ibadan</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Lagos&area=Ikeja%20GRA`}>Ikeja GRA<span className={c("mCity")}>Lagos</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Ibadan&area=Oluyole`}>Oluyole<span className={c("mCity")}>Ibadan</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Lagos&area=Surulere`}>Surulere<span className={c("mCity")}>Lagos</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Ibadan&area=Akobo`}>Akobo<span className={c("mCity")}>Ibadan</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Lagos&area=Gbagada`}>Gbagada<span className={c("mCity")}>Lagos</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Ibadan&area=Ring%20Road`}>Ring Road<span className={c("mCity")}>Ibadan</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Lagos&area=Ajah`}>Ajah<span className={c("mCity")}>Lagos</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <a href={`${F.links.search}?city=Ibadan&area=Samonda`}>Samonda<span className={c("mCity")}>Ibadan</span></a><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Yaba<span className={c("mCity")}>Lagos</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Bodija<span className={c("mCity")}>Ibadan</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Lekki<span className={c("mCity")}>Lagos</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Jericho<span className={c("mCity")}>Ibadan</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Ikeja GRA<span className={c("mCity")}>Lagos</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Oluyole<span className={c("mCity")}>Ibadan</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Surulere<span className={c("mCity")}>Lagos</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Akobo<span className={c("mCity")}>Ibadan</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Gbagada<span className={c("mCity")}>Lagos</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Ring Road<span className={c("mCity")}>Ibadan</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Ajah<span className={c("mCity")}>Lagos</span></span><span className={c("star")} aria-hidden="true">✦</span>
    <span aria-hidden="true">Samonda<span className={c("mCity")}>Ibadan</span></span><span className={c("star")} aria-hidden="true">✦</span>
    </div>
    </div>
    </section>

    <main>
    <section id="how" className={c("section")}>
    <div className={c("wrap")}>
    <div className={c("kicker")}>How it works</div>
    <h2 className={c("h2 serif")}>One home. Two people who <em>need each other.</em></h2>
    <p className={c("sub")}>Someone is leaving a flat they know inside out. Someone else wants it. HouseHunter puts them in the same chat. <a href={F.links.how} className={c("inlineLink")}>Read the full guide</a></p>
    <div className={c("doorGrid")}>
    <div className={c("door doorDark")}>
    <svg className={c("doorDeco")} aria-hidden="true" viewBox="0 0 32 32" fill="none"><path d="M4 15 16 5l12 10v12a1 1 0 0 1-1 1h-7v-8h-8v8H5a1 1 0 0 1-1-1z" stroke="#A3CB62" strokeWidth="1.2"/></svg>
    <span className={c("doorTag")}>I’m looking for a home</span>
    <h3 className={c("doorTitle serif")}>See it properly before you cross town to see it.</h3>
    <div className={c("dstep")}><span className={c("dnum serif")}>01</span><div><b>Search and watch the tour</b><span>Filter by area, bedrooms and budget. Many homes have a video walk-through.</span></div></div>
    <div className={c("dstep")}><span className={c("dnum serif")}>02</span><div><b>Unlock a viewing for {F.deposit}</b><span>The deposit counts toward your service fee. It is not an extra charge.</span></div></div>
    <div className={c("dstep")}><span className={c("dnum serif")}>03</span><div><b>Ask, view, move in</b><span>Chat with the occupant about light, water and neighbours, then view and agree terms.</span></div></div>
    <a href={F.links.browse} className={c("doorBtn")}>Browse homes <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
    </div>
    <div className={c("door doorLight")}>
    <svg className={c("doorDeco")} aria-hidden="true" viewBox="0 0 32 32" fill="none"><circle cx="11" cy="16" r="6" stroke="#8A5300" strokeWidth="1.2"/><path d="M17 16h12M25 16v4M21 16v3" stroke="#8A5300" strokeWidth="1.2"/></svg>
    <span className={c("doorTag")}>I’m moving out</span>
    <h3 className={c("doorTitle serif")}>Hand over your keys. Get paid for it.</h3>
    <div className={c("dstep")}><span className={c("dnum serif")}>01</span><div><b>Post your place in minutes</b><span>Photos, an optional video, the rent and the day you leave.</span></div></div>
    <div className={c("dstep")}><span className={c("dnum serif")}>02</span><div><b>Verify once, go live for {F.commitment}</b><span>A quick NIN and phone check gives your listing the verified badge.</span></div></div>
    <div className={c("dstep")}><span className={c("dnum serif")}>03</span><div><b>Earn {F.incentive} when it’s let</b><span>Answer questions, show people round, and get paid when your next tenant signs.</span></div></div>
    <a href={F.links.post} className={c("doorBtn")}>Post your place <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
    </div>
    </div>
    </div>
    </section>

    <section className={c("wrap")} aria-label="Why HouseHunter">
    <div className={c("kicker")}>Why it feels different</div>
    <h2 className={c("h2 serif")}>Everything you’d ask, <em>answered before you go.</em></h2>
    <div className={c("bgrid")}>
    <div className={c("tile tileDark t4")}>
    <h3 className={c("tileTitle serif")}>Walk through it from your phone.</h3>
    <p className={c("tileText")}>Video tours filmed by the person who lives there, split into rooms so you can jump straight to the kitchen.</p>
    <div className={c("tileArt")}>
    <div className={c("video")} aria-hidden="true">
    <svg viewBox="0 0 640 320" preserveAspectRatio="xMidYMid slice">
    <rect width="640" height="320" fill="#2B3A22"/>
    <rect y="230" width="640" height="90" fill="#4A3826"/>
    <rect x="380" y="40" width="170" height="150" rx="4" fill="#F6D7A8"/>
    <path d="M465 40v150M380 115h170" stroke="#2B3A22" strokeWidth="6"/>
    <rect x="380" y="40" width="170" height="150" rx="4" fill="#FBE7C2" fillOpacity="0.35"/>
    <path d="M380 190 L300 320 H640 L550 190Z" fill="#F6D7A8" fillOpacity="0.10"/>
    <rect x="90" y="170" width="230" height="70" rx="18" fill="#5E7F31"/>
    <rect x="76" y="150" width="36" height="96" rx="14" fill="#6F9239"/>
    <rect x="298" y="150" width="36" height="96" rx="14" fill="#6F9239"/>
    <rect x="110" y="140" width="190" height="44" rx="16" fill="#6F9239"/>
    <rect x="140" y="252" width="130" height="10" rx="5" fill="#2E2318"/>
    <path d="M590 240 V150" stroke="#1E2A16" strokeWidth="4"/>
    <circle cx="590" cy="140" r="26" fill="#3F6614"/><circle cx="572" cy="160" r="18" fill="#4E7A1C"/><circle cx="606" cy="162" r="16" fill="#355812"/>
    <rect x="578" y="232" width="26" height="22" rx="4" fill="#8A5300"/>
    <path d="M30 0 V120" stroke="#1E2A16" strokeWidth="2"/><path d="M14 120h32l-6 26H20z" fill="#F2A945"/>
    </svg>
    <span className={c("play")}><svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>
    <div className={c("scrub")}><span>0:39</span><span className={c("bar")}><span className={c("barFill")}></span></span><span>1:42</span></div>
    </div>
    <div className={c("chapters")}><span className={c("chapter")}>Entrance</span><span className={c("chapter chapterOn")}>Living room</span><span className={c("chapter")}>Kitchen</span><span className={c("chapter")}>Bedrooms</span><span className={c("chapter")}>Bathroom</span></div>
    </div>
    </div>

    <div className={c("tile tileGreen t2")}>
    <h3 className={c("tileTitle serif")}>Every poster, NIN-checked.</h3>
    <p className={c("tileText")}>Posters confirm their NIN and phone number before a listing goes live, so you know who you’re talking to.</p>
    <div className={c("tileArt")}>
    <svg className={c("shield")} aria-hidden="true" viewBox="0 0 120 120" fill="none"><circle cx="60" cy="60" r="58" fill="#FFFFFF" fillOpacity="0.10"/><path d="M60 22 32 32v24c0 20 12 33 28 38 16-5 28-18 28-38V32z" fill="#A3CB62"/><path d="m47 59 9 9 18-18" stroke="#16240F" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </div>
    </div>

    <div className={c("tile t2")}>
    <h3 className={c("tileTitle serif")}>Ask the person who lives there.</h3>
    <p className={c("tileText")}>Not an agent reading from a script.</p>
    <div className={c("tileArt bubbles")} aria-hidden="true">
    <span className={c("bub bubMe")}>How is the water pressure upstairs?</span>
    <span className={c("bub bubThem")}>Strong. There’s a pumping machine and an overhead tank.</span>
    <span className={c("bub bubMe")}>Can I come Saturday?</span>
    </div>
    </div>

    <div className={c("tile t2")}>
    <h3 className={c("tileTitle serif")}>Search the map, not just a list.</h3>
    <p className={c("tileText")}>See how close a home is to your office, your children’s school or the nearest bus stop.</p>
    <div className={c("tileArt")} aria-hidden="true">
    <svg className={c("miniMap")} viewBox="0 0 300 150" fill="none">
    <rect width="300" height="150" rx="16" fill="#E9E1D0"/>
    <path d="M0 92 C60 74 120 98 170 84 C220 70 260 86 300 76 V112 C250 120 210 106 160 120 C110 132 60 114 0 124Z" fill="#B9D3DA"/>
    <path d="M40 0 C70 40 100 60 130 84 M130 84 C140 110 150 130 156 150 M0 40 C80 50 180 40 300 20" stroke="#FDFBF7" strokeWidth="5"/>
    <circle cx="130" cy="60" r="12" fill="#3F6614" fillOpacity="0.2"/><circle cx="130" cy="60" r="6" fill="#3F6614"/>
    <circle cx="210" cy="36" r="6" fill="#3F6614"/><circle cx="72" cy="44" r="6" fill="#3F6614"/>
    <rect x="148" y="40" width="66" height="26" rx="13" fill="#1A1A1A"/><text x="181" y="57" fill="#FFFFFF" fontFamily="Inter, system-ui, sans-serif" fontSize="12" fontWeight="700" textAnchor="middle">₦1.8M</text>
    </svg>
    </div>
    </div>

    <div className={c("tile tileDark t2")}>
    <h3 className={c("tileTitle serif")}>Pay safely through Paystack.</h3>
    <p className={c("tileText")}>Card, transfer or USSD. Your viewing deposit is credited toward the fee.</p>
    <div className={c("tileArt")}>
    <div className={c("payRow")}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A3CB62" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Viewing deposit<span className={c("payAmt")}>{F.deposit}</span></div>
    <div className={c("payRow")}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A3CB62" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>Credited to fee<span className={c("payAmt")}>−{F.deposit}</span></div>
    </div>
    </div>
    </div>
    </section>

    <section id="fees" className={c("section")}>
    <div className={c("wrap")}>
    <div className={c("fees")}>
    <div className={c("feesCopy")}>
    <div className={c("kicker")}>Fees</div>
    <h2 className={c("h2 serif")}>Fees in <em>one sentence.</em></h2>
    <p className={c("sub")}>You pay {F.feePercent}% of one year’s rent when you take the place, and the {F.deposit} you paid to view counts toward it. No inspection fees. No surprise charges at the gate. <a href={F.links.fees} className={c("inlineLink")}>See every fee</a></p>
    </div>
    <div className={c("feesViz")}>
    <div className={c("exLabel")}>Example: a home at</div>
    <div className={c("exRent")}>{F.exampleRent} <span className={c("lper")}>/ year</span></div>
    <div className={c("feeBar")} role="img" aria-label={`Service fee ${F.exampleFee}, of which ${F.deposit} is already paid as the viewing deposit`}>
    <span className={c("feeDep")} style={{ width: F.depositPct }}>{F.deposit}</span>
    <span className={c("feeRest")}>{F.exampleRest}</span>
    </div>
    <div className={c("feeLegend")}><span><i className={c("sw")}></i>Paid when you unlock a viewing</span><span><i className={c("sw swRest")}></i>Paid when you take the place</span></div>
    <div className={c("feeTotal")}><span>Service fee at {F.feePercent}%</span><b>{F.exampleFee}</b></div>
    <div className={c("feeFacts")}>
    <div className={c("fact")}><div className={c("factNum")}>{F.commitment}</div><div className={c("factText")}>to list a place you’re leaving</div></div>
    <div className={c("fact")}><div className={c("factNum")}>{F.incentive}</div><div className={c("factText")}>to the poster when it’s let</div></div>
    <div className={c("fact")}><div className={c("factNum")}>{F.deposit}</div><div className={c("factText")}>is the whole fee for rents under {F.lowRent} a year. <a href={F.links.fees} className={c("inlineLink")}>Worked examples</a></div></div>
    </div>
    </div>
    </div>
    </div>
    </section>

    <section className={c("wrap")} aria-label="Post your place">
    <div className={c("cta")}>
    <div className={c("ctaGlow")}></div>
    <svg className={c("ctaKey")} aria-hidden="true" viewBox="0 0 400 260" fill="none">
    <circle cx="110" cy="130" r="78" stroke="#A3CB62" strokeWidth="10"/>
    <circle cx="110" cy="130" r="34" stroke="#A3CB62" strokeWidth="10"/>
    <path d="M188 130h196M330 130v52M290 130v38M366 130v30" stroke="#A3CB62" strokeWidth="10" strokeLinecap="round"/>
    <circle cx="110" cy="130" r="120" stroke="#A3CB62" strokeOpacity="0.18" strokeWidth="2" strokeDasharray="6 10"/>
    </svg>
    <h2 className={c("ctaH serif")}>Moving out? Your keys are worth <em>{F.incentive}.</em></h2>
    <p className={c("ctaText")}>Your landlord needs a new tenant anyway. List the place, show people round, and get paid when it’s let.</p>
    <div className={c("ctaBtns")}>
    <a href={F.links.post} className={c("btnLime")}>Post your place <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
    <a href={F.links.how} className={c("btnGhost")}>See how it works</a>
    </div>
    </div>
    </section>
    </main>

    <footer className={c("footer")}>
    <div className={c("wrap")}>
    <div className={c("footRow")}>
    <div className={c("footBrand")}><div className={c("footLogo serif")}>HouseHunter</div><p className={c("footTag")}>Homes across Nigeria, posted by the people moving out. Live in Lagos and Ibadan.</p></div>
    <div className={c("footCol")}><span className={c("footHead")}>Find</span><a href={F.links.browse}>Browse homes</a><a href={F.links.how}>How it works</a><a href={F.links.fees}>Fees</a></div>
    <div className={c("footCol")}><span className={c("footHead")}>Leave</span><a href={F.links.post}>Post your place</a><a href={F.links.signIn}>Sign in</a></div>
    <div className={c("footCol")}><span className={c("footHead")}>Help</span><a href={F.links.contact}>Contact support</a><a href={F.links.refund}>Refund policy</a><a href={F.links.guidelines}>Community guidelines</a></div>
    <div className={c("footCol")}><span className={c("footHead")}>Legal</span><a href={F.links.terms}>Terms of service</a><a href={F.links.privacy}>Privacy policy</a></div>
    </div>
    <div className={c("footBottom")}><span>© 2026 HouseHunter Technologies Ltd</span><span>12 Admiralty, Lekki Expressway, Lagos</span></div>
    </div>
    </footer>
    </div>
    </div>
  );
}
