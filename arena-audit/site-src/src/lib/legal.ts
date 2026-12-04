import "server-only";

// Operator details shown on the legal pages (Imprint, Privacy, DMCA).
// EU law (DDG §5, DSA Art. 11/12, GDPR Art. 13) requires a reachable
// operator identity and contact address. Read at request time (getters),
// and deliberately NOT prefixed NEXT_PUBLIC_, so values set in
// wrangler.toml work without a rebuild.
export const LEGAL = {
  siteName: "Arena Live",
  lastUpdated: "2 October 2026",
  get operatorName() {
    return process.env.LEGAL_NAME || "[Operator name]";
  },
  get address() {
    return process.env.LEGAL_ADDRESS || "[Street, postcode, city, country]";
  },
  get contactEmail() {
    return process.env.CONTACT_EMAIL || "contact@example.com";
  },
  get dmcaEmail() {
    return process.env.DMCA_EMAIL || process.env.CONTACT_EMAIL || "dmca@example.com";
  },
};
