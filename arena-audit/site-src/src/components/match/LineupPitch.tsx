import type { DetailPlayer } from "@/lib/fotmob/detail";

// Varzesh3/FotMob-style SHARED pitch: one full pitch, the two teams facing
// each other. Desktop = horizontal pitch (home attacks right, away attacks
// left). Mobile = the same pitch rotates to vertical (home attacks up,
// away attacks down) — implemented by rendering the pitch once and using
// aspect-ratio + a media-query-free trick: coordinates are computed in JS
// for both orientations? No — pure CSS can't rotate absolute coords, so we
// render TWO wrappers and toggle with Tailwind's hidden/block classes.
// Only ONE of them renders visibly; both are cheap server-rendered markup.
//
// FotMob x/y: x = 0..1 across the team's own goal width, y = 0 (own goal)
// .. 1 (opponent goal). Player portraits will replace the number circles
// later — layout already reserves the round slot.

interface Strings { probable: string; coach: string; bench: string; formation: string; noLineup: string; subs: string; home: string; away: string }
const STRINGS: Record<string, Strings> = {
  en: { probable: "Possible / last starting XI", coach: "Coach", bench: "Bench", formation: "Formation", noLineup: "Line-up not announced yet.", subs: "Substitutes", home: "Home", away: "Away" },
  fa: { probable: "ترکیب احتمالی / آخرین ترکیب", coach: "سرمربی", bench: "ذخیره‌ها", formation: "سیستم", noLineup: "ترکیب هنوز اعلام نشده است.", subs: "جایگزین‌ها", home: "میزبان", away: "مهمان" },
  ar: { probable: "التشكيل المتوقع / الأخير", coach: "المدرب", bench: "البدلاء", formation: "الخطة", noLineup: "لم يُعلن التشكيل بعد.", subs: "البدلاء", home: "المضيف", away: "الضيف" },
};

interface TeamSide { name: string; formation: string | null; coach: string | null; players: DetailPlayer[]; bench: DetailPlayer[]; accent: string }

// FotMob y = 0 (own goal) .. 1 (opponent goal) spans the FULL pitch, but on a
// shared pitch each team is COMPRESSED into its own half: the team's own goal
// sits on the boundary edge and its attackers reach the halfway line.
// Horizontal: home owns the LEFT half (own goal = left edge, attackers reach
// the halfway line); away owns the RIGHT half mirrored.
// depth 0 → own goal edge, depth 1 → halfway line.
function mapHorizontal(p: DetailPlayer, side: "left" | "right") {
  const x = typeof p.x === "number" ? p.x : 0.5;
  const y = typeof p.y === "number" ? p.y : 0.5;
  const across = Math.min(92, Math.max(8, x * 100)); // vertical position on screen
  const depth = Math.min(1, Math.max(0, y));
  const EDGE = 4, MID = 50; // own-goal edge and halfway line (%)
  const left = side === "left" ? EDGE + depth * (MID - EDGE) : 100 - (EDGE + depth * (MID - EDGE));
  return { left: `${left}%`, top: `${across}%` };
}

// Vertical: home owns the BOTTOM half (own goal = bottom edge, attackers reach
// halfway); away owns the TOP half mirrored.
function mapVertical(p: DetailPlayer, side: "bottom" | "top") {
  const x = typeof p.x === "number" ? p.x : 0.5;
  const y = typeof p.y === "number" ? p.y : 0.5;
  const across = Math.min(92, Math.max(8, x * 100));
  const depth = Math.min(1, Math.max(0, y));
  const EDGE = 4, MID = 50;
  const top = side === "bottom" ? 100 - (EDGE + depth * (MID - EDGE)) : EDGE + depth * (MID - EDGE);
  return { left: `${across}%`, top: `${top}%` };
}

function Dot({ p, accent, pos }: { p: DetailPlayer; accent: string; pos: { left: string; top: string } }) {
  return (
    <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={pos}>
      <span
        className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white shadow-md ring-2 ring-white/70 md:h-9 md:w-9"
        style={{ backgroundColor: accent }}
      >
        {p.shirt ?? ""}
      </span>
      <span className="mt-1 max-w-[86px] truncate rounded bg-black/70 px-1.5 py-0.5 text-[10px] leading-tight text-white" title={p.name}>
        {/* FotMob display rule: last name on the pitch (Cristiano Ronaldo → Ronaldo); single-name players keep their name */}
        {p.lastName ?? p.name}
      </span>
    </div>
  );
}

function Markings({ vertical }: { vertical: boolean }) {
  const line = "absolute border-2 border-white/70";
  return (
    <div className="pointer-events-none absolute inset-0">
      {/* outer boundary */}
      <div className={`${line} inset-x-2.5 inset-y-2.5 rounded-sm`} />
      {/* halfway line + center circle */}
      {vertical ? (
        <>
          <div className={`${line} left-2.5 right-2.5 top-1/2 h-0 border-t border-b-0 -translate-y-1/2`} style={{ borderTopWidth: 2 }} />
          <div className="absolute left-1/2 top-1/2 h-[14%] w-[24%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70" />
          {/* penalty boxes top & bottom */}
          <div className={`${line} top-2.5 left-1/2 h-[13%] w-[54%] -translate-x-1/2 border-t-0`} />
          <div className={`${line} top-2.5 left-1/2 h-[6%] w-[28%] -translate-x-1/2 border-t-0`} />
          <div className={`${line} bottom-2.5 left-1/2 h-[13%] w-[54%] -translate-x-1/2 border-b-0`} />
          <div className={`${line} bottom-2.5 left-1/2 h-[6%] w-[28%] -translate-x-1/2 border-b-0`} />
        </>
      ) : (
        <>
          <div className="absolute left-1/2 top-2.5 bottom-2.5 w-0.5 -translate-x-1/2 bg-white/70" />
          <div className="absolute left-1/2 top-1/2 h-[26%] w-[10%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70" />
          {/* penalty boxes left & right */}
          <div className={`${line} left-2.5 top-1/2 w-[11%] h-[50%] -translate-y-1/2 border-l-0`} />
          <div className={`${line} left-2.5 top-1/2 w-[5%] h-[26%] -translate-y-1/2 border-l-0`} />
          <div className={`${line} right-2.5 top-1/2 w-[11%] h-[50%] -translate-y-1/2 border-r-0`} />
          <div className={`${line} right-2.5 top-1/2 w-[5%] h-[26%] -translate-y-1/2 border-r-0`} />
        </>
      )}
    </div>
  );
}

function PitchBg({ vertical, children, aspect }: { vertical: boolean; children: React.ReactNode; aspect: string }) {
  return (
    <div
      className={`relative w-full ${aspect} overflow-hidden`}
      style={{ background: "linear-gradient(180deg, #157347 0%, #1b8a55 50%, #157347 100%)" }}
      data-vertical={vertical}
    >
      <div
        className="absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage: vertical
            ? "repeating-linear-gradient(180deg, #ffffff 0 22px, transparent 22px 44px)"
            : "repeating-linear-gradient(90deg, #ffffff 0 34px, transparent 34px 68px)",
        }}
      />
      <Markings vertical={vertical} />
      {children}
    </div>
  );
}

function teamOf(name: string, lineup: { formation: string | null; coach: string | null; players: DetailPlayer[]; bench: DetailPlayer[] } | null, accent: string): TeamSide | null {
  if (!lineup || !lineup.players.length) return null;
  return { name, formation: lineup.formation, coach: lineup.coach, players: lineup.players.slice(0, 11), bench: lineup.bench ?? [], accent };
}

export function LineupPitch({
  home,
  away,
  locale,
  homeLogo,
  awayLogo,
}: {
  home: { name: string; lineup: { formation: string | null; coach: string | null; players: DetailPlayer[]; bench: DetailPlayer[] } | null };
  away: { name: string; lineup: { formation: string | null; coach: string | null; players: DetailPlayer[]; bench: DetailPlayer[] } | null };
  locale: "en" | "fa" | "ar";
  homeLogo?: string | null;
  awayLogo?: string | null;
}) {
  const strings = STRINGS[locale];
  const rtl = locale === "fa" || locale === "ar";
  const H = teamOf(home.name, home.lineup, "#d81f26");
  const A = teamOf(away.name, away.lineup, "#1d4ed8");
  if (!H || !A) {
    return (
      <div className="rounded-2xl border border-void-700 bg-void-900/60 p-6 text-center text-xs text-mist-700">
        {strings.noLineup}
      </div>
    );
  }

  // Desktop: horizontal shared pitch. Mobile: vertical shared pitch.
  // Both are rendered; hidden/block toggles which one shows — server-rendered,
  // no JS, and identical data.
  return (
    <section className="space-y-3" dir={rtl ? "rtl" : "ltr"}>
      <h2 className="font-display text-lg text-mist-100">{strings.probable}</h2>

      {/* score-style header */}
      <div className="flex items-center justify-center gap-3 rounded-xl border border-void-700 bg-void-900 px-4 py-2.5 text-sm">
        <span className="flex items-center gap-2 font-semibold text-mist-100">
          {homeLogo ? <img src={homeLogo} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" /> : <span className="h-3 w-3 rounded-full" style={{ background: H.accent }} />}
          {H.name}
          {H.formation ? <span className="text-xs font-normal text-mist-700">({H.formation})</span> : null}
        </span>
        <span className="text-mist-700">vs</span>
        <span className="flex items-center gap-2 font-semibold text-mist-100">
          {A.formation ? <span className="text-xs font-normal text-mist-700">({A.formation})</span> : null}
          {A.name}
          {awayLogo ? <img src={awayLogo} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" /> : <span className="h-3 w-3 rounded-full" style={{ background: A.accent }} />}
        </span>
      </div>

      {/* DESKTOP — horizontal pitch */}
      <div className="hidden md:block">
        <PitchBg vertical={false} aspect="aspect-[16/10]">
          {H.players.map((p, i) => (
            <Dot key={`h${p.id ?? i}`} p={p} accent={H.accent} pos={mapHorizontal(p, "left")} />
          ))}
          {A.players.map((p, i) => (
            <Dot key={`a${p.id ?? i}`} p={p} accent={A.accent} pos={mapHorizontal(p, "right")} />
          ))}
        </PitchBg>
      </div>

      {/* MOBILE — vertical pitch */}
      <div className="md:hidden">
        <PitchBg vertical={true} aspect="aspect-[3/5]">
          {A.players.map((p, i) => (
            <Dot key={`av${p.id ?? i}`} p={p} accent={A.accent} pos={mapVertical(p, "top")} />
          ))}
          {H.players.map((p, i) => (
            <Dot key={`hv${p.id ?? i}`} p={p} accent={H.accent} pos={mapVertical(p, "bottom")} />
          ))}
        </PitchBg>
      </div>

      {/* coaches + benches */}
      <div className="grid grid-cols-1 gap-3 text-xs text-mist-700 sm:grid-cols-2">
        <div className="rounded-xl border border-void-700 bg-void-900 px-4 py-2.5">
          <p>
            {strings.coach}: <strong className="text-mist-300">{H.coach ?? "—"}</strong>
          </p>
          {H.bench.length > 0 && (
            <p className="mt-1 leading-5">
              {strings.subs}: <span className="text-mist-500">{H.bench.map((b) => b.name).join(" · ")}</span>
            </p>
          )}
        </div>
        <div className="rounded-xl border border-void-700 bg-void-900 px-4 py-2.5">
          <p>
            {strings.coach}: <strong className="text-mist-300">{A.coach ?? "—"}</strong>
          </p>
          {A.bench.length > 0 && (
            <p className="mt-1 leading-5">
              {strings.subs}: <span className="text-mist-500">{A.bench.map((b) => b.name).join(" · ")}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
