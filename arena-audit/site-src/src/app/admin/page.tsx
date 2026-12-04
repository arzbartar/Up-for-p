"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, Save, Pencil, ArrowUp, ArrowDown, Eye, EyeOff, Users, ShieldCheck, VolumeX, Volume2, Shield, CalendarDays, GalleryHorizontal, Newspaper, Tv2, Flag, Check, Video, MessageCircle, Image, Crown, Settings, RefreshCw } from "lucide-react";
import { Card, Badge, Button, EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useTaxonomy, TaxonomyCombo } from "@/components/admin/TaxonomyCombo";
import { VideoBotPanel } from "@/components/admin/VideoBotPanel";
import { RichTextEditor } from "@/components/admin/RichTextEditor";
import { IptvChannelPicker } from "@/components/admin/IptvChannelPicker";
import { useAuth } from "@/lib/auth/AuthContext";
import type { Watermark } from "@/lib/settings/SettingsContext";

interface Slide {
  id: string;
  image_url: string;
  link_url: string | null;
  section?: "matches" | "channels" | null;
  sort_order: number;
  is_active: boolean;
}

interface Channel {
  id: string;
  name: string;
  category: "movies" | "series" | "music" | "news" | "sport" | "kids" | "documentary" | "entertainment" | "adult" | "other";
  logo_url: string | null;
  hls_url: string | null;
  hls_url_backup: string | null;
  hls_url_backup2: string | null;
  embed_code: string | null;
  embed_code_backup: string | null;
  embed_code_backup2: string | null;
  sort_order: number;
  is_active: boolean;
  show_on_site?: boolean;
  app_only?: boolean;
  show_on_app?: boolean;
  app_referer?: string | null;
  app_origin?: string | null;
  app_user_agent?: string | null;
}

interface ReportedMessage {
  messageId: string;
  matchId: string;
  authorId: string | null;
  authorName: string | null;
  message: string;
  sentAt: string;
  reportCount: number;
  reasons: string[];
  reporters: string[];
  lastReportedAt: string;
}


// Archive-tab search: filter ended matches by team/title, newest first.
function archiveEnded<T extends { status: string; title: string | null; home_team: string | null; away_team: string | null; kickoff_at: string }>(
  list: T[],
  q: string
): T[] {
  const needle = q.trim().toLowerCase();
  return list
    .filter((m) => m.status === "ended")
    .filter((m) =>
      !needle ||
      (m.title ?? "").toLowerCase().includes(needle) ||
      (m.home_team ?? "").toLowerCase().includes(needle) ||
      (m.away_team ?? "").toLowerCase().includes(needle)
    )
    .sort((a, b) => (a.kickoff_at < b.kickoff_at ? 1 : -1));
}

function reportsLabel(reports: ReportedMessage[] | null) {
  return reports && reports.length > 0 ? `Reports (${reports.length})` : "Reports";
}

interface AdminUser {
  id: string;
  username: string;
  displayName: string | null;
  email: string | null;
  isAdmin: boolean;
  isMuted: boolean;
  plan: string;
  planExpiresAt: string | null;
  inviteCode: string;
  invitedByUsername: string | null;
  invitedCount: number;
  inviteMaxUses: number | null;
  inviteExpiresAt: string | null;
  createdAt: string;
}

interface Match {
  id: string;
  title: string;
  format: "vs" | "event";
  home_team: string | null;
  away_team: string | null;
  competition: string | null;
  kickoff_at: string;
  status: "upcoming" | "live" | "ended";
  hd_url: string | null;
  sd_url: string | null;
  thumbnail_url: string | null;
  referer_header: string | null;
  user_agent: string | null;
  embed_code: string | null;
  embed_code_backup: string | null;
  embed_code_backup2: string | null;
  embed_code_iran: string | null;
  hd_url_iran: string | null;
  home_score: number | null;
  away_score: number | null;
  recap: string | null;
  recap_video_url: string | null;
  meta_description: string | null;
  venue_name: string | null;
  venue_locality: string | null;
  venue_country: string | null;
}

const EMPTY_FORM: {
  title: string;
  format: "vs" | "event";
  homeTeam: string;
  awayTeam: string;
  competition: string;
  kickoffAt: string;
  status: Match["status"];
  thumbnailUrl: string;
  embedCode: string;
  embedCodeBackup: string;
  embedCodeBackup2: string;
  embedCodeIran: string;
  hdUrl: string;
  hdUrlIran: string;
  hdUrlIranBackup: string;
  hdUrlIranBackup2: string;
  appM3u8Main: string;
  appDescription: string;
  showOnApp: boolean;
  publicEmbed: boolean;
  publicEmbedBackup: boolean;
  publicEmbedBackup2: boolean;
  publicEmbedIran: boolean;
  appOnly: boolean;
  appM3u8Persian: string;
  appReferer: string;
  appOrigin: string;
  appRefererPersian: string;
  appOriginPersian: string;
  appUserAgentPersian: string;
  appUserAgent: string;
  homeScore: string;
  awayScore: string;
  recap: string;
  recapVideoUrl: string;
  appVideoUrl: string;
  metaDescription: string;
  venueName: string;
  venueLocality: string;
  venueCountry: string;
  fotmobId: string;
} = {
  title: "",
  format: "vs",
  homeTeam: "",
  awayTeam: "",
  competition: "",
  kickoffAt: "",
  status: "upcoming",
  thumbnailUrl: "",
  embedCode: "",
  embedCodeBackup: "",
  embedCodeBackup2: "",
  embedCodeIran: "",
  hdUrl: "",
  hdUrlIran: "",
  hdUrlIranBackup: "",
  hdUrlIranBackup2: "",
  appM3u8Main: "",
  appDescription: "",
  showOnApp: false,
  publicEmbed: false,
  publicEmbedBackup: false,
  publicEmbedBackup2: false,
  publicEmbedIran: false,
  appOnly: false,
  appM3u8Persian: "",
  appReferer: "",
  appOrigin: "",
  appRefererPersian: "",
  appOriginPersian: "",
  appUserAgentPersian: "",
  appUserAgent: "",
  homeScore: "",
  awayScore: "",
  recap: "",
  recapVideoUrl: "",
  appVideoUrl: "",
  metaDescription: "",
  venueName: "",
  venueLocality: "",
  venueCountry: "",
  fotmobId: "",
};

// FotMob finder state (Stage 3): search the data worker by team names for the
// match being edited and attach the picked matchId to the form.
type FotMobCandidate = { matchId: number; home: string; away: string; league: string; utcTime: string; state: string };

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [matches, setMatches] = useState<Match[] | null>(null);
  // Panel search/filter for the Live & upcoming list (lost in an earlier
  // merge — restored).
  const [panelQuery, setPanelQuery] = useState("");
  const [panelStatus, setPanelStatus] = useState<"all" | "live" | "upcoming">("all");
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const taxonomy = useTaxonomy();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLDivElement | null>(null);

  // Homepage slider
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [slideImageUrl, setSlideImageUrl] = useState("");
  const [slideSection, setSlideSection] = useState<"matches" | "channels">("matches");
  const [fotmobResults, setFotmobResults] = useState<FotMobCandidate[] | null>(null);
  const [fotmobBusy, setFotmobBusy] = useState(false);
  const [slideLinkUrl, setSlideLinkUrl] = useState("");
  const [slideSaving, setSlideSaving] = useState(false);
  const [slideError, setSlideError] = useState<string | null>(null);

  // Users / invite moderation
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [userBusyId, setUserBusyId] = useState<string | null>(null);

  const [tab, setTab] = useState<"matches" | "archive" | "channels" | "video" | "slider" | "branding" | "users" | "reports" | "stats" | "settings">("matches");

  // Daily views stats (Stats tab).
  interface ViewStats { days: { day: string; views: number }[]; top: { path: string; views: number }[]; total14: number }
  const [viewStats, setViewStats] = useState<ViewStats | null>(null);
  useEffect(() => {
    if (tab !== "stats" || viewStats) return;
    void (async () => {
      try {
        const res = await fetch("/api/admin/stats");
        if (res.ok) setViewStats((await res.json()) as ViewStats);
      } catch { /* ignore */ }
    })();
  }, [tab, viewStats]);

  // Thumbnail re-hosting: convert an external thumbnail URL to our own
  // /api/image/<file_id> link (Telegram-hosted, edge-cached, immutable).
  const [thumbHosting, setThumbHosting] = useState(false);
  const [thumbHostError, setThumbHostError] = useState<string | null>(null);
  async function hostThumbnail() {
    const url = form.thumbnailUrl.trim();
    if (!url || thumbHosting) return;
    setThumbHosting(true);
    setThumbHostError(null);
    try {
      const res = await fetch("/api/admin/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const text = await res.text();
      let body: { error?: string; imageUrl?: string };
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error(`Server error ${res.status}: ${text.slice(0, 120)}`);
      }
      if (!res.ok || !body.imageUrl) throw new Error(body.error ?? "Image hosting failed.");
      setForm((f) => ({ ...f, thumbnailUrl: body.imageUrl! }));
    } catch (err) {
      setThumbHostError(err instanceof Error ? err.message : "Image hosting failed.");
    } finally {
      setThumbHosting(false);
    }
  }

  // Highlight video re-hosting: give /api/admin/videos an external .mp4 URL
  // (e.g. varzesh3 CDN) and it gets re-hosted on our Telegram storage, then
  // the recap video field gets our own /video/<id> playback link.
  const [videoHosting, setVideoHosting] = useState(false);
  const [videoHostError, setVideoHostError] = useState<string | null>(null);
  async function hostHighlightVideo() {
    const url = form.recapVideoUrl.trim();
    if (!url || videoHosting) return;
    setVideoHosting(true);
    setVideoHostError(null);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, label: "highlight" }),
      });
      const text = await res.text();
      let body: { error?: string; playbackUrl?: string };
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error(`Server error ${res.status}: ${text.slice(0, 120)}`);
      }
      if (!res.ok || !body.playbackUrl) throw new Error(body.error ?? "Video hosting failed.");
      setForm((f) => ({ ...f, recapVideoUrl: body.playbackUrl! }));
    } catch (err) {
      setVideoHostError(err instanceof Error ? err.message : "Video hosting failed.");
    } finally {
      setVideoHosting(false);
    }
  }

  // Chat reports (moderation queue)
  const [reports, setReports] = useState<ReportedMessage[] | null>(null);
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);
  const [aiPaste, setAiPaste] = useState("");
  const [aiPasteError, setAiPasteError] = useState<string | null>(null);
  const [aiPasteSummary, setAiPasteSummary] = useState<string | null>(null);

  // Channels ("fun" section)
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [channelEditingId, setChannelEditingId] = useState<string | null>(null);
  const [quickEditCat, setQuickEditCat] = useState("");
  const [quickEditCh, setQuickEditCh] = useState("");
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);
  const CHANNEL_EMPTY_FORM = {
    name: "",
    category: "movies" as Channel["category"],
    logoUrl: "",
    hlsUrl: "",
    hlsUrlBackup: "",
    hlsUrlBackup2: "",
    embedCode: "",
    embedCodeBackup: "",
    embedCodeBackup2: "",
    appDescription: "",
    appReferer: "",
    appOrigin: "",
    appRefererPersian: "",
    appOriginPersian: "",
    appUserAgentPersian: "",
    appUserAgent: "",
    showOnSite: true,
    showOnApp: true,
  appOnly: false,
  };
  const [channelForm, setChannelForm] = useState(CHANNEL_EMPTY_FORM);
  const [channelsSectionEnabled, setChannelsSectionEnabled] = useState<boolean | null>(null);
  const [socialForm, setSocialForm] = useState({ x: "", youtube: "", discord: "", telegram: "", instagram: "" });
  const [appSyncBusy, setAppSyncBusy] = useState(false);
  const [matchSyncBusyId, setMatchSyncBusyId] = useState<string | null>(null);
  async function syncOneMatch(id: string) {
    setMatchSyncBusyId(id);
    try {
      const r = await fetch("/api/admin/appsync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: id }),
      });
      const j = await r.json().catch(() => ({}));
      setAppSyncStatus(r.ok ? `Match synced ✓` : `Sync failed: ${j.error || r.status}`);
    } catch (e: any) {
      setAppSyncStatus(`Sync failed: ${e?.message || e}`);
    } finally {
      setMatchSyncBusyId(null);
    }
  }
  const [appSyncStatus, setAppSyncStatus] = useState<string | null>(null);
  const [socialsSaved, setSocialsSaved] = useState<boolean | null>(null);
  const [popupForm, setPopupForm] = useState({ enabled: false, title: "New Version Available", text: "A new version of the Arena Live app is out. Please update for the best experience.", image: "" });
  const [popupSaved, setPopupSaved] = useState<boolean | null>(null);
  const [archiveQuery, setArchiveQuery] = useState("");
  // Deep archive: dedicated ended-only fetch with month filter (the plain
  // matches feed caps at 100 and misses older ended matches).
  const [archiveMonth, setArchiveMonth] = useState("");
  const [archiveList, setArchiveList] = useState<Match[] | null>(null);
  const [archiveLoadingMore, setArchiveLoadingMore] = useState(false);
  const [referralEnabled, setReferralEnabled] = useState(false);
  const [emergencyBanner, setEmergencyBanner] = useState<{ enabled: boolean; text: string; color?: "green" | "orange" }>({ enabled: false, text: "", color: "green" });
  const [adForm, setAdForm] = useState<{ [k: string]: { code: string; enabled: boolean } }>({});
  const [adsSaved, setAdsSaved] = useState(false);
  function setAdSlot(key: string, patch: Partial<{ code: string; enabled: boolean }>) {
    setAdForm((f) => ({ ...f, [key]: { ...(f[key] ?? { code: "", enabled: true }), ...patch } }));
  }
  // Normalize legacy plain-string shape to {code, enabled}.
  function normalizeAd(v?: string | { code: string; enabled: boolean }): { code: string; enabled: boolean } {
    if (!v) return { code: "", enabled: false };
    if (typeof v === "string") return { code: v, enabled: true };
    return { code: v.code ?? "", enabled: v.enabled !== false };
  }
  async function saveAdCodes() {
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adCodes: adForm }),
    });
    if (res.ok) {
      setAdsSaved(true);
      setTimeout(() => setAdsSaved(false), 2500);
    }
  }
  const [bannerSaved, setBannerSaved] = useState(false);
  const [watermark, setWatermark] = useState<Watermark | null>(null);
  const [watermarkSaved, setWatermarkSaved] = useState<boolean | null>(null);
  const [logoHosting, setLogoHosting] = useState(false);
  const [logoHostError, setLogoHostError] = useState<string | null>(null);

  async function load() {
    setError(null);
    setForbidden(false);
    const res = await fetch("/api/admin/matches");
    if (res.status === 401 || res.status === 403) {
      setForbidden(true);
      return;
    }
    if (!res.ok) {
      setError("Could not load matches.");
      return;
    }
    const data = await res.json();
    setMatches(data.matches);
    loadSlides();
    loadUsers();
    loadChannels();
    loadReports();
  }

  async function loadReports() {
    const res = await fetch("/api/admin/reports");
    if (res.ok) {
      const data = await res.json();
      setReports(data.reports);
    }
  }

  async function resolveReport(messageId: string, action: "dismiss" | "delete") {
    setReportBusyId(messageId);
    try {
      const res = await fetch(action === "delete" ? `/api/admin/chat/${messageId}` : `/api/admin/reports/${messageId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        alert(body.error ?? "Could not update report.");
      }
      await loadReports();
    } finally {
      setReportBusyId(null);
    }
  }

  async function loadUsers() {
    const res = await fetch("/api/admin/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users);
    }
  }

  async function updateUser(id: string, patch: Record<string, unknown>) {
    setUserBusyId(id);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) await loadUsers();
      else {
        const body = await res.json().catch(() => ({}));
        alert(body.error ?? "Could not update user.");
      }
    } finally {
      setUserBusyId(null);
    }
  }

  async function loadSlides() {
    const res = await fetch("/api/admin/slides");
    if (res.ok) {
      const data = await res.json();
      setSlides(data.slides);
    }
  }

  useEffect(() => {
    if (user) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Deep-archive fetch whenever the Archive tab opens (first time).
  useEffect(() => {
    if (tab === "archive" && archiveList === null) loadArchive(archiveMonth, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function addSlide() {
    if (!slideImageUrl.trim()) return;
    setSlideSaving(true);
    setSlideError(null);
    try {
      const res = await fetch("/api/admin/slides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: slideImageUrl.trim(), linkUrl: slideLinkUrl.trim(), section: slideSection }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not add slide.");
      setSlideImageUrl("");
      setSlideLinkUrl("");
      await loadSlides();
    } catch (err) {
      setSlideError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSlideSaving(false);
    }
  }

  async function removeSlide(id: string) {
    if (!confirm("Delete this slide?")) return;
    const res = await fetch(`/api/admin/slides/${id}`, { method: "DELETE" });
    if (res.ok) await loadSlides();
  }

  async function toggleSlideActive(slide: Slide) {
    await fetch(`/api/admin/slides/${slide.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !slide.is_active }),
    });
    await loadSlides();
  }

  // --- App banners (mobile app slider) ---
  interface AppBanner { id: string; title: string; subtitle: string | null; image_url: string; link_url: string | null; sort_order: number; is_active: boolean }
  const [appBanners, setAppBanners] = useState<AppBanner[] | null>(null);
  const [abTitle, setAbTitle] = useState("");
  const [abSub, setAbSub] = useState("");
  const [abImage, setAbImage] = useState("");
  const [abLink, setAbLink] = useState("");
  const [abSaving, setAbSaving] = useState(false);
  const [abError, setAbError] = useState<string | null>(null);

  async function loadAppBanners() {
    const res = await fetch("/api/admin/app-banners");
    if (res.ok) setAppBanners(((await res.json()) as { banners: AppBanner[] }).banners);
  }

  useEffect(() => {
    if (tab === "slider" && appBanners === null) loadAppBanners();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function addAppBanner() {
    if (!abTitle.trim() || !abImage.trim()) return;
    setAbSaving(true);
    setAbError(null);
    try {
      const res = await fetch("/api/admin/app-banners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: abTitle.trim(), subtitle: abSub.trim(), imageUrl: abImage.trim(), linkUrl: abLink.trim(), sortOrder: appBanners?.length ?? 0 }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not add banner.");
      setAbTitle(""); setAbSub(""); setAbImage(""); setAbLink("");
      await loadAppBanners();
    } catch (err) {
      setAbError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAbSaving(false);
    }
  }

  async function removeAppBanner(id: string) {
    if (!confirm("Delete this app banner?")) return;
    const res = await fetch(`/api/admin/app-banners?id=${id}`, { method: "DELETE" });
    if (res.ok) await loadAppBanners();
  }

  async function toggleAppBanner(b: AppBanner) {
    await fetch("/api/admin/app-banners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: b.id, isActive: !b.is_active }),
    });
    await loadAppBanners();
  }

  // Edit an existing banner inline: loads it into the add-form and keeps
  // editingId; submit then PATCHes instead of POSTing.
  const [abEditingId, setAbEditingId] = useState<string | null>(null);

  function editAppBanner(b: AppBanner) {
    setAbEditingId(b.id);
    setAbTitle(b.title);
    setAbSub(b.subtitle ?? "");
    setAbImage(b.image_url);
    setAbLink(b.link_url ?? "");
    document.getElementById("app-banner-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function cancelEditAppBanner() {
    setAbEditingId(null);
    setAbTitle(""); setAbSub(""); setAbImage(""); setAbLink("");
  }

  async function submitAppBanner() {
    if (!abTitle.trim() || !abImage.trim()) return;
    setAbSaving(true);
    setAbError(null);
    try {
      if (abEditingId) {
        const res = await fetch("/api/admin/app-banners", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: abEditingId, title: abTitle.trim(), subtitle: abSub.trim(), imageUrl: abImage.trim(), linkUrl: abLink.trim() }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not update banner.");
      } else {
        const res = await fetch("/api/admin/app-banners", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: abTitle.trim(), subtitle: abSub.trim(), imageUrl: abImage.trim(), linkUrl: abLink.trim(), sortOrder: appBanners?.length ?? 0 }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not add banner.");
      }
      setAbEditingId(null);
      setAbTitle(""); setAbSub(""); setAbImage(""); setAbLink("");
      await loadAppBanners();
    } catch (err) {
      setAbError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAbSaving(false);
    }
  }

  // --- App payments (crypto premium) ---
  interface AppPayment { id: string; user_id: string; tx_ref: string; wallet: string | null; status: string; created_at: string; reviewed_at: string | null; arena_live_users?: { username: string } | null }
  const [appPayments, setAppPayments] = useState<AppPayment[] | null>(null);

  async function loadAppPayments() {
    const res = await fetch("/api/admin/app-payments");
    if (res.ok) setAppPayments(((await res.json()) as { requests: AppPayment[] }).requests);
  }

  useEffect(() => {
    if (tab === "users" && appPayments === null) loadAppPayments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function reviewAppPayment(id: string, action: "approve" | "reject") {
    const res = await fetch("/api/admin/app-payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    if (res.ok) await loadAppPayments();
  }

  // --- Download links (/app page) ---
  interface DlLink { id: string; label: string; url: string; notes: string | null; sort_order: number; is_active: boolean }
  const [dlLinks, setDlLinks] = useState<DlLink[] | null>(null);
  const [dlLabel, setDlLabel] = useState("");
  const [dlUrl, setDlUrl] = useState("");
  const [dlNotes, setDlNotes] = useState("");

  async function loadDlLinks() {
    const res = await fetch("/api/admin/download-links");
    if (res.ok) setDlLinks(((await res.json()) as { links: DlLink[] }).links);
  }

  useEffect(() => {
    if (tab === "branding" && dlLinks === null) loadDlLinks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function addDlLink() {
    if (!dlLabel.trim() || !dlUrl.trim()) return;
    await fetch("/api/admin/download-links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: dlLabel.trim(), url: dlUrl.trim(), notes: dlNotes.trim(), sortOrder: dlLinks?.length ?? 0 }),
    });
    setDlLabel(""); setDlUrl(""); setDlNotes("");
    await loadDlLinks();
  }

  async function removeDlLink(id: string) {
    if (!confirm("Delete this download link?")) return;
    await fetch(`/api/admin/download-links?id=${id}`, { method: "DELETE" });
    await loadDlLinks();
  }

  async function toggleDlLink(l: DlLink) {
    await fetch("/api/admin/download-links", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: l.id, isActive: !l.is_active }),
    });
    await loadDlLinks();
  }

  // --- App notifications & update config ---
  interface AppNotif { id: string; title: string; body: string; url: string | null; created_at: string }
  interface AppConfig { latest_version: number; version_name: string | null; apk_url: string | null; release_notes: string | null; force_update: boolean }
  const [appNotifs, setAppNotifs] = useState<AppNotif[] | null>(null);
  const [appCfg, setAppCfg] = useState<AppConfig | null>(null);
  const [notifTitle, setNotifTitle] = useState("");
  const [notifBody, setNotifBody] = useState("");
  const [notifUrl, setNotifUrl] = useState("");
  const [upVer, setUpVer] = useState("");
  const [upName, setUpName] = useState("");
  const [upUrl, setUpUrl] = useState("");
  const [upNotes, setUpNotes] = useState("");
  const [upForce, setUpForce] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);

  async function loadAppNotify() {
    const res = await fetch("/api/admin/app-notify");
    if (!res.ok) return;
    const j = (await res.json()) as { notifications: AppNotif[]; update: AppConfig | null };
    setAppNotifs(j.notifications);
    setAppCfg(j.update);
    if (j.update) {
      setUpVer(String(j.update.latest_version ?? ""));
      setUpName(j.update.version_name ?? "");
      setUpUrl(j.update.apk_url ?? "");
      setUpNotes(j.update.release_notes ?? "");
      setUpForce(j.update.force_update ?? false);
    }
  }

  useEffect(() => {
    if (tab === "users" && appNotifs === null) loadAppNotify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function sendNotif() {
    if (!notifTitle.trim() || !notifBody.trim()) return;
    setNotifyMsg(null);
    const res = await fetch("/api/admin/app-notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: notifTitle.trim(), body: notifBody.trim(), url: notifUrl.trim() || undefined }),
    });
    if (res.ok) { setNotifTitle(""); setNotifBody(""); setNotifUrl(""); setNotifyMsg("✅ Sent — app users will see it on their next poll (≤15 min)."); await loadAppNotify(); }
    else setNotifyMsg("❌ Could not send.");
  }

  async function saveUpdateCfg() {
    setNotifyMsg(null);
    const res = await fetch("/api/admin/app-notify", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        latestVersion: Number(upVer) || undefined,
        versionName: upName,
        apkUrl: upUrl,
        releaseNotes: upNotes,
        forceUpdate: upForce,
      }),
    });
    if (res.ok) { setNotifyMsg("✅ Update config saved."); await loadAppNotify(); }
    else setNotifyMsg("❌ Could not save.");
  }

  async function loadChannels() {
    const res = await fetch("/api/admin/channels");
    if (res.ok) {
      const data = await res.json();
      setChannels(data.channels);
    }
    const settingsRes = await fetch("/api/admin/settings");
    if (settingsRes.ok) {
      const settingsData = await settingsRes.json();
      setChannelsSectionEnabled(settingsData.channelsEnabled);
      setReferralEnabled(settingsData.referralEnabled ?? false);
      setEmergencyBanner(settingsData.emergencyBanner ?? { enabled: false, text: "" });
      setAdForm({
        socialBar: normalizeAd(settingsData.adCodes?.socialBar),
        nativeBanner: normalizeAd(settingsData.adCodes?.nativeBanner),
        banner728: normalizeAd(settingsData.adCodes?.banner728),
        banner320: normalizeAd(settingsData.adCodes?.banner320),
        banner300: normalizeAd(settingsData.adCodes?.banner300),
      });
      setSocialForm({
        x: settingsData.socials?.x ?? "",
        youtube: settingsData.socials?.youtube ?? "",
        discord: settingsData.socials?.discord ?? "",
        telegram: settingsData.socials?.telegram ?? "",
        instagram: settingsData.socials?.instagram ?? "",
      });
      if (settingsData.updatePopup) {
        setPopupForm({
          enabled: !!settingsData.updatePopup.enabled,
          title: settingsData.updatePopup.title || "New Version Available",
          text: settingsData.updatePopup.text || "A new version of the Arena Live app is out. Please update for the best experience.",
          image: settingsData.updatePopup.image || "",
        });
        setPopupSaved(false);
      }
      setSocialsSaved(false);
    }
    if (settingsRes.ok) {
      const settingsData2 = await (await fetch("/api/settings")).json();
      setWatermark({
        enabled: settingsData2.watermark?.enabled ?? true,
        side: settingsData2.watermark?.side ?? "right",
        size: settingsData2.watermark?.size ?? 56,
        opacity: settingsData2.watermark?.opacity ?? 1,
        nudgeX: settingsData2.watermark?.nudgeX ?? 0,
        nudgeY: settingsData2.watermark?.nudgeY ?? 0,
        logoUrl: settingsData2.watermark?.logoUrl ?? "",
      });
    }
  }

  async function toggleChannelsSection() {
    if (channelsSectionEnabled === null) return;
    const next = !channelsSectionEnabled;
    setChannelsSectionEnabled(next);
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelsEnabled: next }),
    });
  }

  async function loadArchive(month: string, offset: number) {
    setArchiveLoadingMore(true);
    try {
      let url = "/api/admin/matches?status=ended&limit=200";
      if (offset) url += `&offset=${offset}`;
      if (month) {
        const [y, m] = month.split("-").map(Number);
        const after = new Date(Date.UTC(y, m - 1, 1));
        const before = new Date(Date.UTC(y, m, 1));
        url += `&after=${after.toISOString()}&before=${before.toISOString()}`;
      }
      const res = await fetch(url);
      const body = await res.json();
      const list = (body.matches ?? []) as Match[];
      setArchiveList(offset ? [...(archiveList ?? []), ...list] : list);
    } catch {
      setArchiveList([]);
    } finally {
      setArchiveLoadingMore(false);
    }
  }

  async function saveSocials() {
    if (socialsSaved === null) return;
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ socials: socialForm }),
    });
    setSocialsSaved(true);
    setTimeout(() => setSocialsSaved(false), 2500);
  }

  async function saveUpdatePopup() {
    if (popupSaved === null) return;
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        updatePopup: {
          enabled: popupForm.enabled,
          title: popupForm.title,
          text: popupForm.text,
          image: popupForm.image,
        },
      }),
    });
    setPopupSaved(true);
    setTimeout(() => setPopupSaved(false), 2500);
  }

  async function saveEmergencyBanner(next: { enabled: boolean; text: string }) {
    setEmergencyBanner(next);
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emergencyBanner: next }),
    });
    setBannerSaved(true);
    setTimeout(() => setBannerSaved(false), 2500);
  }

  async function saveWatermark() {
    if (!watermark) return;
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ watermark }),
    });
    setWatermarkSaved(true);
    setTimeout(() => setWatermarkSaved(false), 2500);
  }

  async function hostWatermarkLogo() {
    const url = watermark?.logoUrl.trim();
    if (!url || logoHosting || !/^https?:\/\//.test(url)) return;
    setLogoHosting(true);
    setLogoHostError(null);
    try {
      const res = await fetch("/api/admin/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const text = await res.text();
      let body: { error?: string; imageUrl?: string };
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error(`Server error ${res.status}: ${text.slice(0, 120)}`);
      }
      if (!res.ok || !body.imageUrl) throw new Error(body.error ?? "Image hosting failed.");
      setWatermark((w) => (w ? { ...w, logoUrl: body.imageUrl! } : w));
    } catch (err) {
      setLogoHostError(err instanceof Error ? err.message : "Image hosting failed.");
    } finally {
      setLogoHosting(false);
    }
  }

  function startEditChannel(c: Channel) {
    setChannelEditingId(c.id);
    setQuickEditCat(c.category);
    setQuickEditCh(c.id);
    setChannelForm({
      name: c.name,
      category: c.category,
      logoUrl: c.logo_url ?? "",
      hlsUrl: c.hls_url ?? "",
      hlsUrlBackup: c.hls_url_backup ?? "",
      hlsUrlBackup2: c.hls_url_backup2 ?? "",
      embedCode: c.embed_code ?? "",
      embedCodeBackup: c.embed_code_backup ?? "",
      embedCodeBackup2: c.embed_code_backup2 ?? "",
      appDescription: (c as unknown as Record<string, string | null>).app_description ?? "",
      appReferer: c.app_referer ?? "",
      appOrigin: c.app_origin ?? "",
      appUserAgent: c.app_user_agent ?? "",
      appRefererPersian: "",
      appOriginPersian: "",
      appUserAgentPersian: "",
      showOnSite: c.show_on_site !== false,
      showOnApp: c.show_on_app !== false,
      appOnly: (c as unknown as Record<string, boolean | null>).app_only === true,
    });
  }

  function cancelEditChannel() {
    setChannelEditingId(null);
    setQuickEditCat("");
    setQuickEditCh("");
    setChannelForm(CHANNEL_EMPTY_FORM);
  }

  async function saveChannel() {
    if (!channelForm.name.trim()) return;
    setChannelSaving(true);
    setChannelError(null);
    try {
      const res = await fetch(
        channelEditingId ? `/api/admin/channels/${channelEditingId}` : "/api/admin/channels",
        {
          method: channelEditingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(channelForm),
        }
      );
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save channel.");
      cancelEditChannel();
      await loadChannels();
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setChannelSaving(false);
    }
  }

  async function removeChannel(id: string) {
    if (!confirm("Delete this channel?")) return;
    const res = await fetch(`/api/admin/channels/${id}`, { method: "DELETE" });
    if (res.ok) await loadChannels();
  }

  async function toggleChannelActive(c: Channel) {
    await fetch(`/api/admin/channels/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !c.is_active }),
    });
    await loadChannels();
  }

  async function moveChannel(inCategory: Channel[], index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= inCategory.length) return;
    const a = inCategory[index];
    const b = inCategory[target];
    await Promise.all([
      fetch(`/api/admin/channels/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: b.sort_order }),
      }),
      fetch(`/api/admin/channels/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: a.sort_order }),
      }),
    ]);
    await loadChannels();
  }


  async function moveSlide(index: number, direction: -1 | 1) {
    if (!slides) return;
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    const a = slides[index];
    const b = slides[target];
    // Swap sort_order between the two neighbors.
    await Promise.all([
      fetch(`/api/admin/slides/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: b.sort_order }),
      }),
      fetch(`/api/admin/slides/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sortOrder: a.sort_order }),
      }),
    ]);
    await loadSlides();
  }

  const AI_JSON_TEMPLATE = `{
  "title": "",
  "home_team": "",
  "away_team": "",
  "home_score": 0,
  "away_score": 0,
  "recap": "",
  "meta_description": "",
  "venue_name": "",
  "venue_locality": "",
  "venue_country": "",
  "competition": "",
  "recap_video_url": ""
}`;

  function copyAiTemplate() {
    navigator.clipboard?.writeText(AI_JSON_TEMPLATE).catch(() => {});
  }

  function applyAiPaste() {
    setAiPasteError(null);
    setAiPasteSummary(null);

    if (aiPaste.length > 50_000) {
      setAiPasteError("That's too long to be a single match's JSON — check you didn't paste something extra.");
      return;
    }

    // AI tools often wrap JSON in a ```json ... ``` code fence when the
    // person copies straight from a chat — strip that before parsing
    // instead of erroring on it.
    const cleaned = aiPaste
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      setAiPasteError("That's not valid JSON — check for a stray comma or missing quote.");
      return;
    }

    const str = (v: unknown) => (typeof v === "string" ? v : undefined);
    const num = (v: unknown) => (typeof v === "number" ? String(v) : typeof v === "string" && v.trim() !== "" ? v : undefined);

    const fieldMap: Record<string, keyof typeof form> = {
      title: "title",
      home_team: "homeTeam",
      homeTeam: "homeTeam",
      away_team: "awayTeam",
      awayTeam: "awayTeam",
      competition: "competition",
      recap: "recap",
      recap_video_url: "recapVideoUrl",
      app_video_url: "appVideoUrl",
      recapVideoUrl: "recapVideoUrl",
      meta_description: "metaDescription",
      metaDescription: "metaDescription",
      venue_name: "venueName",
      venueName: "venueName",
      venue_locality: "venueLocality",
      venueLocality: "venueLocality",
      venue_country: "venueCountry",
      venueCountry: "venueCountry",
    };
    const numericKeys = new Set(["home_score", "homeScore", "away_score", "awayScore"]);

    const filled: string[] = [];
    const next = { ...form };
    for (const [key, value] of Object.entries(parsed)) {
      if (numericKeys.has(key)) {
        const n = num(value);
        if (n === undefined) continue;
        if (key === "home_score" || key === "homeScore") next.homeScore = n;
        else next.awayScore = n;
        filled.push(key);
        continue;
      }
      const target = fieldMap[key];
      if (!target) continue;
      const s = str(value);
      if (s === undefined) continue;
      (next as Record<string, string | boolean>)[target] = s;
      filled.push(key);
    }

    setForm(next);
    setAiPasteSummary(filled.length > 0 ? `Filled ${filled.length} field${filled.length === 1 ? "" : "s"}.` : "No recognized fields in that JSON.");
    setAiPaste("");
  }

  function startEdit(m: Match) {
    setEditingId(m.id);
    setForm({
      title: m.title,
      format: m.format,
      homeTeam: m.home_team ?? "",
      awayTeam: m.away_team ?? "",
      competition: m.competition ?? "",
      kickoffAt: m.kickoff_at.slice(0, 16),
      status: m.status,
      thumbnailUrl: m.thumbnail_url ?? "",
      embedCode: m.embed_code ?? "",
      embedCodeBackup: m.embed_code_backup ?? "",
      embedCodeBackup2: m.embed_code_backup2 ?? "",
      embedCodeIran: m.embed_code_iran ?? "",
      hdUrl: m.hd_url ?? "",
      hdUrlIran: m.hd_url_iran ?? "",
      hdUrlIranBackup: (m as unknown as Record<string, string | null>).hd_url_iran_backup ?? "",
      hdUrlIranBackup2: (m as unknown as Record<string, string | null>).hd_url_iran_backup2 ?? "",
      appM3u8Main: (m as unknown as Record<string, string | null>).app_m3u8_main ?? "",
      appDescription: (m as unknown as Record<string, string | null>).app_description ?? "",
      showOnApp: (m as unknown as Record<string, boolean | null>).show_on_app === true,
      publicEmbed: (m as unknown as Record<string, boolean | null>).public_embed === true,
      publicEmbedBackup: (m as unknown as Record<string, boolean | null>).public_embed_backup === true,
      publicEmbedBackup2: (m as unknown as Record<string, boolean | null>).public_embed_backup2 === true,
      publicEmbedIran: (m as unknown as Record<string, boolean | null>).public_embed_iran === true,
      appOnly: (m as unknown as Record<string, boolean | null>).app_only === true,
      appM3u8Persian: (m as unknown as Record<string, string | null>).app_m3u8_persian ?? "",
      appReferer: (m as unknown as Record<string, string | null>).app_referer ?? "",
      appOrigin: (m as unknown as Record<string, string | null>).app_origin ?? "",
      appRefererPersian: (m as unknown as Record<string, string | null>).app_referer_persian ?? "",
      appOriginPersian: (m as unknown as Record<string, string | null>).app_origin_persian ?? "",
      appUserAgentPersian: (m as unknown as Record<string, string | null>).app_user_agent_persian ?? "",
      appUserAgent: (m as unknown as Record<string, string | null>).app_user_agent ?? "",
      homeScore: m.home_score !== null ? String(m.home_score) : "",
      awayScore: m.away_score !== null ? String(m.away_score) : "",
      recap: m.recap ?? "",
      recapVideoUrl: m.recap_video_url ?? "",
      appVideoUrl: (m as unknown as Record<string, unknown>).app_video_url as string ?? "",
      metaDescription: m.meta_description ?? "",
      venueName: m.venue_name ?? "",
      venueLocality: m.venue_locality ?? "",
      venueCountry: m.venue_country ?? "",
      fotmobId: (m as unknown as Record<string, unknown>).fotmob_id != null ? String((m as unknown as Record<string, unknown>).fotmob_id) : "",
    });
    // The form sits above the match list — on mobile this can be a full
    // screen away from the "Edit" button that was just tapped.
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function findOnFotMob() {
    if (!form.homeTeam.trim() || !form.awayTeam.trim() || !form.kickoffAt.trim()) {
      setError("Fill home team, away team and kick-off first, then search FotMob.");
      return;
    }
    setFotmobBusy(true);
    setFotmobResults(null);
    try {
      const date = form.kickoffAt.slice(0, 10);
      const res = await fetch(`/api/admin/fotmob-find?date=${encodeURIComponent(date)}&home=${encodeURIComponent(form.homeTeam)}&away=${encodeURIComponent(form.awayTeam)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Search failed.");
      setFotmobResults(body.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setFotmobBusy(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const url = editingId ? `/api/admin/matches/${editingId}` : "/api/admin/matches";
      const method = editingId ? "PATCH" : "POST";
      // Embed is the only source type — also clear any legacy hd/sd m3u8
      // links a match might still have from before, so playback always
      // uses the embed.
      const payload = {
        ...form,
        homeScore: form.homeScore.trim() === "" ? null : parseInt(form.homeScore, 10),
        awayScore: form.awayScore.trim() === "" ? null : parseInt(form.awayScore, 10),
        fotmobId: form.fotmobId.trim() === "" ? null : parseInt(form.fotmobId, 10),
      };
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save match.");
      // New match: switch the form into EDIT mode for the just-created id so
      // the quality-variants editor (which needs a match id) stays usable
      // during first-time creation.
      if (!editingId && body.match?.id) {
        setEditingId(body.match.id);
      }
      // Register any new team/competition spellings into the canonical
      // dictionary (find-or-create by slug) so the same entity never forks
      // into duplicate taxonomy pages. Fire-and-forget — a dictionary
      // hiccup must never block saving the match itself.
      fetch("/api/admin/taxonomy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.competition.trim() ? { league: { name: form.competition.trim() } } : {}),
          ...(form.format === "vs" && form.homeTeam.trim() ? { team: { name: form.homeTeam.trim(), leagueId: null } } : {}),
          ...(form.format === "vs" && form.awayTeam.trim() ? { team: { name: form.awayTeam.trim(), leagueId: null } } : {}),
        }),
      }).catch(() => {});
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this match?")) return;
    const res = await fetch(`/api/admin/matches/${id}`, { method: "DELETE" });
    if (res.ok) await load();
  }

  const filteredUsers = useMemo(() => {
    if (!users) return null;
    const q = userQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        (u.displayName ?? "").toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q)
    );
  }, [users, userQuery]);


  return (
    <div className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      <h1 className="font-display text-2xl text-mist-100">Admin</h1>

      {!authLoading && !user && (
        <div className="space-y-3">
          <EmptyState title="Sign in required" description="Sign in with an admin account to manage the platform." />
          <Link href="/signin">
            <Button>Sign in</Button>
          </Link>
        </div>
      )}
      {user && forbidden && <ErrorState title="Not authorized" description="This account doesn't have admin access." />}
      {user && error && <ErrorState description={error} />}

      {user && !forbidden && (
        <div className="flex flex-col-reverse gap-6 md:flex-row">
          <div className="min-w-0 flex-1 space-y-8">
          {(tab === "matches" || (tab === "archive" && editingId)) && (
            <>
          <div ref={formRef}>
          <Card className="space-y-3">
            <p className="text-sm font-medium text-mist-100">{editingId ? "Edit match" : "New match"}</p>

            <details className="rounded-lg border border-void-700 bg-void-900/50 px-3 py-2">
              <summary className="cursor-pointer text-xs font-medium text-mist-300">
                Paste AI-generated JSON to autofill (optional)
              </summary>
              <div className="mt-2 space-y-2">
                <button type="button" onClick={copyAiTemplate} className="text-xs text-ion-500 hover:underline">
                  Copy empty template
                </button>
                <textarea
                  placeholder={`{\n  "title": "...", "recap": "...", "meta_description": "...",\n  "venue_name": "...", "venue_locality": "...", "venue_country": "...",\n  "competition": "...", "recap_video_url": "...",\n  "home_score": 1, "away_score": 0\n}`}
                  value={aiPaste}
                  onChange={(e) => setAiPaste(e.target.value)}
                  rows={4}
                  className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-xs text-mist-100 placeholder:text-mist-700 font-mono"
                />
                <div className="flex items-center gap-2">
                  <Button variant="outline" onClick={applyAiPaste} disabled={!aiPaste.trim()}>
                    Fill fields
                  </Button>
                  {aiPasteError && <p className="text-xs text-signal-red">{aiPasteError}</p>}
                  {!aiPasteError && aiPasteSummary && <p className="text-xs text-mist-500">{aiPasteSummary}</p>}
                </div>
              </div>
            </details>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                placeholder="Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
              />
              <div className="sm:col-span-2">
                <p className="text-xs text-mist-700 mb-1.5">Format</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, format: "vs" })}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm ${
                      form.format === "vs"
                        ? "border-signal-red/50 bg-signal-red/10 text-mist-100"
                        : "border-void-700 bg-void-900 text-mist-700"
                    }`}
                  >
                    VS — team vs team
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, format: "event" })}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm ${
                      form.format === "event"
                        ? "border-signal-red/50 bg-signal-red/10 text-mist-100"
                        : "border-void-700 bg-void-900 text-mist-700"
                    }`}
                  >
                    Event — rally, motorsport, etc.
                  </button>
                </div>
              </div>
              {form.format === "vs" ? (
                <>
                  <TaxonomyCombo
                    label="Home team"
                    listId="home-team"
                    suggestions={taxonomy.teams.map((t) => t.name)}
                    value={form.homeTeam}
                    onChange={(v) => setForm({ ...form, homeTeam: v })}
                    placeholder="Real Madrid"
                  />
                  <TaxonomyCombo
                    label="Away team"
                    listId="away-team"
                    suggestions={taxonomy.teams.map((t) => t.name)}
                    value={form.awayTeam}
                    onChange={(v) => setForm({ ...form, awayTeam: v })}
                    placeholder="Barcelona"
                  />
                </>
              ) : (
                <p className="text-xs text-mist-700 sm:col-span-2 -mt-1">
                  Shown using just the title above — e.g. &quot;Rally Dakar 2026 · Stage 3&quot; or &quot;Monaco GP · Qualifying&quot;.
                </p>
              )}
              <TaxonomyCombo
                label="Competition (optional)"
                listId="competition"
                suggestions={taxonomy.leagues.map((l) => l.name)}
                value={form.competition}
                onChange={(v) => setForm({ ...form, competition: v })}
                placeholder="LaLiga"
              />
              <input
                type="datetime-local"
                value={form.kickoffAt}
                onChange={(e) => setForm({ ...form, kickoffAt: e.target.value })}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100"
              />
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Match["status"] })}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 sm:col-span-2"
              >
                <option value="upcoming">Upcoming</option>
                <option value="live">Live</option>
                <option value="ended">Ended</option>
              </select>
              <textarea
                placeholder={`Paste the embed <iframe> code, e.g.\n<iframe title="..." src="https://embed.st/..." ...></iframe>`}
                value={form.embedCode}
                onChange={(e) => setForm({ ...form, embedCode: e.target.value })}
                rows={4}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2 font-mono"
              />
              <label className="flex cursor-pointer items-center gap-2 text-xs text-mist-300 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.publicEmbed}
                  onChange={(e) => setForm({ ...form, publicEmbed: e.target.checked })}
                  className="h-4 w-4 accent-[#A855F7]"
                />
                Show embed code on the site (Main)
              </label>

              <textarea
                placeholder="Backup 1 embed <iframe> code (optional)"
                value={form.embedCodeBackup}
                onChange={(e) => setForm({ ...form, embedCodeBackup: e.target.value })}
                rows={3}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2 font-mono"
              />
              <label className="flex cursor-pointer items-center gap-2 text-xs text-mist-300 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.publicEmbedBackup}
                  onChange={(e) => setForm({ ...form, publicEmbedBackup: e.target.checked })}
                  className="h-4 w-4 accent-[#A855F7]"
                />
                Show embed code on the site (Backup 1)
              </label>

              <textarea
                placeholder="Backup 2 embed <iframe> code (optional)"
                value={form.embedCodeBackup2}
                onChange={(e) => setForm({ ...form, embedCodeBackup2: e.target.value })}
                rows={3}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2 font-mono"
              />
              <label className="flex cursor-pointer items-center gap-2 text-xs text-mist-300 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.publicEmbedBackup2}
                  onChange={(e) => setForm({ ...form, publicEmbedBackup2: e.target.checked })}
                  className="h-4 w-4 accent-[#A855F7]"
                />
                Show embed code on the site (Backup 2)
              </label>


              <details className="sm:col-span-2 rounded-lg border border-signal-green/30 bg-signal-green/5 px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-mist-100" dir="rtl">
                  مخصوص ایران — لینک‌های پخش داخلی
                </summary>
                <div className="mt-2 space-y-2">
                  <p className="text-xs text-mist-700" dir="rtl">
                    برای کاربرانی که هاست‌های خارجی براشون باز نمی‌شه. اگر پر بشه، زیر پلیر بازی دکمه‌ی
                    «مخصوص ایران» اضافه می‌شه که به این منابع سوییچ می‌کنه.
                  </p>
                  <textarea
                    placeholder={`Embed <iframe> code for Iran viewers, e.g.\n<iframe title="..." src="https://..."></iframe>`}
                    value={form.embedCodeIran}
                    onChange={(e) => setForm({ ...form, embedCodeIran: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 font-mono"
                  />
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-mist-300">
                    <input
                      type="checkbox"
                      checked={form.publicEmbedIran}
                      onChange={(e) => setForm({ ...form, publicEmbedIran: e.target.checked })}
                      className="h-4 w-4 accent-[#A855F7]"
                    />
                    Show embed code on the site (Persian-1)
                  </label>
                  <input
                    placeholder=".m3u8 URL for Iran viewers"
                    value={form.hdUrlIran}
                    onChange={(e) => setForm({ ...form, hdUrlIran: e.target.value })}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <input
                    placeholder=".m3u8 for Iran — Backup 1 (optional)"
                    value={form.hdUrlIranBackup}
                    onChange={(e) => setForm({ ...form, hdUrlIranBackup: e.target.value })}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <input
                    placeholder=".m3u8 for Iran — Backup 2 (optional)"
                    value={form.hdUrlIranBackup2}
                    onChange={(e) => setForm({ ...form, hdUrlIranBackup2: e.target.value })}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                </div>
              </details>

              <details className="sm:col-span-2 rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-mist-100" dir="rtl">
                  📱 لینک‌های اپلیکیشن (Main app / Persian app)
                </summary>
                <div className="mt-2 space-y-2">
                  <p className="text-xs text-mist-700" dir="rtl">
                    فقط در اپلیکیشن موبایل پخش می‌شوند (وب‌سایت استفاده نمی‌کند). لینک مستقیم
                    <code className="mx-1 text-mist-300">.m3u8</code>
                    بگذارید؛ برای منابع رفرردار (مثل liveland) مقدار Referer را هم پر کنید.
                  </p>
                  <input
                    placeholder=".m3u8 URL — Main app"
                    value={form.appM3u8Main}
                    onChange={(e) => setForm({ ...form, appM3u8Main: e.target.value })}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />

                  {/* Quality variants for the app (master playlist) — always
                      visible. For a NEW match they queue locally and are
                      POSTed right after the first save creates the id. */}
                  <MatchQualityEditor matchId={editingId} />
                  <textarea
                    placeholder="📝 توضیحات بازی در اپلیکیشن (اختیاری — نام بازی، پیش‌بینی، اطلاعات پخش...)"
                    value={form.appDescription}
                    onChange={(e) => setForm({ ...form, appDescription: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <label className="flex w-full cursor-pointer items-center gap-2 text-xs text-mist-300">
                    <input
                      type="checkbox"
                      checked={form.showOnApp}
                      onChange={(e) => setForm({ ...form, showOnApp: e.target.checked })}
                      className="h-4 w-4 accent-[#A855F7]"
                    />
                    Show this match in the app
                    <span className="text-[11px] text-mist-700">(untick to hide from the app feed — website stays live for SEO)</span>
                  </label>
                  <label className="flex w-full cursor-pointer items-center gap-2 text-xs text-mist-300">
                    <input
                      type="checkbox"
                      checked={form.appOnly}
                      onChange={(e) => setForm({ ...form, appOnly: e.target.checked })}
                      className="h-4 w-4 accent-[#A855F7]"
                    />
                    ⭐ App-exclusive (Only on App)
                    <span className="text-[11px] text-mist-700">(website shows an "Only on App" gate instead of the player)</span>
                  </label>
                  <input
                    placeholder=".m3u8 URL — Persian app (optional)"
                    value={form.appM3u8Persian}
                    onChange={(e) => setForm({ ...form, appM3u8Persian: e.target.value })}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <p className="text-[11px] text-mist-700" dir="rtl">
                    🔹 هدرهای Main app — اگر Persian خالی بماند، همین‌ها برای Persian هم استفاده می‌شوند:
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      placeholder="Referer — Main (e.g. https://liveland.af/)"
                      value={form.appReferer}
                      onChange={(e) => setForm({ ...form, appReferer: e.target.value })}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <input
                      placeholder="Origin — Main (e.g. https://liveland.af)"
                      value={form.appOrigin}
                      onChange={(e) => setForm({ ...form, appOrigin: e.target.value })}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <input
                      placeholder="User-Agent — Main (optional)"
                      value={form.appUserAgent}
                      onChange={(e) => setForm({ ...form, appUserAgent: e.target.value })}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                  </div>
                  <p className="text-[11px] text-mist-700" dir="rtl">
                    🔹 هدرهای مخصوص Persian app (اختیاری — خالی = همان Main):
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      placeholder="Referer — Persian (optional)"
                      value={form.appRefererPersian}
                      onChange={(e) => setForm({ ...form, appRefererPersian: e.target.value })}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <input
                      placeholder="Origin — Persian (optional)"
                      value={form.appOriginPersian}
                      onChange={(e) => setForm({ ...form, appOriginPersian: e.target.value })}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <input
                      placeholder="User-Agent — Persian (optional)"
                      value={form.appUserAgentPersian}
                      onChange={(e) => setForm({ ...form, appUserAgentPersian: e.target.value })}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                  </div>
                </div>
              </details>

              <details className="sm:col-span-2 rounded-lg border border-void-700 bg-void-900/50 px-3 py-2">
                <summary className="cursor-pointer text-xs font-medium text-mist-300">
                  Direct HLS (.m3u8) stream — optional
                </summary>
                <div className="mt-2 space-y-2">
                  <p className="text-xs text-mist-700">
                    Plays in our own player instead of an embed iframe. Accepts a plain .m3u8/.m3u URL
                    — or an IPTV reference built by the picker below:
                    <code className="mx-1 text-mist-300">playlist-url | channel name</code>
                    (the site re-reads the playlist at play time, because IPTV channel links expire).
                  </p>
                  <input
                    placeholder=".m3u8 URL — or playlist-url | channel name"
                    value={form.hdUrl}
                    onChange={(e) => setForm({ ...form, hdUrl: e.target.value })}
                    className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <IptvChannelPicker
                    labels={[{ label: "Main", set: () => {} }]}
                    onPick={(ref) => setForm((f) => ({ ...f, hdUrl: ref }))}
                  />
                </div>
              </details>

              <div className="sm:col-span-2 flex gap-2">
                <input
                  placeholder="Thumbnail URL — /api/image/… (Video Bot images) or external (optional)"
                  value={form.thumbnailUrl}
                  onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
                  className="flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <button
                  type="button"
                  disabled={thumbHosting || !form.thumbnailUrl.trim() || !/^https?:\/\//.test(form.thumbnailUrl.trim())}
                  onClick={hostThumbnail}
                  className="shrink-0 rounded-lg bg-ion-500/20 px-3 py-2 text-xs text-ion-400 hover:bg-ion-500/30 disabled:opacity-50"
                  title="Re-host the external image on arenalive.ir"
                >
                  {thumbHosting ? "Hosting…" : "Host on our domain"}
                </button>
              </div>
              {thumbHostError && <p className="sm:col-span-2 text-xs text-signal-red">{thumbHostError}</p>}

                  <div className="sm:col-span-2 -mb-1 text-xs text-mist-700">
                    FotMob link (optional — enables the stats/summary page &amp; line-ups)
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                    <input
                      placeholder="FotMob match id, e.g. 4653713"
                      value={form.fotmobId}
                      onChange={(e) => setForm({ ...form, fotmobId: e.target.value.replace(/[^0-9]/g, "").slice(0, 12) })}
                      className="w-48 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <Button onClick={findOnFotMob} disabled={fotmobBusy} variant="outline">
                      {fotmobBusy ? "Searching…" : "Find on FotMob"}
                    </Button>
                  </div>
                  {fotmobResults && fotmobResults.length === 0 && (
                    <p className="sm:col-span-2 text-xs text-mist-700">No match found for these teams on that date.</p>
                  )}
                  {fotmobResults && fotmobResults.length > 0 && (
                    <div className="sm:col-span-2 space-y-1">
                      {fotmobResults.map((c) => (
                        <button
                          key={c.matchId}
                          type="button"
                          onClick={() => setForm({ ...form, fotmobId: String(c.matchId) })}
                          className={`block w-full rounded-lg border px-3 py-1.5 text-left text-xs hover:border-ion-500 ${form.fotmobId === String(c.matchId) ? "border-ion-500 text-ion-500" : "border-void-700 text-mist-300"}`}
                        >
                          {c.home} vs {c.away} — {c.league} — {new Date(c.utcTime).toLocaleString()} (#{c.matchId})
                        </button>
                      ))}
                    </div>
                  )}

              {form.status === "ended" && (
                <>
                  <details className="sm:col-span-2 rounded-lg border border-void-700 bg-void-900/50 px-3 py-2">
                    <summary className="cursor-pointer text-xs font-medium text-mist-300">
                      Final score &amp; recap — archive/SEO fields (ended matches)
                    </summary>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {form.format === "vs" && (
                    <>
                      <input
                        type="number"
                        min={0}
                        placeholder="Home score"
                        value={form.homeScore}
                        onChange={(e) => setForm({ ...form, homeScore: e.target.value })}
                        className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Away score"
                        value={form.awayScore}
                        onChange={(e) => setForm({ ...form, awayScore: e.target.value })}
                        className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                      />
                    </>
                  )}
                  <div className="sm:col-span-2">
                    <RichTextEditor
                      value={form.recap}
                      onChange={(next) => setForm({ ...form, recap: next })}
                      placeholder="Recap — a few sentences on how it went, key moments, goal scorers…"
                      rows={6}
                    />
                  </div>
                  <div className="sm:col-span-2 flex gap-2">
                    <input
                      placeholder="Highlight video URL — /video/… from the Video Bot tab, or external .mp4 (optional)"
                      value={form.recapVideoUrl}
                      onChange={(e) => setForm({ ...form, recapVideoUrl: e.target.value })}
                      className="flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <button
                      type="button"
                      disabled={videoHosting || !form.recapVideoUrl.trim() || !/^https?:\/\//.test(form.recapVideoUrl.trim())}
                      onClick={hostHighlightVideo}
                      className="shrink-0 rounded-lg bg-ion-500/20 px-3 py-2 text-xs text-ion-400 hover:bg-ion-500/30 disabled:opacity-50"
                      title="Re-host the external video on arenalive.ir storage"
                    >
                      {videoHosting ? "Hosting… (may take a while for large files)" : "Host on our domain"}
                    </button>
                  </div>
                  {videoHostError && <p className="sm:col-span-2 text-xs text-signal-red">{videoHostError}</p>}
                  <input
                    placeholder="App video URL (raw playable mp4/m3u8, e.g. varzesh3 CDN) — used by the app's Watch recap button"
                    value={form.appVideoUrl}
                    onChange={(e) => setForm({ ...form, appVideoUrl: e.target.value })}
                    className="sm:col-span-2 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <textarea
                    placeholder="Meta description for Google (optional, ~155 chars — falls back to the start of the recap if left blank)"
                    value={form.metaDescription}
                    onChange={(e) => setForm({ ...form, metaDescription: e.target.value.slice(0, 300) })}
                    rows={2}
                    className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                  />
                  <div className="sm:col-span-2 -mb-1 text-xs text-mist-700">Venue (optional — adds a location to the match's structured data)</div>
                  <input
                    placeholder="Venue name, e.g. Vitality Stadium"
                    value={form.venueName}
                    onChange={(e) => setForm({ ...form, venueName: e.target.value })}
                    className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      placeholder="City"
                      value={form.venueLocality}
                      onChange={(e) => setForm({ ...form, venueLocality: e.target.value })}
                      className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <input
                      placeholder="Country code, e.g. GB"
                      value={form.venueCountry}
                      onChange={(e) => setForm({ ...form, venueCountry: e.target.value.toUpperCase().slice(0, 2) })}
                      className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                  </div>
                </div>
                  </details>
                </>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                onClick={save}
                disabled={
                  saving ||
                  !form.title ||
                  !form.kickoffAt ||
                  (form.format === "vs" && (!form.homeTeam || !form.awayTeam))
                }
              >
                <Save size={14} /> {editingId ? "Save changes" : "Create match"}
              </Button>
              {editingId && (
                <Button variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
              )}
            </div>
          </Card>
          </div>
            </>
          )}

          {tab === "matches" && (
          <div>

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">Live &amp; upcoming</h2>
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={panelQuery}
                  onChange={(e) => setPanelQuery(e.target.value)}
                  placeholder="Search team or title…"
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-1.5 text-xs text-mist-100 placeholder:text-mist-700"
                />
                <select
                  value={panelStatus}
                  onChange={(e) => setPanelStatus(e.target.value as "all" | "live" | "upcoming")}
                  className="rounded-lg border border-void-700 bg-void-900 px-2 py-1.5 text-xs text-mist-100"
                >
                  <option value="all">All</option>
                  <option value="live">Live</option>
                  <option value="upcoming">Upcoming</option>
                </select>
              </div>
            </div>
            {!matches && <Skeleton className="h-40 w-full" />}
            {(() => {
              const panel = (matches ?? [])
                .filter((m) => m.status !== "ended")
                .filter((m) => panelStatus === "all" || m.status === panelStatus)
                .filter((m) => {
                  const q = panelQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (m.home_team || "").toLowerCase().includes(q) ||
                    (m.away_team || "").toLowerCase().includes(q) ||
                    (m.title || "").toLowerCase().includes(q)
                  );
                });
              if (!matches) return null;
              if (panel.length === 0)
                return (
                  <EmptyState
                    title={panelQuery || panelStatus !== "all" ? "No match found" : "No matches yet"}
                    description={panelQuery || panelStatus !== "all" ? "Try another search or clear the filters." : "Create one above."}
                  />
                );
              return (
              <div className="space-y-2">
                {panel.map((m) => (
                  <Card key={m.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm text-mist-100 truncate">
                          {m.format === "event" ? m.title : `${m.home_team} vs ${m.away_team}`}
                        </p>
                        <Badge tone={m.status === "live" ? "live" : m.status === "upcoming" ? "preview" : "default"}>
                          {m.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-mist-700 mt-1">
                        {new Date(m.kickoff_at).toLocaleString()} ·{" "}
                        {m.embed_code ? "Embed set" : "No stream set"}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button
                        variant="outline"
                        disabled={matchSyncBusyId === m.id}
                        onClick={() => syncOneMatch(m.id)}
                      >
                        <RefreshCw size={14} /> {matchSyncBusyId === m.id ? "…" : "Sync"}
                      </Button>
                      <Button variant="outline" onClick={() => startEdit(m)}>
                        <Pencil size={14} /> Edit
                      </Button>
                      <Button variant="outline" onClick={() => remove(m.id)} className="border-signal-red/30 text-signal-red">
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
              );
            })()}
          </div>
          )}

          {tab === "archive" && (
          <div className="space-y-4">
            {!editingId && (
              <p className="text-xs text-mist-700">
                Matches you've marked <span className="text-mist-300">ended</span> land here — add a score, recap, and
                optional highlight video and they'll show up on the public <span className="text-mist-300">/archive</span> page.
              </p>
            )}
            <h2 className="font-display text-sm uppercase tracking-widest text-mist-700 mb-3">Ended matches</h2>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
              <input
                placeholder="Search ended matches — team or title…"
                value={archiveQuery}
                onChange={(e) => setArchiveQuery(e.target.value)}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
              />
              <input
                type="month"
                value={archiveMonth}
                onChange={(e) => {
                  setArchiveMonth(e.target.value);
                  loadArchive(e.target.value, 0);
                }}
                className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100"
              />
            </div>
            {(() => {
              const source = archiveList ?? (matches ?? []).filter((m) => m.status === "ended");
              const filtered = archiveEnded(source, archiveQuery);
              if (!matches && !archiveList) return <Skeleton className="h-40 w-full" />;
              if (filtered.length === 0)
                return (
                  <EmptyState
                    title={archiveQuery || archiveMonth ? "No matches found" : "No ended matches yet"}
                    description={archiveQuery || archiveMonth ? "Try another search, month, or clear the filters." : "They'll appear here once you set a match's status to ended."}
                  />
                );
              return (
              <div className="space-y-2">
                {filtered.map((m) => (
                    <Card key={m.id} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm text-mist-100 truncate">
                            {m.format === "event" ? m.title : `${m.home_team} vs ${m.away_team}`}
                          </p>
                          {m.recap ? (
                            <Badge tone="default">recap added</Badge>
                          ) : (
                            <Badge tone="default">needs recap</Badge>
                          )}
                        </div>
                        <p className="text-xs text-mist-700 mt-1">{new Date(m.kickoff_at).toLocaleDateString()}</p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <Button variant="outline" onClick={() => startEdit(m)}>
                          <Pencil size={14} /> {m.recap ? "Edit recap" : "Add recap"}
                        </Button>
                        <Button variant="outline" onClick={() => remove(m.id)} className="border-signal-red/30 text-signal-red">
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </Card>
                  ))}
                {archiveList && archiveList.length >= 200 && (
                  <Button variant="outline" onClick={() => loadArchive(archiveMonth, archiveList.length)} disabled={archiveLoadingMore}>
                    {archiveLoadingMore ? "Loading…" : "Load older matches"}
                  </Button>
                )}
              </div>
              );
            })()}
          </div>
          )}

          {tab === "branding" && (
          <div className="space-y-6">
            <Card className="space-y-3">
              <p className="text-sm font-medium text-mist-100">⬇️ Download page links (/app)</p>
              <p className="text-xs text-mist-700">Links shown on the public /app download page. Upload APKs to any host (Telegram, GitHub releases, CDN…) and paste direct URLs here.</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  placeholder="Label (e.g. Android phone & tablet — APK)"
                  value={dlLabel}
                  onChange={(e) => setDlLabel(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Notes (e.g. v10 · 95MB · Android 6.0+)"
                  value={dlNotes}
                  onChange={(e) => setDlNotes(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Direct URL (https://…apk)"
                  value={dlUrl}
                  onChange={(e) => setDlUrl(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 font-mono text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
              </div>
              <Button onClick={addDlLink} disabled={!dlLabel.trim() || !dlUrl.trim()}>
                <Plus size={14} /> Add link
              </Button>
              {dlLinks && dlLinks.length > 0 && (
                <div className="space-y-2">
                  {dlLinks.map((l) => (
                    <div key={l.id} className="flex items-center gap-3 rounded-lg border border-void-700 bg-void-900 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-mist-100">{l.label}</p>
                        <p className="truncate font-mono text-[10px] text-mist-700">{l.url}</p>
                      </div>
                      {!l.is_active && <Badge tone="default">Hidden</Badge>}
                      <Button variant="outline" onClick={() => toggleDlLink(l)}>
                        {l.is_active ? <Eye size={13} /> : <EyeOff size={13} />}
                      </Button>
                      <Button variant="outline" onClick={() => removeDlLink(l.id)} className="border-signal-red/30 text-signal-red">
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card className="space-y-4">
              <div>
                <p className="text-sm font-medium text-mist-100">Player watermark (ARENA LIVE logo)</p>
                <p className="text-xs text-mist-700">
                  Only applies to direct .m3u8 streams (our own player), not to third-party embeds.
                  Use it to cover the broadcaster&apos;s own burned-in logo.
                </p>
              </div>

              <label className="flex items-center gap-2 text-sm text-mist-300">
                <input
                  type="checkbox"
                  checked={watermark?.enabled ?? true}
                  onChange={(e) => setWatermark((w) => (w ? { ...w, enabled: e.target.checked } : w))}
                />
                Show the logo over the video
              </label>

              {watermark && (
                <>
                  <div className="grid grid-cols-2 gap-2 max-w-xs">
                    {(["left", "right"] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => setWatermark({ ...watermark, side })}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                          watermark.side === side
                            ? "border-ion-500/50 bg-ion-500/10 text-ion-500"
                            : "border-void-700 text-mist-300 hover:bg-void-800"
                        }`}
                      >
                        {side === "left" ? "Top left" : "Top right"}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
                    <label className="space-y-1">
                      <span className="flex justify-between text-xs text-mist-500">
                        <span>Size</span>
                        <span className="tabular-nums text-mist-300">{watermark.size}px</span>
                      </span>
                      <input
                        type="range"
                        min={24}
                        max={200}
                        value={watermark.size}
                        onChange={(e) => setWatermark({ ...watermark, size: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between text-xs text-mist-500">
                        <span>Opacity</span>
                        <span className="tabular-nums text-mist-300">{Math.round(watermark.opacity * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={Math.round(watermark.opacity * 100)}
                        onChange={(e) => setWatermark({ ...watermark, opacity: Number(e.target.value) / 100 })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between text-xs text-mist-500">
                        <span>Horizontal nudge</span>
                        <span className="tabular-nums text-mist-300">{watermark.nudgeX}%</span>
                      </span>
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        value={watermark.nudgeX}
                        onChange={(e) => setWatermark({ ...watermark, nudgeX: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between text-xs text-mist-500">
                        <span>Vertical nudge</span>
                        <span className="tabular-nums text-mist-300">{watermark.nudgeY}%</span>
                      </span>
                      <input
                        type="range"
                        min={-50}
                        max={50}
                        value={watermark.nudgeY}
                        onChange={(e) => setWatermark({ ...watermark, nudgeY: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                  </div>

                  {/* Custom logo: paste any image URL, or re-host it on our
                      domain (same pipeline as thumbnails). Empty = default
                      ARENA LIVE logo. */}
                  <div>
                    <p className="mb-1 text-xs text-mist-500">Custom logo</p>
                    <div className="flex gap-2 max-w-lg">
                      <input
                        placeholder="Logo image URL — empty = default ARENA LIVE logo"
                        value={watermark.logoUrl}
                        onChange={(e) => setWatermark({ ...watermark, logoUrl: e.target.value })}
                        className="flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                      />
                      <button
                        type="button"
                        disabled={logoHosting || !watermark.logoUrl.trim() || !/^https?:\/\//.test(watermark.logoUrl.trim())}
                        onClick={hostWatermarkLogo}
                        className="shrink-0 rounded-lg bg-ion-500/20 px-3 py-2 text-xs text-ion-400 hover:bg-ion-500/30 disabled:opacity-50"
                        title="Re-host the external logo image on arenalive.ir"
                      >
                        {logoHosting ? "Hosting…" : "Host on our domain"}
                      </button>
                    </div>
                    {logoHostError && <p className="mt-1 text-xs text-signal-red">{logoHostError}</p>}
                  </div>

                  {/* Live preview: a mock 16:9 player with the logo placed
                      exactly like the real HlsPlayer positions it. */}
                  <div>
                    <p className="mb-1 text-xs text-mist-700">Preview</p>
                    <div className="relative aspect-video w-full max-w-md overflow-hidden rounded-lg bg-void-950 ring-1 ring-void-700">
                      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] uppercase tracking-widest text-mist-700">
                        video
                      </span>
                      {watermark.enabled && (
                        <img
                          src={watermark.logoUrl || "/logo-watermark.svg"}
                          alt=""
                          className="pointer-events-none absolute"
                          style={{
                            top: `${6 + watermark.nudgeY}%`,
                            ...(watermark.side === "right"
                              ? { right: `${4 - watermark.nudgeX}%` }
                              : { left: `${4 - watermark.nudgeX}%` }),
                            width: `${watermark.size}px`,
                            opacity: watermark.opacity,
                            filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.55))",
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <Button variant="outline" onClick={saveWatermark}>
                    {watermarkSaved ? "Saved ✓" : "Save watermark settings"}
                  </Button>
                </>
              )}
            </Card>
          </div>
          )}

          {tab === "settings" && (
          <div className="space-y-6">
            <Card className="space-y-3">
              <div>
                <p className="text-sm font-medium text-mist-100">App Worker — Sync</p>
                <p className="text-xs text-mist-700">
                  Push all matches, streams and channels to the second app worker (CF account #2).
                  Run it after your morning lineup is set. Use the per-match sync button on a match row for mid-day changes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  disabled={appSyncBusy}
                  onClick={async () => {
                    setAppSyncBusy(true);
                    setAppSyncStatus("Pushing…");
                    try {
                      const r = await fetch("/api/admin/appsync", { method: "POST" });
                      const j = await r.json().catch(() => ({}));
                      setAppSyncStatus(r.ok ? `Synced ✓ (${j.count ?? "?"} matches, ${j.channels ?? "?"} channels)` : `Failed: ${j.error || r.status}`);
                    } catch (e: any) {
                      setAppSyncStatus(`Failed: ${e?.message || e}`);
                    } finally {
                      setAppSyncBusy(false);
                    }
                  }}
                >
                  {appSyncBusy ? "Syncing…" : "Sync all to App Worker"}
                </Button>
                {appSyncStatus && <span className="text-xs text-mist-500">{appSyncStatus}</span>}
              </div>
            </Card>

            <Card className="space-y-3">
              <div>
                <p className="text-sm font-medium text-mist-100">Social profiles</p>
                <p className="text-xs text-mist-700">
                  Shown as icons in the header area and footer. Leave a field empty to hide that icon.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  placeholder="X (Twitter) URL — https://x.com/..."
                  value={socialForm.x}
                  onChange={(e) => setSocialForm({ ...socialForm, x: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="YouTube URL — https://youtube.com/@..."
                  value={socialForm.youtube}
                  onChange={(e) => setSocialForm({ ...socialForm, youtube: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Telegram channel URL — https://t.me/..."
                  value={socialForm.telegram}
                  onChange={(e) => setSocialForm({ ...socialForm, telegram: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Instagram URL — https://instagram.com/..."
                  value={socialForm.instagram}
                  onChange={(e) => setSocialForm({ ...socialForm, instagram: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
              </div>
              <Button variant="outline" onClick={saveSocials} disabled={socialsSaved === null}>
                {socialsSaved ? "Saved ✓" : "Save social links"}
              </Button>
            </Card>

            <Card>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-mist-100">App update popup</p>
                  <p className="text-xs text-mist-700">
                    Show a &quot;please update&quot; popup to site visitors. Dismissed devices hide it for 7 days. The Update button links to /app.
                  </p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-mist-100">
                  <input
                    type="checkbox"
                    checked={popupForm.enabled}
                    onChange={(e) => setPopupForm({ ...popupForm, enabled: e.target.checked })}
                    className="h-4 w-4"
                  />
                  Enabled
                </label>
              </div>
              <div className="mt-3 grid gap-2">
                <input
                  placeholder="Popup title — e.g. New Version Available"
                  value={popupForm.title}
                  onChange={(e) => setPopupForm({ ...popupForm, title: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <textarea
                  placeholder="Popup text"
                  rows={2}
                  value={popupForm.text}
                  onChange={(e) => setPopupForm({ ...popupForm, text: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Popup image URL (optional — e.g. a branded banner)"
                  value={popupForm.image}
                  onChange={(e) => setPopupForm({ ...popupForm, image: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <Button variant="outline" onClick={saveUpdatePopup} disabled={popupSaved === null}>
                  {popupSaved ? "Saved ✓" : "Save update popup"}
                </Button>
              </div>
            </Card>

            <Card className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-mist-100">Referral rewards — Coming soon</p>
                <p className="text-xs text-mist-700">
                  {referralEnabled
                    ? "ENABLED — users see the referral link + progress bar in their profile. 10 invites = 3 months Premium (auto-granted)."
                    : "Off — hidden from users. Turn on when the campaign starts. 10 invited users = 3 months Premium (18+ access), granted automatically."}
                </p>
              </div>
              <Button
                variant={referralEnabled ? "ghost" : "outline"}
                onClick={async () => {
                  const next = !referralEnabled;
                  setReferralEnabled(next);
                  await fetch("/api/admin/settings", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ referralEnabled: next }),
                  });
                }}
              >
'                {referralEnabled ? "Disable" : "Enable"}
              </Button>
            </Card>

            <Card className="space-y-3">
              <div>
                <p className="text-sm font-medium text-mist-100">Emergency banner</p>
                <p className="text-xs text-mist-700">
                  {emergencyBanner.enabled
                    ? "VISIBLE site-wide — shown above content on every page."
                    : "Hidden. Turn on only in emergencies (war, outage, maintenance)."}
                </p>
              </div>
              <input
                placeholder="Banner text — e.g. به دلیل شرایط خاص ممکن است پخش‌ها به‌موقع به‌روزرسانی نشوند"
                value={emergencyBanner.text}
                onChange={(e) => setEmergencyBanner({ ...emergencyBanner, text: e.target.value })}
                className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
              />
              <div className="flex items-center gap-2">
                <span className="text-xs text-mist-500">Color:</span>
                {(
                  [
                    { key: "green" as const, label: "🟢 Green", swatch: "bg-[#16A34A]" },
                    { key: "orange" as const, label: "🟠 Orange", swatch: "bg-signal-amber" },
                  ]
                ).map((c) => (
                  <button
                    key={c.key}
                    onClick={() => setEmergencyBanner({ ...emergencyBanner, color: c.key })}
                    className={
                      "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors " +
                      ((emergencyBanner.color ?? "green") === c.key
                        ? "border-[#8B5CF6] bg-[#8B5CF6]/15 text-mist-100"
                        : "border-void-700 bg-void-900 text-mist-500 hover:text-mist-300")
                    }
                  >
                    <span className={"h-3 w-3 rounded-full " + c.swatch} />
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <Button
                  variant={emergencyBanner.enabled ? "ghost" : "outline"}
                  onClick={() => saveEmergencyBanner({ ...emergencyBanner, enabled: !emergencyBanner.enabled })}
                >
                  {emergencyBanner.enabled ? "Hide banner" : "Show banner"}
                </Button>
                <Button variant="outline" onClick={() => saveEmergencyBanner(emergencyBanner)}>
                  {bannerSaved ? "Saved ✓" : "Save text"}
                </Button>
              </div>
            </Card>

            <Card>
              <p className="text-sm font-semibold text-mist-100 mb-1">📢 Ad placements (Adsterra)</p>
              <p className="text-xs text-mist-700 mb-3">
                Paste each ad unit&apos;s code from Adsterra → Websites → GET CODE. Toggle a slot on/off without deleting
                its code; an empty field removes the slot entirely.
              </p>
              <div className="space-y-3">
                {(
                  [
                    { key: "socialBar", label: "Social Bar (site-wide)" },
                    { key: "nativeBanner", label: "Native Banner (feed)" },
                    { key: "banner728", label: "Banner 728×90 (desktop top)" },
                    { key: "banner320", label: "Banner 320×50 (mobile top)" },
                    { key: "banner300", label: "Banner 300×250 (rectangle)" },
                  ] as const
                ).map((f) => {
                  const slot = adForm[f.key] ?? { code: "", enabled: false };
                  const hasCode = !!slot.code.trim();
                  return (
                    <div key={f.key} className={"rounded-lg border p-3 " + (hasCode ? (slot.enabled ? "border-[#22C55E]/40 bg-[#22C55E]/5" : "border-void-700 bg-void-900") : "border-void-800 bg-void-900/50")}>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-mist-300">{f.label}</span>
                          {hasCode ? (
                            slot.enabled ? (
                              <span className="rounded-full bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-bold text-[#22C55E]">● Active</span>
                            ) : (
                              <span className="rounded-full bg-void-700 px-2 py-0.5 text-[10px] font-bold text-mist-500">○ Paused</span>
                            )
                          ) : (
                            <span className="rounded-full bg-void-800 px-2 py-0.5 text-[10px] font-bold text-mist-700">— Empty</span>
                          )}
                        </div>
                        {hasCode && (
                          <button
                            type="button"
                            onClick={() => setAdSlot(f.key, { enabled: !slot.enabled })}
                            className={"relative h-5 w-9 rounded-full transition-colors " + (slot.enabled ? "bg-[#22C55E]" : "bg-void-700")}
                            aria-label={slot.enabled ? "Disable ad" : "Enable ad"}
                          >
                            <span className={"absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all " + (slot.enabled ? "left-[18px]" : "left-0.5")} />
                          </button>
                        )}
                      </div>
                      <textarea
                        value={slot.code}
                        onChange={(e) => setAdSlot(f.key, { code: e.target.value, enabled: slot.enabled || !!e.target.value.trim() })}
                        rows={3}
                        spellCheck={false}
                        className="w-full rounded-lg border border-void-700 bg-void-950 px-3 py-2 font-mono text-[11px] text-mist-300 focus:border-[#8B5CF6] focus:outline-none"
                        placeholder="<script ...></script>"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <Button variant="outline" onClick={saveAdCodes}>
                  {adsSaved ? "Saved ✓" : "Save ad codes"}
                </Button>
                <span className="text-xs text-mist-700">{Object.values(adForm).filter((s) => s?.code?.trim() && s.enabled).length} of 5 slots active</span>
              </div>
            </Card>

            <Card className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-mist-100">Channels section</p>
                <p className="text-xs text-mist-700">
                  {channelsSectionEnabled === false
                    ? "Currently hidden — visitors see a \"Coming soon\" page and the nav link is gone."
                    : "Currently visible to everyone."}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={toggleChannelsSection}
                disabled={channelsSectionEnabled === null}
                className={channelsSectionEnabled === false ? "border-signal-red/30 text-signal-red" : ""}
              >
                {channelsSectionEnabled === false ? "Turn on" : "Turn off"}
              </Button>
            </Card>
          </div>
          )}

          {tab === "channels" && (
          <div className="space-y-6">
            <Card className="space-y-3">
              <p className="text-sm font-medium text-mist-100">{channelEditingId ? "Edit channel" : "New channel"}</p>
              {/* Quick-edit: dropdown subject → dropdown channel → load into form (no scrolling) */}
              {(
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-ion-500/30 bg-ion-500/5 p-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-mist-700">موضوع (دسته)</label>
                    <select
                      value={quickEditCat}
                      onChange={(e) => { setQuickEditCat(e.target.value); setQuickEditCh(""); }}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100"
                    >
                      <option value="">— انتخاب موضوع —</option>
                      {(Array.from(new Set([...(channels ?? []).map((c) => c.category), "news", "movies", "music", "sport", "series", "adult", "other"])) as Channel["category"][]).map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-mist-700">کانال</label>
                    <select
                      value={quickEditCh}
                      onChange={(e) => {
                        const id = e.target.value;
                        setQuickEditCh(id);
                        const c = channels?.find((x) => x.id === id);
                        if (c) {
                          startEditChannel(c);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }
                      }}
                      disabled={!quickEditCat}
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 disabled:opacity-40"
                    >
                      <option value="">{quickEditCat ? "— انتخاب کانال —" : "اول موضوع را انتخاب کن"}</option>
                      {channels?.filter((c) => c.category === quickEditCat).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[11px] text-mist-700 sm:col-span-2">کانال را انتخاب کن → فرم زیرش خودکار پر می‌شود → ادیت کن → Save changes</p>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  placeholder="Channel name"
                  value={channelForm.name}
                  onChange={(e) => setChannelForm({ ...channelForm, name: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <select
                  value={channelForm.category}
                  onChange={(e) => setChannelForm({ ...channelForm, category: e.target.value as Channel["category"] })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100"
                >
                  <option value="movies">Movies</option>
                  <option value="series">Series</option>
                  <option value="music">Music</option>
                  <option value="news">News</option>
                  <option value="sport">Sport</option>
                  <option value="kids">Kids</option>
                  <option value="documentary">Documentary</option>
                  <option value="entertainment">Entertainment</option>
                  <option value="adult">18+ (premium only)</option>
                  <option value="other">Other</option>
                </select>
                <input
                  placeholder="Logo URL (optional)"
                  value={channelForm.logoUrl}
                  onChange={(e) => setChannelForm({ ...channelForm, logoUrl: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
                <input
                  placeholder=".m3u8 URL"
                  value={channelForm.hlsUrl}
                  onChange={(e) => setChannelForm({ ...channelForm, hlsUrl: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2 font-mono"
                />
                <input
                  placeholder="App Referer (optional — e.g. https://salmal1000.com/)"
                  value={channelForm.appReferer}
                  onChange={(e) => setChannelForm({ ...channelForm, appReferer: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="App Origin (optional — e.g. https://salmal1000.com)"
                  value={channelForm.appOrigin}
                  onChange={(e) => setChannelForm({ ...channelForm, appOrigin: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="App User-Agent (optional — blank = default)"
                  value={channelForm.appUserAgent}
                  onChange={(e) => setChannelForm({ ...channelForm, appUserAgent: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2 font-mono"
                />
                <textarea
                  placeholder="📝 App description (SEO text shown under the player & in the channel list — write it like a website description)"
                  value={channelForm.appDescription}
                  onChange={(e) => setChannelForm({ ...channelForm, appDescription: e.target.value })}
                  rows={3}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
                <div className="flex items-center gap-6 sm:col-span-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-mist-300">
                    <input
                      type="checkbox"
                      checked={channelForm.showOnSite}
                      onChange={(e) => setChannelForm({ ...channelForm, showOnSite: e.target.checked })}
                      className="h-4 w-4 accent-[#A855F7]"
                    />
                    Show on website
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-mist-300">
                    <input
                      type="checkbox"
                      checked={channelForm.showOnApp}
                      onChange={(e) => setChannelForm({ ...channelForm, showOnApp: e.target.checked })}
                      className="h-4 w-4 accent-[#A855F7]"
                    />
                    Show in app
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-mist-300">
                    <input
                      type="checkbox"
                      checked={channelForm.appOnly}
                      onChange={(e) => setChannelForm({ ...channelForm, appOnly: e.target.checked })}
                      className="h-4 w-4 accent-[#A855F7]"
                    />
                    ⭐ App-exclusive (Only on App)
                  </label>
                  <span className="text-[11px] text-mist-700">Untick a platform to hide the channel there — e.g. app-only channels.</span>
                </div>
                <input
                  placeholder="Backup 1 .m3u8 URL (optional)"
                  value={channelForm.hlsUrlBackup}
                  onChange={(e) => setChannelForm({ ...channelForm, hlsUrlBackup: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2 font-mono"
                />
                <input
                  placeholder="Backup 2 .m3u8 URL (optional)"
                  value={channelForm.hlsUrlBackup2}
                  onChange={(e) => setChannelForm({ ...channelForm, hlsUrlBackup2: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2 font-mono"
                />
                <input
                  placeholder="Embed iframe code (optional — e.g. Vercel player)"
                  value={channelForm.embedCode}
                  onChange={(e) => setChannelForm({ ...channelForm, embedCode: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
                <input
                  placeholder="Embed backup 1 (optional)"
                  value={channelForm.embedCodeBackup}
                  onChange={(e) => setChannelForm({ ...channelForm, embedCodeBackup: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Embed backup 2 (optional)"
                  value={channelForm.embedCodeBackup2}
                  onChange={(e) => setChannelForm({ ...channelForm, embedCodeBackup2: e.target.value })}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={saveChannel} disabled={channelSaving || !channelForm.name.trim()}>
                  <Save size={14} /> {channelEditingId ? "Save changes" : "Add channel"}
                </Button>
                {channelEditingId && (
                  <Button variant="outline" onClick={cancelEditChannel}>
                    Cancel
                  </Button>
                )}
              </div>
              {channelError && <p className="text-xs text-signal-red">{channelError}</p>}

              {/* Quality variants (master playlist) — only while editing a channel */}
              {channelEditingId && (
                <QualityEditor channelId={channelEditingId} />
              )}
            </Card>

            {!channels && <Skeleton className="h-40 w-full" />}
            {channels && channels.length === 0 && (
              <EmptyState title="No channels yet" description="Add one above." />
            )}
            {channels &&
              (Array.from(new Set(channels.map((c) => c.category))) as Channel["category"][])
                .map((cat) => ({ cat, list: channels.filter((c) => c.category === cat) }))
                .filter(({ list }) => list.length > 0)
                .map(({ cat, list }) => (
                  <div key={cat}>
                    <h3 className="mb-2 text-xs uppercase tracking-widest text-mist-700 capitalize">{cat}</h3>
                    <div className="space-y-2">
                      {list.map((c, i) => (
                        <Card key={c.id} className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex items-center gap-2">
                            {c.logo_url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={c.logo_url} alt="" className="h-8 w-8 shrink-0 rounded-md object-cover bg-void-800" />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm text-mist-100">{c.name}</p>
                              {!c.is_active && <Badge tone="default">Hidden</Badge>}
                            </div>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            <Button variant="outline" onClick={() => moveChannel(list, i, -1)} disabled={i === 0}>
                              <ArrowUp size={13} />
                            </Button>
                            <Button variant="outline" onClick={() => moveChannel(list, i, 1)} disabled={i === list.length - 1}>
                              <ArrowDown size={13} />
                            </Button>
                            <Button variant="outline" onClick={() => toggleChannelActive(c)}>
                              {c.is_active ? <Eye size={13} /> : <EyeOff size={13} />}
                            </Button>
                            <Button variant="outline" onClick={() => startEditChannel(c)}>
                              <Pencil size={13} />
                            </Button>
                            <Button variant="outline" onClick={() => removeChannel(c.id)} className="border-signal-red/30 text-signal-red">
                              <Trash2 size={13} />
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </div>
                ))}
          </div>
          )}


          {tab === "video" && (
            <VideoBotPanel />
          )}
          {tab === "slider" && (
          <div>
            <h2 className="font-display text-sm uppercase tracking-widest text-mist-700 mb-3">Slider</h2>
            <div className="flex gap-2">
              {(["matches", "channels"] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSlideSection(sec)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                    slideSection === sec
                      ? "border-ion-500/50 bg-ion-500/10 text-ion-500"
                      : "border-void-700 text-mist-300 hover:bg-void-800"
                  }`}
                >
                  {sec === "matches" ? "Matches page" : "Channels page"}
                </button>
              ))}
            </div>
            <Card className="space-y-3">
              <p className="text-sm font-medium text-mist-100">Add slide</p>
              <p className="text-xs text-mist-700">
                Any image works, but 1280×720 (16:9) fits the banner exactly — other sizes get cropped to fill it.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  placeholder="Image URL"
                  value={slideImageUrl}
                  onChange={(e) => setSlideImageUrl(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
                <input
                  placeholder="Link URL (optional — opens when tapped)"
                  value={slideLinkUrl}
                  onChange={(e) => setSlideLinkUrl(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
              </div>
              <Button onClick={addSlide} disabled={slideSaving || !slideImageUrl.trim()}>
                <Plus size={14} /> Add slide
              </Button>
              {slideError && <p className="text-xs text-signal-red">{slideError}</p>}
            </Card>

            {!slides && <Skeleton className="h-24 w-full mt-3" />}
            {slides && slides.filter((x) => (x.section ?? "matches") === slideSection).length === 0 && (
              <div className="mt-3">
                <EmptyState title="No slides yet" description="Add one above to show it on the homepage." />
              </div>
            )}
            {slides && slides.filter((x) => (x.section ?? "matches") === slideSection).length > 0 && (
              <div className="space-y-2 mt-3">
                {slides.filter((x) => (x.section ?? "matches") === slideSection).map((s, i) => (
                  <Card key={s.id} className="flex items-center gap-3">
                    <img
                      src={s.image_url}
                      alt=""
                      className="h-12 w-20 shrink-0 rounded-md object-cover bg-void-800"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-mist-300">{s.image_url}</p>
                      {s.link_url && <p className="truncate text-xs text-mist-700">{s.link_url}</p>}
                      {!s.is_active && <Badge tone="default">Hidden</Badge>}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="outline" onClick={() => moveSlide(i, -1)} disabled={i === 0}>
                        <ArrowUp size={13} />
                      </Button>
                      <Button variant="outline" onClick={() => moveSlide(i, 1)} disabled={i === slides.length - 1}>
                        <ArrowDown size={13} />
                      </Button>
                      <Button variant="outline" onClick={() => toggleSlideActive(s)}>
                        {s.is_active ? <Eye size={13} /> : <EyeOff size={13} />}
                      </Button>
                      <Button variant="outline" onClick={() => removeSlide(s.id)} className="border-signal-red/30 text-signal-red">
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
          )}

          {tab === "slider" && (
          <div className="mt-6">
            <h2 className="font-display text-sm uppercase tracking-widest text-mist-700 mb-3">📱 App banners (mobile slider)</h2>
            <Card className="space-y-3">
              <p className="text-sm font-medium text-mist-100" id="app-banner-form">{abEditingId ? "Edit app banner" : "Add app banner"}</p>
              <p className="text-xs text-mist-700">Banners shown in the mobile app's home slider (not the website). Any landscape image works — 1280×720 fits best.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  placeholder="Title (required)"
                  value={abTitle}
                  onChange={(e) => setAbTitle(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Subtitle (optional)"
                  value={abSub}
                  onChange={(e) => setAbSub(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Image URL (required)"
                  value={abImage}
                  onChange={(e) => setAbImage(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
                <input
                  placeholder="Link URL (optional — opens when tapped)"
                  value={abLink}
                  onChange={(e) => setAbLink(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
              </div>
              <Button onClick={submitAppBanner} disabled={abSaving || !abTitle.trim() || !abImage.trim()}>
                {abEditingId ? <><Save size={14} /> Save changes</> : <><Plus size={14} /> Add app banner</>}
              </Button>
              {abEditingId && (
                <Button variant="ghost" onClick={cancelEditAppBanner}>Cancel edit</Button>
              )}
              {abError && <p className="text-xs text-signal-red">{abError}</p>}
            </Card>

            {!appBanners && <Skeleton className="h-24 w-full mt-3" />}
            {appBanners && appBanners.length === 0 && (
              <div className="mt-3">
                <EmptyState title="No app banners yet" description="Add one above to show it in the app." />
              </div>
            )}
            {appBanners && appBanners.length > 0 && (
              <div className="space-y-2 mt-3">
                {appBanners.map((b) => (
                  <Card key={b.id} className="flex items-center gap-3">
                    <img src={b.image_url} alt="" className="h-12 w-20 shrink-0 rounded-md object-cover bg-void-800" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-mist-100">{b.title}</p>
                      {b.subtitle && <p className="truncate text-xs text-mist-700">{b.subtitle}</p>}
                      {!b.is_active && <Badge tone="default">Hidden</Badge>}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="outline" onClick={() => editAppBanner(b)}>
                        <Pencil size={13} />
                      </Button>
                      <Button variant="outline" onClick={() => toggleAppBanner(b)}>
                        {b.is_active ? <Eye size={13} /> : <EyeOff size={13} />}
                      </Button>
                      <Button variant="outline" onClick={() => removeAppBanner(b.id)} className="border-signal-red/30 text-signal-red">
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
          )}

{tab === "stats" && (
          <div className="space-y-4">
            <h2 className="font-display text-sm uppercase tracking-widest text-mist-700 mb-3 flex items-center gap-1.5">
              <Users size={13} /> Daily views — last 14 days
            </h2>
            {!viewStats && <Skeleton className="h-40 w-full" />}
            {viewStats && (
              <>
                <Card className="p-4">
                  <p className="text-xs text-mist-700 uppercase tracking-widest">Total views (14d)</p>
                  <p className="mt-1 font-display text-3xl text-mist-100 tabular-nums">{viewStats.total14.toLocaleString()}</p>
                  <div className="mt-4 flex items-end gap-1 h-28">
                    {viewStats.days.length === 0 && <p className="text-xs text-mist-700">No data yet — the beacon just went live; numbers appear from today.</p>}
                    {viewStats.days.map((d) => {
                      const max = Math.max(...viewStats.days.map((x) => x.views), 1);
                      return (
                        <div key={d.day} className="flex-1 flex flex-col items-center gap-1" title={`${d.day}: ${d.views}`}>
                          <div className="w-full rounded-t bg-ion-500/70" style={{ height: `${Math.max(4, (d.views / max) * 100)}%` }} />
                          <span className="text-[9px] text-mist-700 tabular-nums">{d.day.slice(5)}</span>
                        </div>
                      );
                    })}
                  </div>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-mist-700 uppercase tracking-widest mb-2">Top pages (14d)</p>
                  <div className="space-y-1">
                    {viewStats.top.map((t) => (
                      <div key={t.path} className="flex items-center justify-between gap-3 text-sm">
                        <Link href={t.path} className="truncate text-mist-100 hover:text-ion-400">{t.path}</Link>
                        <span className="tabular-nums text-mist-700">{t.views.toLocaleString()}</span>
                      </div>
                    ))}
                    {viewStats.top.length === 0 && <p className="text-xs text-mist-700">—</p>}
                  </div>
                </Card>
              </>
            )}
          </div>
        )}

          {tab === "reports" && (
          <div>
            <h2 className="font-display text-sm uppercase tracking-widest text-mist-700 mb-3 flex items-center gap-1.5">
              <Flag size={13} /> Reported chat messages
            </h2>
            {!reports && <Skeleton className="h-24 w-full" />}
            {reports && reports.length === 0 && <EmptyState title="No open reports" description="Messages users flag in live chat show up here." />}
            {reports && reports.length > 0 && (
              <div className="space-y-2">
                {reports.map((r) => {
                  const author = users?.find((u) => u.id === r.authorId);
                  return (
                    <Card key={r.messageId} className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-mist-700">
                            <span className="text-ion-500">{r.authorName || "Member"}</span>
                            {author ? ` (@${author.username})` : ""} · {new Date(r.sentAt).toLocaleString()} ·{" "}
                            <Link href={`/matches/${r.matchId}`} className="hover:text-mist-300">open match</Link>
                          </p>
                          <p className="mt-1 break-words text-sm text-mist-100">{r.message}</p>
                          <p className="mt-1 text-xs text-mist-700">
                            {r.reportCount} {r.reportCount === 1 ? "report" : "reports"} · {r.reasons.join(", ") || "other"}
                            {r.reporters.length > 0 && ` · by ${r.reporters.slice(0, 3).map((n) => "@" + n).join(", ")}${r.reporters.length > 3 ? "…" : ""}`}
                          </p>
                        </div>
                        <Badge tone="danger">{r.reportCount}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-2 border-t border-void-700 pt-3">
                        <Button
                          variant="outline"
                          disabled={reportBusyId === r.messageId}
                          onClick={() => resolveReport(r.messageId, "delete")}
                          className="border-signal-red/30 text-signal-red"
                        >
                          <Trash2 size={13} /> Delete message
                        </Button>
                        {author && !author.isMuted && (
                          <Button
                            variant="outline"
                            disabled={reportBusyId === r.messageId || userBusyId === author.id}
                            onClick={async () => {
                              await updateUser(author.id, { isMuted: true });
                              await resolveReport(r.messageId, "delete");
                            }}
                          >
                            <VolumeX size={13} /> Delete & mute author
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          disabled={reportBusyId === r.messageId}
                          onClick={() => resolveReport(r.messageId, "dismiss")}
                        >
                          <Check size={13} /> Dismiss
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
          )}

          {tab === "users" && (
          <div>
            <h2 className="font-display text-sm uppercase tracking-widest text-mist-700 mb-3 flex items-center gap-1.5">
              <Users size={13} /> Users
            </h2>
            <Card className="mb-4 space-y-3">
              <p className="text-sm font-medium text-mist-100">🔔 App notifications & update</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  placeholder="Notification title"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <input
                  placeholder="Tap URL (optional)"
                  value={notifUrl}
                  onChange={(e) => setNotifUrl(e.target.value)}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                />
                <textarea
                  placeholder="Message shown on users' phones…"
                  value={notifBody}
                  onChange={(e) => setNotifBody(e.target.value)}
                  rows={2}
                  className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                />
              </div>
              <Button onClick={sendNotif} disabled={!notifTitle.trim() || !notifBody.trim()}>
                <Plus size={14} /> Send notification
              </Button>

              <div className="border-t border-void-700 pt-3">
                <p className="text-xs font-bold uppercase tracking-widest text-mist-700">In-app update</p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    placeholder="Latest versionCode (e.g. 11)"
                    value={upVer}
                    onChange={(e) => setUpVer(e.target.value)}
                    className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <input
                    placeholder="Version name (e.g. 1.1.0)"
                    value={upName}
                    onChange={(e) => setUpName(e.target.value)}
                    className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                  />
                  <input
                    placeholder="APK direct URL"
                    value={upUrl}
                    onChange={(e) => setUpUrl(e.target.value)}
                    className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 font-mono text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                  />
                  <input
                    placeholder="Release notes"
                    value={upNotes}
                    onChange={(e) => setUpNotes(e.target.value)}
                    className="rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 sm:col-span-2"
                  />
                </div>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-mist-300">
                  <input type="checkbox" checked={upForce} onChange={(e) => setUpForce(e.target.checked)} className="h-4 w-4 accent-[#A855F7]" />
                  Force update (block the app until updated)
                </label>
                <Button onClick={saveUpdateCfg} className="mt-2" variant="outline">Save update config</Button>
              </div>

              {notifyMsg && <p className="text-xs text-mist-300">{notifyMsg}</p>}
              {appNotifs && appNotifs.length > 0 && (
                <div className="space-y-1 border-t border-void-700 pt-2">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-mist-700">Recent</p>
                  {appNotifs.slice(0, 5).map((n) => (
                    <div key={n.id} className="flex items-center gap-2 text-xs text-mist-500">
                      <span className="min-w-0 flex-1 truncate">🔔 {n.title} — {n.body}</span>
                      <button
                        onClick={async () => { await fetch(`/api/admin/app-notify?id=${n.id}`, { method: "DELETE" }); await loadAppNotify(); }}
                        className="shrink-0 text-signal-red hover:underline"
                      >delete</button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="mb-4 space-y-3">
              <p className="text-sm font-medium text-mist-100">💰 App payments (crypto — $2 / 3 months premium)</p>
              {!appPayments && <Skeleton className="h-16 w-full" />}
              {appPayments && appPayments.length === 0 && (
                <p className="text-xs text-mist-700">No payment requests yet.</p>
              )}
              {appPayments && appPayments.length > 0 && (
                <div className="space-y-2">
                  {appPayments.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 rounded-lg border border-void-700 bg-void-900 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-mist-100">
                          {p.arena_live_users?.username ?? p.user_id.slice(0, 8)} — {p.wallet?.toUpperCase() ?? "?"}
                        </p>
                        <p className="truncate font-mono text-[10px] text-mist-700">{p.tx_ref}</p>
                      </div>
                      {p.status === "pending" ? (
                        <div className="flex shrink-0 gap-1">
                          <Button variant="outline" onClick={() => reviewAppPayment(p.id, "approve")}>Approve</Button>
                          <Button variant="outline" onClick={() => reviewAppPayment(p.id, "reject")} className="border-signal-red/30 text-signal-red">Reject</Button>
                        </div>
                      ) : (
                        <Badge tone={p.status === "approved" ? "preview" : "default"}>{p.status}</Badge>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <input
              type="search"
              placeholder="Search by username, display name, or email…"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              className="mb-3 w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
            />
            {!users && <Skeleton className="h-24 w-full" />}
            {users && users.length === 0 && <EmptyState title="No users yet" description="Accounts will show up here once people register." />}
            {users && users.length > 0 && (
              <div className="space-y-2">
                {filteredUsers!.map((u) => (
                  <Card key={u.id} className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm text-mist-100">{u.displayName || u.username}</p>
                          <span className="text-xs text-mist-700">@{u.username}</span>
                          {u.isAdmin && (
                            <Badge tone="default">
                              <ShieldCheck size={10} className="mr-1 inline" /> Admin
                            </Badge>
                          )}
                          {u.isMuted && (
                            <Badge tone="default">
                              <VolumeX size={10} className="mr-1 inline" /> Muted
                            </Badge>
                          )}
                          {u.plan === "premium" && (
                            <Badge tone="default">
                              <Crown size={10} className="mr-1 inline text-amber-400" />
                              Premium{u.planExpiresAt ? ` · ${new Date(u.planExpiresAt).toLocaleDateString()}` : " · lifetime"}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-mist-700">
                          {u.invitedByUsername ? `Invited by @${u.invitedByUsername}` : "Joined with seed code"} ·{" "}
                          {u.invitedCount} invited · joined {new Date(u.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          variant="outline"
                          disabled={userBusyId === u.id}
                          onClick={() => updateUser(u.id, { isMuted: !u.isMuted })}
                          className={u.isMuted ? "border-signal-red/30 text-signal-red" : ""}
                        >
                          {u.isMuted ? <Volume2 size={13} /> : <VolumeX size={13} />}
                        </Button>
                        <Button
                          variant="outline"
                          disabled={userBusyId === u.id}
                          onClick={() => {
                            if (u.isAdmin && !confirm(`Remove admin access from @${u.username}?`)) return;
                            updateUser(u.id, { isAdmin: !u.isAdmin });
                          }}
                          className={u.isAdmin ? "border-ion-500/40 text-ion-500" : ""}
                        >
                          <Shield size={13} />
                        </Button>
                        <Button
                          variant="outline"
                          disabled={userBusyId === u.id}
                          onClick={() => {
                            if (u.plan === "premium") {
                              if (!confirm(`Revoke premium from @${u.username}?`)) return;
                              updateUser(u.id, { plan: "free", planExpiresAt: null });
                            } else {
                              const months = prompt(
                                `Premium months for @${u.username}? (empty or 0 = lifetime)`,
                                "1"
                              );
                              if (months === null) return;
                              const n = parseInt(months, 10);
                              const expiry =
                                !n || n <= 0
                                  ? null
                                  : new Date(Date.now() + n * 30 * 24 * 60 * 60 * 1000).toISOString();
                              updateUser(u.id, { plan: "premium", planExpiresAt: expiry });
                            }
                          }}
                          className={u.plan === "premium" ? "border-amber-400/40 text-amber-400" : ""}
                        >
                          <Crown size={13} />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-void-700 pt-3">
                      <label className="flex items-center gap-1.5 text-xs text-mist-700">
                        Invite limit
                        <input
                          type="number"
                          min={1}
                          placeholder="∞"
                          defaultValue={u.inviteMaxUses ?? ""}
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            const parsed = v ? parseInt(v, 10) : null;
                            if (parsed !== u.inviteMaxUses) updateUser(u.id, { inviteMaxUses: parsed });
                          }}
                          className="w-16 rounded-md border border-void-700 bg-void-900 px-2 py-1 text-xs text-mist-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-mist-700">
                        Expires
                        <input
                          type="date"
                          defaultValue={u.inviteExpiresAt ? u.inviteExpiresAt.slice(0, 10) : ""}
                          onBlur={(e) => {
                            const v = e.target.value || null;
                            const current = u.inviteExpiresAt ? u.inviteExpiresAt.slice(0, 10) : null;
                            if (v !== current) updateUser(u.id, { inviteExpiresAt: v ? new Date(v).toISOString() : null });
                          }}
                          className="rounded-md border border-void-700 bg-void-900 px-2 py-1 text-xs text-mist-100"
                        />
                      </label>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
          )}
          </div>

          <nav className="flex shrink-0 gap-1 overflow-x-auto rounded-lg border border-void-700 bg-void-900 p-1 md:w-52 md:flex-col md:overflow-visible">
            {(
              [
                { id: "matches", label: "Matches", icon: CalendarDays },
                { id: "archive", label: "Archive", icon: Newspaper },
                { id: "channels", label: "Channels", icon: Tv2 },
                { id: "video", label: "Video Bot", icon: Video },
                { id: "slider", label: "Homepage Slider", icon: GalleryHorizontal },
                { id: "branding", label: "Player Branding", icon: Image },
                { id: "users", label: "Users", icon: Users },
                { id: "stats", label: "Stats", icon: Users },
                { id: "reports", label: reportsLabel(reports), icon: Flag },
                { id: "settings", label: "Settings", icon: Settings },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                  tab === id ? "bg-ion-500 text-void-950" : "text-mist-500 hover:text-mist-300"
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}

/** ------------------------------------------------------------------
 * Quality variants editor (master playlist system).
 * Shown under the channel form while editing. Entries become the HLS
 * master playlist served at /api/master/<channelId>.m3u8 — the app's
 * player lists them in its quality menu automatically.
 * ------------------------------------------------------------------ */
function QualityEditor({ channelId }: { channelId: string }) {
  interface Q { id: string; label: string; url: string; sort_order: number }
  const [qualities, setQualities] = useState<Q[] | null>(null);
  const [qLabel, setQLabel] = useState("");
  const [qUrl, setQUrl] = useState("");
  const [qSaving, setQSaving] = useState(false);
  const [qError, setQError] = useState<string | null>(null);

  async function loadQ() {
    const res = await fetch(`/api/admin/channel-qualities?channelId=${channelId}`);
    if (res.ok) setQualities(((await res.json()) as { qualities: Q[] }).qualities);
  }
  useEffect(() => { setQualities(null); loadQ(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [channelId]);

  async function addQ() {
    if (!qLabel.trim() || !qUrl.trim()) return;
    setQSaving(true); setQError(null);
    try {
      const res = await fetch("/api/admin/channel-qualities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId, label: qLabel.trim(), url: qUrl.trim(), sortOrder: qualities?.length ?? 0 }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not add quality.");
      setQLabel(""); setQUrl("");
      await loadQ();
    } catch (err) {
      setQError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setQSaving(false);
    }
  }

  async function delQ(id: string) {
    if (!confirm("Remove this quality variant?")) return;
    await fetch(`/api/admin/channel-qualities?id=${id}`, { method: "DELETE" });
    await loadQ();
  }

  return (
    <div className="rounded-lg border border-ion-500/30 bg-ion-500/5 p-3 space-y-2">
      <p className="text-xs font-medium text-mist-100">🎬 Quality variants (master playlist)</p>
      <p className="text-xs text-mist-700">
        Add one entry per quality (best first). The app gets a master playlist at
        /api/master/&lt;id&gt;.m3u8 and shows these labels in its quality menu. Upstream URLs are
        signed and proxied — they never reach the player.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          placeholder='Label — e.g. "1080p" or "FHD"'
          value={qLabel}
          onChange={(e) => setQLabel(e.target.value)}
          className="w-full sm:w-40 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <input
          placeholder="Stream URL (hls/ts/xtream link for this quality)"
          value={qUrl}
          onChange={(e) => setQUrl(e.target.value)}
          className="w-full flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <Button onClick={addQ} disabled={qSaving || !qLabel.trim() || !qUrl.trim()}>
          <Plus size={14} /> Add
        </Button>
      </div>
      {qError && <p className="text-xs text-signal-red">{qError}</p>}
      {qualities === null && <Skeleton className="h-10 w-full" />}
      {qualities !== null && qualities.length === 0 && (
        <p className="text-xs text-mist-700">No qualities yet — the channel uses its main hls_url.</p>
      )}
      {qualities !== null && qualities.length > 0 && (
        <div className="space-y-1.5">
          {qualities.map((q) => (
            <div key={q.id} className="flex items-center gap-2 rounded-md border border-void-700 bg-void-900 px-2.5 py-1.5">
              <span className="shrink-0 rounded bg-ion-500/15 px-2 py-0.5 text-xs font-medium text-ion-300">{q.label}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-mist-500">{q.url}</span>
              <button onClick={() => delQ(q.id)} className="shrink-0 text-mist-500 hover:text-signal-red" title="Remove">
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** ------------------------------------------------------------------
 * Per-match quality variants editor (APP master playlist).
 * Shown under the match form's "Main app" URL while editing a match.
 * Old app versions see each quality as a selectable app_stream source;
 * new versions render qualities[] as a proper quality menu.
 * ------------------------------------------------------------------ */
function MatchQualityEditor({ matchId }: { matchId: string | null }) {
  interface Q { id: string; label: string; url: string; referer: string | null; user_agent: string | null; sort_order: number }
  const [qualities, setQualities] = useState<Q[] | null>(null);
  const [qLabel, setQLabel] = useState("");
  const [qUrl, setQUrl] = useState("");
  const [qReferer, setQReferer] = useState("");
  const [qSaving, setQSaving] = useState(false);
  const [qError, setQError] = useState<string | null>(null);
  // For a brand-new match (no id yet) entries queue here and flush to the
  // API as soon as the first save creates the match.
  const [pending, setPending] = useState<Q[]>([]);
  const [qPaste, setQPaste] = useState("");
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);

  // Parse a pasted master playlist (#EXT-X-STREAM-INF) or plain #EXTINF list
  // into quality entries and bulk-add them.
  function parsePaste() {
    const lines = qPaste.split(/\r?\n/);
    const parsed: { label: string; url: string }[] = [];
    let lastStreamInfName: string | null = null;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith("#EXT-X-STREAM-INF")) {
        const m = line.match(/NAME="([^"]+)"/i) || line.match(/NAME=([^\s,]+)/i);
        lastStreamInfName = m ? m[1] : null;
        continue;
      }
      if (line.startsWith("#EXTINF")) {
        const comma = line.lastIndexOf(",");
        parsed.push({ label: comma >= 0 ? line.slice(comma + 1).trim() : "quality", url: "" });
        continue;
      }
      if (line.startsWith("#")) continue;
      // A URL line: attach to the pending EXTINF (plain list) or STREAM-INF (master).
      const pendingExtinf = parsed.findIndex((e) => !e.url);
      if (pendingExtinf >= 0) {
        parsed[pendingExtinf].url = line;
        // Clean up channel-name labels like "DAZN 1 HD VIP PT" → keep as-is (it's the label).
      } else {
        parsed.push({ label: lastStreamInfName ?? "quality", url: line });
        lastStreamInfName = null;
      }
    }
    const valid = parsed.filter((e) => e.url && /^https?:\/\//i.test(e.url));
    if (!valid.length) {
      setPasteMsg("هیچ URL معتبری پیدا نشد — چک کن فرمت m3u8 یا لیست EXTINF باشه.");
      return;
    }
    // Bulk add via addQ logic (queue locally for new matches).
    const newEntries: Q[] = valid.map((e, i) => ({
      id: `pending-${Date.now()}-${i}`,
      label: e.label || "quality",
      url: e.url,
      referer: null,
      user_agent: null,
      sort_order: (qualities?.length ?? 0) + pending.length + i,
    }));
    if (!matchId) {
      setPending((p) => [...p, ...newEntries]);
      setQualities((prev) => [...(prev ?? []), ...newEntries]);
    } else {
      (async () => {
        for (const q of newEntries) {
          await fetch("/api/admin/match-qualities", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ matchId, label: q.label, url: q.url, referer: "", sortOrder: q.sort_order }),
          });
        }
        await loadQ();
      })();
    }
    setQPaste("");
    setPasteMsg(`${newEntries.length} کیفیت اضافه شد ✓`);
  }

  async function loadQ() {
    if (!matchId) { setQualities(pending); return; }
    const res = await fetch(`/api/admin/match-qualities?matchId=${matchId}`);
    if (res.ok) setQualities(((await res.json()) as { qualities: Q[] }).qualities);
  }
  useEffect(() => { loadQ(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [matchId]);
  // When the new match gets its id, flush queued entries.
  useEffect(() => {
    if (!matchId || !pending.length) return;
    (async () => {
      for (const q of pending) {
        await fetch("/api/admin/match-qualities", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matchId, label: q.label, url: q.url, referer: q.referer ?? "", sortOrder: q.sort_order }),
        });
      }
      setPending([]);
      await loadQ();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, pending.length]);

  async function addQ() {
    if (!qLabel.trim() || !qUrl.trim()) return;
    setQSaving(true); setQError(null);
    const entry: Q = {
      id: `pending-${Date.now()}`,
      label: qLabel.trim(),
      url: qUrl.trim(),
      referer: qReferer.trim() || null,
      user_agent: null,
      sort_order: (qualities?.length ?? 0) + pending.length,
    };
    try {
      if (!matchId) {
        // No id yet (new match): queue locally, flushed on first save.
        setPending((p) => [...p, entry]);
        setQLabel(""); setQUrl(""); setQReferer("");
        setQualities((prev) => [...(prev ?? []), entry]);
      } else {
        const res = await fetch("/api/admin/match-qualities", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matchId, label: entry.label, url: entry.url, referer: entry.referer ?? "", sortOrder: entry.sort_order }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not add quality.");
        setQLabel(""); setQUrl(""); setQReferer("");
        await loadQ();
      }
    } catch (err) {
      setQError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setQSaving(false);
    }
  }

  async function delQ(id: string) {
    if (!confirm("Remove this quality variant?")) return;
    if (id.startsWith("pending-")) {
      setPending((p) => p.filter((q) => q.id !== id));
      setQualities((prev) => (prev ?? []).filter((q) => q.id !== id));
      return;
    }
    await fetch(`/api/admin/match-qualities?id=${id}`, { method: "DELETE" });
    await loadQ();
  }

  return (
    <div className="rounded-lg border border-ion-500/30 bg-ion-500/5 p-3 space-y-2">
      <p className="text-xs font-medium text-mist-100">🎬 کیفیت‌ها برای اپ (Master playlist)</p>
      <p className="text-xs text-mist-700" dir="rtl">
        مستر پلی‌لیست (<code className="text-mist-300">.m3u8</code> با EXT-X-STREAM-INF) یا لیست
        #EXTINF رو همین‌جا paste کن و دکمه «Parse» بزن — خودکار پر می‌شه. یا دستی ردیف اضافه کن
        (بهترین اول). آدرس‌های upstream امضا و پروکسی می‌شوند — هرگز لو نمی‌روند.
      </p>

      {/* Bulk paste: master m3u8 or plain #EXTINF list → parsed into entries */}
      <div className="space-y-1.5">
        <textarea
          placeholder={`#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080,NAME="1080p"\nhttps://host/1080.m3u8\n#EXT-X-STREAM-INF:...NAME="720p"\nhttps://host/720.m3u8\n\n— یا لیست ساده:\n#EXTINF:-1,DAZN 1 HD\nhttp://host/u/p/22714`}
          value={qPaste}
          onChange={(e) => setQPaste(e.target.value)}
          rows={6}
          className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-xs text-mist-100 placeholder:text-mist-700 font-mono"
        />
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={parsePaste} disabled={!qPaste.trim()}>
            ⬇ Parse & add
          </Button>
          {pasteMsg && <p className="text-xs text-mist-500">{pasteMsg}</p>}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          placeholder='لیبل — مثلا "1080p" یا "FHD"'
          value={qLabel}
          onChange={(e) => setQLabel(e.target.value)}
          className="w-full sm:w-40 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <input
          placeholder="Stream URL برای این کیفیت (hls / xtream)"
          value={qUrl}
          onChange={(e) => setQUrl(e.target.value)}
          className="w-full flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <input
          placeholder="Referer (اختیاری)"
          value={qReferer}
          onChange={(e) => setQReferer(e.target.value)}
          className="w-full sm:w-48 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <Button onClick={addQ} disabled={qSaving || !qLabel.trim() || !qUrl.trim()}>
          <Plus size={14} /> Add
        </Button>
      </div>
      {qError && <p className="text-xs text-signal-red">{qError}</p>}
      {qualities === null && <Skeleton className="h-10 w-full" />}
      {qualities !== null && qualities.length === 0 && (
        <p className="text-xs text-mist-700">هیچ کیفیتی ثبت نشده — اپ فقط از Main/Persian app URL استفاده می‌کند.</p>
      )}
      {qualities !== null && qualities.length > 0 && (
        <div className="space-y-1.5">
          {qualities.map((q) => (
            <div key={q.id} className="flex items-center gap-2 rounded-md border border-void-700 bg-void-900 px-2.5 py-1.5">
              <span className="shrink-0 rounded bg-ion-500/15 px-2 py-0.5 text-xs font-medium text-ion-300">{q.label}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-mist-500">{q.url}</span>
              <button onClick={() => delQ(q.id)} className="shrink-0 text-mist-500 hover:text-signal-red" title="حذف">
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
