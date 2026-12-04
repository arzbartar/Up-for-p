import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/layout/LegalPage";
import { LEGAL } from "@/lib/legal";


export const metadata: Metadata = {
  title: "Privacy Policy | Arena Live",
  description: "How Arena Live collects, uses and protects your personal data under the GDPR.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what personal data {LEGAL.siteName} processes, why, and what rights you have under the EU
        General Data Protection Regulation (GDPR).
      </p>

      <h2>1. Controller</h2>
      <p>
        {LEGAL.operatorName}
        <br />
        {LEGAL.address}
        <br />
        Email: <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
      </p>

      <h2>2. What we collect</h2>
      <ul>
        <li><strong>Account data:</strong> username, a salted password hash (never the password itself), optional display name, your invite code and who invited you.</li>
        <li><strong>Google sign-in (optional):</strong> your Google account ID and email address.</li>
        <li><strong>Activity:</strong> chat messages you post, matches you follow, and a short-lived “currently watching” timestamp used for the live viewer count.</li>
        <li><strong>Security logs:</strong> your IP address is used as a rate-limit key against brute-force and spam, and is deleted within 24 hours.</li>
        <li><strong>Analytics:</strong> we use Cloudflare Web Analytics, which does not use cookies, does not fingerprint you and does not store personal data.</li>
      </ul>

      <h2>3. Why (legal basis)</h2>
      <ul>
        <li>Providing your account, chat and follows: performance of a contract (Art. 6(1)(b) GDPR).</li>
        <li>Security, abuse prevention and moderation: legitimate interest (Art. 6(1)(f) GDPR).</li>
        <li>Aggregated, anonymous analytics: legitimate interest (Art. 6(1)(f) GDPR).</li>
      </ul>

      <h2>4. Cookies</h2>
      <p>
        We only set strictly necessary cookies: a signed session cookie (<code>live_session</code>, 30 days) that keeps
        you logged in, and a short-lived cookie during Google sign-in. These are exempt from consent under the ePrivacy
        Directive. We do not use advertising or tracking cookies.
      </p>

      <h2>5. Processors</h2>
      <ul>
        <li><strong>Cloudflare, Inc.</strong>: hosting, CDN and cookieless analytics.</li>
        <li><strong>Supabase, Inc.</strong>: database hosting.</li>
        <li><strong>Google LLC</strong>: only if you choose “Sign in with Google”.</li>
      </ul>
      <p>
        Some of these providers may process data outside the EU/EEA. Transfers are covered by the EU-US Data Privacy
        Framework and/or Standard Contractual Clauses.
      </p>

      <h2>6. How long we keep it</h2>
      <p>
        Account data is kept until you delete your account. Chat messages, follows and presence are deleted together
        with your account. Rate-limit records are deleted within 24 hours.
      </p>

      <h2>7. Your rights</h2>
      <p>
        You have the right to access, rectify, delete, restrict or port your data and to object to processing. You can
        delete your account and all associated data yourself at any time on your{" "}
        <Link href="/profile">Profile</Link> page. For anything else, email{" "}
        <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>. You also have the right to lodge a complaint
        with your local data protection authority.
      </p>

      <h2>8. Children</h2>
      <p>Arena Live is not intended for children under 16. We do not knowingly collect data from them.</p>
    </LegalPage>
  );
}
