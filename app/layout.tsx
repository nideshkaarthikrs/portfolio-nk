import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { Dive } from "@/components/dive";
import { Nav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { SmoothScroll } from "@/components/smooth-scroll";
import { WaterStage } from "@/components/water/water-stage";
import { firstLight } from "@/lib/water/clock";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const zodiak = localFont({
  src: [
    { path: "./fonts/zodiak-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/zodiak-500-normal.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-zodiak",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s — ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${zodiak.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: firstLight() }} />
      </head>
      <body className="flex min-h-full flex-col text-ink">
        <a
          href="#main"
          className="fixed top-3 left-3 z-[60] -translate-y-24 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-on-accent focus-visible:translate-y-0"
        >
          Skip to content
        </a>
        <SmoothScroll>
          <WaterStage />
          <Nav />
          <main id="main" className="flex-1">{children}</main>
          <Footer />
          <Dive />
        </SmoothScroll>
      </body>
    </html>
  );
}
