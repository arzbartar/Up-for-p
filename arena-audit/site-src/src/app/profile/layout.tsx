import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your Profile | Arena Live",
  description: "Your Arena Live profile.",
  robots: { index: false, follow: true },
  openGraph: { title: "Your Profile | Arena Live", description: "Your Arena Live profile." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
