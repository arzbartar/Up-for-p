import { permanentRedirect } from "next/navigation";

// The landing page has been folded into /matches (hero slider now sits at
// the top of the matches list, so there's no separate home page anymore).
// Kept as a redirect so "/" and any old links/bookmarks still work.
export default function HomeRedirect() {
  permanentRedirect("/matches");
}
