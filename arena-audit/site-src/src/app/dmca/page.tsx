import type { Metadata } from "next";
import { LegalPage } from "@/components/layout/LegalPage";
import { LEGAL } from "@/lib/legal";


export const metadata: Metadata = {
  title: "DMCA & Copyright Takedown | Arena Live",
  description: "How rights holders can request removal of content from Arena Live.",
  alternates: { canonical: "/dmca" },
};

export default function DmcaPage() {
  return (
    <LegalPage title="DMCA & Copyright Takedown">
      <p>
        {LEGAL.siteName} does not host video files. Stream links are added manually by administrators. If you are a
        rights holder (or authorised to act for one) and believe a link on this site infringes your rights, send a
        notice and we will remove it, normally within 24 hours.
      </p>
      <h2>Send your notice to</h2>
      <p>
        <a href={`mailto:${LEGAL.dmcaEmail}`}>{LEGAL.dmcaEmail}</a>
      </p>
      <h2>Please include</h2>
      <ol>
        <li>Your name, organisation and contact details.</li>
        <li>The work you own (e.g. the broadcast or channel).</li>
        <li>The exact URL(s) on {LEGAL.siteName} you want removed.</li>
        <li>A statement that you have a good-faith belief the use is not authorised.</li>
        <li>A statement that the information is accurate and that you are the rights holder or authorised to act for them.</li>
        <li>Your physical or electronic signature.</li>
      </ol>
      <p>
        This process also serves as our notice-and-action mechanism under Art. 16 of the EU Digital Services Act. Repeat
        infringements lead to the source being permanently blocked.
      </p>
    </LegalPage>
  );
}
