import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Support Arena Live | Donate",
  description: "Help keep Arena Live free for everyone. Support the servers and streams that power live football and sports channels.",
  alternates: { canonical: "/donate" },
  openGraph: { title: "Support Arena Live | Donate", description: "Help keep Arena Live free for everyone. Support the servers and streams that power live football and sports channels.", url: "/donate" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
