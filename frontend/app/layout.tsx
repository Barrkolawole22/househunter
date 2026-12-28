import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ServiceWorkerRegister } from "@/components/app/ServiceWorkerRegister";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["500", "600", "700", "900"],
  style: ["normal", "italic"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  // Makes the link-preview image (app/opengraph-image.png) an absolute URL, which
  // WhatsApp, X and Facebook need. Set NEXT_PUBLIC_SITE_URL to your live address.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: "GoodNeighbour — Rent directly from who's already living there",
  description:
    "Rent directly from the person already living there. No agents, no exorbitant fees, no fake listings.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "GoodNeighbour",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the app draw under the notch / home bar when installed to a home screen;
  // the pt-safe / pb-safe utilities in globals.css then keep content clear of them.
  viewportFit: "cover",
  themeColor: "#3F6614",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fraunces.variable} ${inter.variable}`}>
      <body className="bg-paper text-ink antialiased" suppressHydrationWarning>
        {/* Applies a saved theme before first paint so dark-mode preview doesn't flash light. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("hh_theme");if(t==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`,
          }}
        />
        <AuthProvider>{children}</AuthProvider>
        {/* Google Identity Services — used by GoogleSignInButton. Renders nothing if
            NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't set; the button itself no-ops too. */}
        <script src="https://accounts.google.com/gsi/client" async defer />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
