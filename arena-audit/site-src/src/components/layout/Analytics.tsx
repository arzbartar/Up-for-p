import Script from "next/script";

/**
 * Cloudflare Web Analytics: cookieless, no personal data, GDPR-friendly,
 * so it needs no consent banner. Set CF_BEACON_TOKEN (from
 * Cloudflare dashboard → Analytics & Logs → Web Analytics) to enable.
 */
export function Analytics() {
  const token = process.env.CF_BEACON_TOKEN;
  if (!token) return null;
  return (
    <Script
      src="https://static.cloudflareinsights.com/beacon.min.js"
      strategy="afterInteractive"
      data-cf-beacon={JSON.stringify({ token })}
    />
  );
}
