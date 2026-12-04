import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Sports & TV Channels Online | Arena Live",
  description: "Free live sports channels and TV channels online: sport, news, movies and music, streaming 24/7 in HD on Arena Live.",
  alternates: { canonical: "/channels" },
  openGraph: { title: "Live Sports & TV Channels Online | Arena Live", description: "Free live sports channels and TV channels online: sport, news, movies and music, streaming 24/7 in HD on Arena Live.", url: "/channels" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
