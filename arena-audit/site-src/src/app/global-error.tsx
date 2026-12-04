"use client";

// Last-resort boundary: catches errors in the root layout itself, so it
// must render its own <html>/<body> and can't rely on app styles/providers.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#07090C", color: "#E6E9EF", fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <div style={{ maxWidth: 480, margin: "0 auto", padding: "96px 24px", textAlign: "center" }}>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>Arena Live is having a moment</h1>
          <p style={{ marginTop: 8, fontSize: 14, color: "#8A93A6" }}>Please try again in a few seconds.</p>
          <button
            onClick={reset}
            style={{ marginTop: 24, padding: "10px 18px", borderRadius: 8, border: 0, background: "#3DDCFF", color: "#07090C", fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
