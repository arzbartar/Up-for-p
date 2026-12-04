import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In | Arena Live",
  description: "Sign in to Arena Live to watch live football and sports channels.",
  robots: { index: false, follow: true },
  openGraph: { title: "Sign In | Arena Live", description: "Sign in to Arena Live to watch live football and sports channels." },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
