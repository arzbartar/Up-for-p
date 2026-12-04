import type { Metadata, Viewport } from "next";
import { Providers } from "./providers";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileNav } from "@/components/layout/MobileNav";
import { Logo } from "@/components/ui/Logo";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { CookieNotice } from "@/components/layout/CookieNotice";
import UpdatePopup from "@/components/layout/UpdatePopup";
import { Analytics } from "@/components/layout/Analytics";
import { ViewBeacon } from "@/components/layout/ViewBeacon";
import { EmergencyBanner } from "@/components/layout/EmergencyBanner";
import { SocialBar, TopBanner } from "@/components/layout/AdSlots";
import "./globals.css";
// Google "Preferred Sources" button library (renders google-add-preferred-source-btn)
import Script from "next/script";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
const DESCRIPTION =
  "Watch live football and sports channels online, free, in HD. Live matches, kickoff times, results, standings and match recaps on Arena Live.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Arena Live | Watch Live Football & Sports Channels Online",
    template: "%s",
  },
  description: DESCRIPTION,
  applicationName: "Arena Live",
  keywords: [
    "live football", "watch football online", "live sports streaming", "free sports channels",
    "live match", "football results", "Premier League live", "Champions League live",
    "football live stream", "LaLiga live", "Serie A live", "Bundesliga live",
  ],
  manifest: "/manifest.json",
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  openGraph: {
    siteName: "Arena Live",
    type: "website",
    title: "Arena Live | Watch Live Football & Sports Channels Online",
    description: DESCRIPTION,
    locale: "en_GB",
    alternateLocale: ["de_DE", "fr_FR", "es_ES", "it_IT", "nl_NL", "pt_PT"],
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Arena Live" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Arena Live | Live Football & Sports Channels",
    description: DESCRIPTION,
    images: ["/og-image.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Arena Live",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#org`,
      name: "Arena Live",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 },
      // Official profiles — ties the brand entity together for Google
      // (entity disambiguation) and lets Knowledge Graph pick them up.
      sameAs: ["https://x.com/ARENALIVE_ir", "https://www.youtube.com/@ARENALIVE_ir"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Arena Live",
      alternateName: ["ArenaLive"],
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#org` },
      inLanguage: "en",
    },
  ],
};

export const viewport: Viewport = {
  themeColor: "#07090C",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* Google Preferred Sources library — see SiteFooter button */}
        <Script src="https://news.google.com/swg/js/v1/publisher.js" strategy="afterInteractive" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
        <div className="neon-frame" aria-hidden="true" />
        <Providers>
          <div className="flex min-h-screen">
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
              <header className="md:hidden sticky top-0 z-30 flex items-center gap-3 border-b border-void-700 bg-void-900/90 px-4 py-3 backdrop-blur-sm">
                <Logo className="h-6 w-auto" />
                <a
                  href="/app"
                  className="ml-auto rounded-full bg-[#22C55E] px-4 py-1.5 text-xs font-bold text-void-950 shadow-[0_0_18px_-4px_#22C55E] active:scale-95"
                >
                  ⬇ Download App
                </a>
              </header>
              <EmergencyBanner />
              <SocialBar />
              <TopBanner />
              <main className="flex-1">{children}</main>
              <SiteFooter />
            </div>
          </div>
          <MobileNav />
          <UpdatePopup />
          <CookieNotice />
        </Providers>
        <ViewBeacon />
        <Analytics />
      </body>
    </html>
  );
}
