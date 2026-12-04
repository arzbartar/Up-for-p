import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { LEGAL } from "@/lib/legal";


export const metadata: Metadata = {
  title: "Terms of Use | Arena Live",
  description: "The rules for using Arena Live.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <h2>1. The service</h2>
      <p>
        {LEGAL.siteName} provides a video player, live chat, results and an archive. Stream links are added manually by
        administrators. We do not host video content ourselves.
      </p>
      <h2>2. Accounts</h2>
      <p>
        You must be at least 16 years old. Keep your password safe; you are responsible for activity on your account.
        Invite codes are personal; abuse of invites may lead to suspension.
      </p>
      <h2>3. Chat rules</h2>
      <ul>
        <li>No hate speech, harassment, threats or illegal content.</li>
        <li>No spam, advertising or links to malware.</li>
        <li>Moderators may delete messages and mute or suspend accounts.</li>
      </ul>
      <p>You can report any message from the chat. Reports are reviewed by moderators.</p>
      <h2>4. Copyright</h2>
      <p>
        We respect intellectual property. If you believe content linked on {LEGAL.siteName} infringes your rights, see our{" "}
        <Link href="/dmca">DMCA / Takedown</Link> page.
      </p>
      <h2>5. No warranty</h2>
      <p>The service is provided “as is”, without guarantee of availability or stream quality.</p>
      <h2>6. Contact</h2>
      <p>
        <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
      </p>
    </LegalPage>
  );
}
