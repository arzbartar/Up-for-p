import type { Metadata } from "next";
import { LegalPage } from "@/components/layout/LegalPage";
import { LEGAL } from "@/lib/legal";


export const metadata: Metadata = {
  title: "Imprint / Impressum | Arena Live",
  description: "Legal operator information for Arena Live.",
  alternates: { canonical: "/imprint" },
};

export default function ImprintPage() {
  return (
    <LegalPage title="Imprint / Impressum">
      <p>Information according to § 5 DDG (Germany) and Art. 12 DSA (EU).</p>
      <h2>Operator / Anbieter</h2>
      <p>
        {LEGAL.operatorName}
        <br />
        {LEGAL.address}
      </p>
      <h2>Contact / Kontakt</h2>
      <p>
        Email / E-Mail: <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
      </p>
      <h2>Single point of contact (DSA)</h2>
      <p>
        Authorities and users can reach us at <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a> in
        English or German.
      </p>
      <h2>Responsible for content / Verantwortlich i.S.d. § 18 Abs. 2 MStV</h2>
      <p>{LEGAL.operatorName}, address as above.</p>
    </LegalPage>
  );
}
