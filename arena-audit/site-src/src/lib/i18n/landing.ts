// Localized SEO landing pages for the main European audiences.
// The app UI itself stays English; these pages give Google a native-language
// entry point ("fußball live stream", "partido en vivo", ...) that links into
// the real match pages. Each one is wired up with hreflang alternates.

export const LANDING_LOCALES = ["de", "fr", "es", "it", "nl", "pt", "fa", "ar"] as const;
export type LandingLocale = (typeof LANDING_LOCALES)[number];

export interface LandingCopy {
  htmlLang: string;
  ogLocale: string;
  timeZone: string;
  title: string;
  description: string;
  keywords: string[];
  h1: string;
  intro: string;
  liveNow: string;
  upcoming: string;
  noMatches: string;
  watch: string;
  allMatches: string;
  features: { title: string; text: string }[];
  faqTitle: string;
  /** Optional SEO paragraph rendered at the bottom of the landing page. */
  seoText?: string;
  faq: { q: string; a: string }[];
}

export const LANDING: Record<LandingLocale, LandingCopy> = {
  de: {
    htmlLang: "de",
    ogLocale: "de_DE",
    timeZone: "Europe/Berlin",
    title: "Fußball Live Stream heute kostenlos in HD | Arena Live",
    description:
      "Fußball live im Stream: Bundesliga, Champions League, Premier League und mehr. Anstoßzeiten, Ergebnisse und Tabellen auf Arena Live.",
    keywords: ["fußball live stream", "fußball live heute", "bundesliga live stream", "champions league live", "fußball online schauen"],
    h1: "Fußball live im Stream",
    intro:
      "Alle Spiele des Tages an einem Ort: Anstoßzeiten in deiner Zeitzone, Ergebnisse und Tabellen der großen europäischen Ligen.",
    liveNow: "Jetzt live",
    upcoming: "Nächste Spiele",
    noMatches: "Gerade keine Spiele geplant. Schau bald wieder vorbei.",
    watch: "Ansehen",
    allMatches: "Alle Spiele ansehen",
    features: [
      { title: "HD & SD", text: "Wechsle die Qualität je nach Verbindung, auf Handy, Laptop oder Smart-TV." },
      { title: "Lokale Zeiten", text: "Alle Anstoßzeiten automatisch in deiner Zeitzone." },
      { title: "Ergebnisse & Tabellen", text: "Aktuelle Resultate und Tabellen von Bundesliga, LaLiga, Serie A, Premier League und mehr." },
    ],
    faqTitle: "Häufige Fragen",
    faq: [
      { q: "Ist Arena Live kostenlos?", a: "Ja. Du brauchst nur ein Konto mit einem Einladungscode, Kosten entstehen keine." },
      { q: "Auf welchen Geräten funktioniert es?", a: "Im Browser auf Smartphone, Tablet, Laptop und Smart-TV, ohne App-Installation." },
      { q: "In welcher Zeitzone stehen die Anstoßzeiten?", a: "Die Zeiten werden automatisch in deiner lokalen Zeitzone angezeigt." },
    ],
  },
  fr: {
    htmlLang: "fr",
    ogLocale: "fr_FR",
    timeZone: "Europe/Paris",
    title: "Foot en direct streaming gratuit en HD | Arena Live",
    description:
      "Regardez le foot en direct : Ligue 1, Ligue des Champions, Premier League et plus. Horaires, résultats et classements sur Arena Live.",
    keywords: ["foot en direct", "match en direct streaming", "ligue 1 en direct", "ligue des champions direct", "regarder foot en ligne"],
    h1: "Le foot en direct en streaming",
    intro:
      "Tous les matchs du jour au même endroit : horaires dans votre fuseau, résultats et classements des grands championnats européens.",
    liveNow: "En direct",
    upcoming: "Prochains matchs",
    noMatches: "Aucun match prévu pour le moment. Revenez bientôt.",
    watch: "Regarder",
    allMatches: "Voir tous les matchs",
    features: [
      { title: "HD & SD", text: "Changez de qualité selon votre connexion, sur mobile, ordinateur ou Smart TV." },
      { title: "Horaires locaux", text: "Les horaires s'affichent automatiquement dans votre fuseau horaire." },
      { title: "Résultats & classements", text: "Scores et classements à jour : Ligue 1, LaLiga, Serie A, Premier League et plus." },
    ],
    faqTitle: "Questions fréquentes",
    faq: [
      { q: "Arena Live est-il gratuit ?", a: "Oui. Il suffit d'un compte créé avec un code d'invitation, sans aucun paiement." },
      { q: "Sur quels appareils ça marche ?", a: "Dans le navigateur sur smartphone, tablette, ordinateur et Smart TV, sans installer d'application." },
      { q: "Dans quel fuseau horaire sont les horaires ?", a: "Les horaires s'affichent automatiquement dans votre fuseau local." },
    ],
  },
  es: {
    htmlLang: "es",
    ogLocale: "es_ES",
    timeZone: "Europe/Madrid",
    title: "Fútbol en vivo online gratis en HD | Arena Live",
    description:
      "Ver fútbol en vivo: LaLiga, Champions League, Premier League y más. Horarios, resultados y clasificaciones en Arena Live.",
    keywords: ["fútbol en vivo", "partido en vivo", "ver fútbol online", "laliga en directo", "champions en vivo"],
    h1: "Fútbol en vivo online",
    intro:
      "Todos los partidos del día en un solo sitio: horarios en tu zona horaria, resultados y clasificaciones de las grandes ligas europeas.",
    liveNow: "En directo",
    upcoming: "Próximos partidos",
    noMatches: "No hay partidos programados ahora mismo. Vuelve pronto.",
    watch: "Ver",
    allMatches: "Ver todos los partidos",
    features: [
      { title: "HD y SD", text: "Cambia la calidad según tu conexión, en móvil, portátil o Smart TV." },
      { title: "Horarios locales", text: "Los horarios se muestran automáticamente en tu zona horaria." },
      { title: "Resultados y clasificaciones", text: "Marcadores y tablas al día: LaLiga, Serie A, Bundesliga, Premier League y más." },
    ],
    faqTitle: "Preguntas frecuentes",
    faq: [
      { q: "¿Arena Live es gratis?", a: "Sí. Solo necesitas una cuenta creada con un código de invitación, sin pagos." },
      { q: "¿En qué dispositivos funciona?", a: "En el navegador del móvil, tablet, portátil y Smart TV, sin instalar ninguna app." },
      { q: "¿En qué zona horaria están los horarios?", a: "Los horarios se muestran automáticamente en tu zona horaria local." },
    ],
  },
  it: {
    htmlLang: "it",
    ogLocale: "it_IT",
    timeZone: "Europe/Rome",
    title: "Calcio in diretta streaming gratis in HD | Arena Live",
    description:
      "Guarda il calcio in diretta: Serie A, Champions League, Premier League e altro. Orari, risultati e classifiche su Arena Live.",
    keywords: ["calcio in diretta", "partita in diretta streaming", "serie a diretta", "champions league diretta", "vedere calcio online"],
    h1: "Calcio in diretta streaming",
    intro:
      "Tutte le partite del giorno in un unico posto: orari nel tuo fuso, risultati e classifiche dei principali campionati europei.",
    liveNow: "In diretta",
    upcoming: "Prossime partite",
    noMatches: "Nessuna partita in programma al momento. Torna presto.",
    watch: "Guarda",
    allMatches: "Vedi tutte le partite",
    features: [
      { title: "HD e SD", text: "Cambia qualità in base alla connessione, su smartphone, PC o Smart TV." },
      { title: "Orari locali", text: "Gli orari sono mostrati automaticamente nel tuo fuso orario." },
      { title: "Risultati e classifiche", text: "Punteggi e classifiche aggiornati: Serie A, LaLiga, Bundesliga, Premier League e altro." },
    ],
    faqTitle: "Domande frequenti",
    faq: [
      { q: "Arena Live è gratuito?", a: "Sì. Basta un account creato con un codice invito, senza pagamenti." },
      { q: "Su quali dispositivi funziona?", a: "Nel browser su smartphone, tablet, PC e Smart TV, senza installare app." },
      { q: "In che fuso orario sono gli orari?", a: "Gli orari vengono mostrati automaticamente nel tuo fuso orario locale." },
    ],
  },
  nl: {
    htmlLang: "nl",
    ogLocale: "nl_NL",
    timeZone: "Europe/Amsterdam",
    title: "Voetbal live stream gratis in HD | Arena Live",
    description:
      "Kijk voetbal live: Eredivisie, Champions League, Premier League en meer. Aftraptijden, uitslagen en standen op Arena Live.",
    keywords: ["voetbal live stream", "voetbal live kijken", "eredivisie live", "champions league live", "voetbal online kijken"],
    h1: "Voetbal live kijken",
    intro:
      "Alle wedstrijden van vandaag op één plek: aftraptijden in jouw tijdzone, uitslagen en standen van de grote Europese competities.",
    liveNow: "Nu live",
    upcoming: "Komende wedstrijden",
    noMatches: "Er staan nu geen wedstrijden gepland. Kom snel terug.",
    watch: "Kijken",
    allMatches: "Alle wedstrijden bekijken",
    features: [
      { title: "HD & SD", text: "Wissel van kwaliteit op basis van je verbinding, op telefoon, laptop of smart-tv." },
      { title: "Lokale tijden", text: "Alle aftraptijden automatisch in jouw tijdzone." },
      { title: "Uitslagen & standen", text: "Actuele scores en standen: Eredivisie, LaLiga, Serie A, Premier League en meer." },
    ],
    faqTitle: "Veelgestelde vragen",
    faq: [
      { q: "Is Arena Live gratis?", a: "Ja. Je hebt alleen een account met een uitnodigingscode nodig, zonder kosten." },
      { q: "Op welke apparaten werkt het?", a: "In de browser op telefoon, tablet, laptop en smart-tv, zonder app te installeren." },
      { q: "In welke tijdzone staan de tijden?", a: "De tijden worden automatisch in jouw lokale tijdzone getoond." },
    ],
  },
  pt: {
    htmlLang: "pt",
    ogLocale: "pt_PT",
    timeZone: "Europe/Lisbon",
    title: "Futebol em direto online grátis em HD | Arena Live",
    description:
      "Veja futebol em direto: Liga Portugal, Champions League, Premier League e mais. Horários, resultados e classificações na Arena Live.",
    keywords: ["futebol em direto", "jogo em direto online", "ver futebol online", "liga portugal direto", "champions em direto"],
    h1: "Futebol em direto online",
    intro:
      "Todos os jogos do dia num só lugar: horários no seu fuso, resultados e classificações das grandes ligas europeias.",
    liveNow: "Em direto",
    upcoming: "Próximos jogos",
    noMatches: "Não há jogos agendados neste momento. Volte em breve.",
    watch: "Ver",
    allMatches: "Ver todos os jogos",
    features: [
      { title: "HD e SD", text: "Mude a qualidade conforme a ligação, no telemóvel, portátil ou Smart TV." },
      { title: "Horários locais", text: "Os horários são mostrados automaticamente no seu fuso horário." },
      { title: "Resultados e classificações", text: "Resultados e tabelas atualizados: Liga Portugal, LaLiga, Serie A, Premier League e mais." },
    ],
    faqTitle: "Perguntas frequentes",
    faq: [
      { q: "A Arena Live é grátis?", a: "Sim. Basta uma conta criada com um código de convite, sem pagamentos." },
      { q: "Em que dispositivos funciona?", a: "No navegador do telemóvel, tablet, portátil e Smart TV, sem instalar aplicações." },
      { q: "Em que fuso horário estão os horários?", a: "Os horários são mostrados automaticamente no seu fuso horário local." },
    ],
  },

  ar: {
    htmlLang: "ar",
    ogLocale: "ar_SA",
    timeZone: "Asia/Riyadh",
    title: "أرينا لايف مباريات بث مباشر مجاناً بجودة HD",
    description:
      "أرينا لايف: شاهد مباريات اليوم بث مباشر مجاناً بجودة HD — دوري أبطال أوروبا، الدوري الإنجليزي والليغا. مواعيد المباريات، النتائج والترتيب وأرينا لايف لبث المباريات بدون تقطيع.",
    keywords: ["أرينا لايف", "ارينا لايف مباريات", "أرينا لايف لبث المباريات", "بث مباشر", "مباريات اليوم بث مباشر", "أرينا لايف سبورت", "دوري أبطال أوروبا بث مباشر"],
    h1: "بث مباشر للمباريات، مجاناً وبجودة HD",
    intro:
      "كل مباريات اليوم في مكان واحد: مواعيد المباريات بتوقيتك المحلي، النتائج المباشرة وترتيب الدوريات الكبرى.",
    liveNow: "يُبثّ الآن مباشرة",
    upcoming: "المباريات القادمة",
    noMatches: "لا توجد مباريات مجدولة حالياً. عد قريباً.",
    watch: "شاهد",
    allMatches: "عرض جميع المباريات",
    features: [
      { title: "جودة HD و SD", text: "بدّل الجودة حسب سرعة اتصالك — على الهاتف، الحاسوب أو التلفاز الذكي." },
      { title: "مواعيد محلية", text: "مواعيد المباريات تُعرض تلقائياً بتوقيتك المحلي." },
      { title: "النتائج والترتيب", text: "نتائج حية وترتيب محدَّث لدوري أبطال أوروبا والدوريات الكبرى وأكثر." },
    ],
    faqTitle: "الأسئلة الشائعة",
    faq: [
      { q: "هل أرينا لايف مجاني؟", a: "نعم. يكفي إنشاء حساب برمز دعوة، دون أي دفع." },
      { q: "على أي أجهزة يعمل؟", a: "في المتصفح على الهاتف، الجهاز اللوحي، الحاسوب والتلفاز الذكي — دون تثبيت أي تطبيق." },
      { q: "بأي توقيت تُعرض المواعيد؟", a: "تُعرض المواعيد تلقائياً بتوقيتك المحلي." },
      { q: "كيف أشاهد مباراة اليوم بث مباشر؟", a: "افتح أرينا لايف، اختر المباراة من قائمة مباريات اليوم وشاهدها مباشرة بجودة HD." },
    ],
    seoText:
      "أرينا لايف منصة عربية لمشاهدة مباريات اليوم بث مباشر بجودة عالية: دوري أبطال أوروبا، الدوري الإنجليزي الممتاز، الليغا الإسبانية، الدوري الإيطالي والدوري الألماني، إضافة إلى الدوريات العربية. تجد هنا مواعيد المباريات بتوقيتك المحلي، النتائج المباشرة، ترتيب الفرق وملخصات المباريات بعد نهايتها. البث مجاني بالكامل ويعمل على الهاتف والحاسوب دون تثبيت أي تطبيق.",
  },

  fa: {
    htmlLang: "fa",
    ogLocale: "fa_IR",
    timeZone: "Asia/Tehran",
    title: "پخش زنده فوتبال رایگان با کیفیت HD | آرنا لایو",
    description:
      "پخش زنده و رایگان بازی‌های فوتبال: لیگ قهرمانان اروپا، لیگ‌های بزرگ اروپا و بیشتر. زمان بازی‌ها، چت زنده، نتایج و جداول در آرنا لایو.",
    keywords: ["پخش زنده فوتبال", "پخش آنلاین فوتبال", "نتیجه زنده فوتبال", "لیگ قهرمانان اروپا زنده", "تماشای فوتبال آنلاین"],
    h1: "پخش زنده فوتبال، رایگان و با کیفیت HD",
    intro:
      "همه بازی‌های امروز یک‌جا: زمان شروع به وقت تهران، چت زنده در طول بازی، نتایج و جداول لیگ‌های بزرگ اروپا.",
    liveNow: "در حال پخش زنده",
    upcoming: "بازی‌های پیش رو",
    noMatches: "در حال حاضر بازی‌ای در برنامه نیست. به‌زودی برگردید.",
    watch: "تماشا",
    allMatches: "مشاهده همه بازی‌ها",
    features: [
      { title: "کیفیت HD و SD", text: "با هر سرعت اینترنت تماشا کنید — موبایل، کامپیوتر یا تلویزیون هوشمند." },
      { title: "چت زنده", text: "هم‌زمان با بقیه هواداران بازی را زنده کامنت کنید." },
      { title: "نتایج و جداول", text: "نتایج زنده و جداول لیگ قهرمانان، لیگ‌های اروپا و بیشتر به‌روز هر لحظه." },
    ],
    faqTitle: "سوالات پرتکرار",
    faq: [
      { q: "آرنا لایو رایگان است؟", a: "بله. کافی است با یک کد دعوت حساب بسازید؛ بدون هیچ پرداختی." },
      { q: "روی چه دستگاه‌هایی کار می‌کند؟", a: "در مرورگر گوشی، تبلت، کامپیوتر و تلویزیون هوشمند — بدون نیاز به نصب برنامه." },
      { q: "زمان بازی‌ها به چه وقت‌سراسی نشان داده می‌شود؟", a: "زمان‌ها به‌صورت خودکار به وقت محلی شما (تهران) نمایش داده می‌شوند." },
    ],
  },
};

/** hreflang map shared by /matches and every landing page. */
export function hreflangAlternates(): Record<string, string> {
  const map: Record<string, string> = { en: "/matches", "x-default": "/matches" };
  for (const l of LANDING_LOCALES) map[l] = `/${l}`;
  return map;
}
