import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:path_provider/path_provider.dart';
import 'package:flutter_cache_manager/flutter_cache_manager.dart';

/// Arena Live app API client (v2).
/// Auth: Bearer token from /api/app/auth (same session system as the website).
class Api {
  static const String base = 'https://arenalive.ir';

  /// App-worker base (second CF account, e.g. https://migoon.ggff.net).
  /// Learned at runtime from /api/app/notifications → update.app_worker_base.
  /// Feed/match/channels come from the worker when set; auth, banners and
  /// notifications stay on the main site. If the worker fails, requests
  /// transparently fall back to the main site.
  /// Built-in default so the app reaches the worker from the very first
  /// launch — notifications can still override this at runtime.
  static const String _defaultWorkerBase = 'https://migoon.ggff.net';
  static String? _workerBase = _defaultWorkerBase;
  static String? get workerBase => _workerBase;
  static bool _workerDown = false;

  static void setWorkerBase(String? url) {
    final u = (url ?? '').trim();
    // null/empty = "no override" — keep the built-in default so a missing
    // env var can never silently disable the worker.
    _workerBase = (u.isEmpty || u == 'null') ? _defaultWorkerBase : u;
    _persistWorkerBase(_workerBase ?? '');
  }

  /// Persist the worker base so the very first feed load of the next launch
  /// already knows it (no race with the notifications fetch).
  static Future<void> _persistWorkerBase(String u) async {
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString('app_worker_base', u);
    } catch (_) {}
  }

  static Future<void> restoreWorkerBase() async {
    try {
      final p = await SharedPreferences.getInstance();
      final u = (p.getString('app_worker_base') ?? '').trim();
      if (u.isNotEmpty && u != 'null') _workerBase = u;
    } catch (_) {}
  }

  /// GET from the worker when available; on any failure fall back to the
  /// main site path (site stays the source of truth).
  static Future<Map<String, dynamic>?> _workerGet(String path) async {
    final wb = _workerBase;
    if (wb == null || _workerDown) return null;
    try {
      final res = await http
          .get(Uri.parse('$wb$path'), headers: {
            'Accept': 'application/json',
            'User-Agent': 'ArenaLiveApp/2.0 (Android)',
            if (isSignedIn) 'Authorization': 'Bearer $token',
          })
          .timeout(const Duration(seconds: 12));
      if (res.statusCode != 200) {
      if (res.statusCode == 404 || res.statusCode == 503) {
        // 404 = worker lacks this item, 503 = not synced yet — both mean
        // "use the site" WITHOUT tripping the circuit-breaker.
        return null;
      }
      _workerFails += 2; // 5xx: stronger signal, still needs repetition
      if (_workerFails >= 3) _workerDown = true;
      return null;
      }
      _workerFails = 0;
      return jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    } catch (_) {
      // Transient network error (timeout, DNS blip): fall back to the site
      // for THIS request but do NOT kill the worker for the whole session —
      // a single blip previously latched _workerDown until app restart.
      _workerFails++;
      if (_workerFails >= 3) _workerDown = true;
      return null;
    }
  }
  static int _workerFails = 0;

  static String? _token;
  static String get token => _token ?? '';
  static bool get isSignedIn => (_token ?? '').isNotEmpty;

  static String? _username;
  static String? get username => _username;

    /// Diagnostics sink. On Android writes to the app's external files dir
  /// (/storage/emulated/0/Android/data/<pkg>/files/) so the user can grab it
  /// with any file manager; elsewhere falls back to the CWD file.
  static File? _diagFile;
  static Future<File> diagFile() async {
    if (_diagFile != null) return _diagFile!;
    try {
      final d = await getApplicationDocumentsDirectory();
      _diagFile = File('${d.path}/arena_diag.txt');
      return _diagFile!;
    } catch (_) {
      _diagFile = File('arena_diag.txt');
      return _diagFile!;
    }
  }

  static Future<void> diag(String line) async {
    try {
      (await diagFile()).writeAsStringSync('$line\n', mode: FileMode.append);
    } catch (_) {}
  }

static Future<void> loadSession() async {
    final p = await SharedPreferences.getInstance();
    _token = p.getString('auth_token');
    _username = p.getString('auth_username');
    // Remote-diagnosis: log whether the stored session survived a restart
    // (never the token itself — only its length).
    diag('loadSession: token=${(_token ?? "").length}ch user=$_username');
  }

  static Future<void> saveSession(String token, String username) async {
    _token = token;
    _username = username;
    final p = await SharedPreferences.getInstance();
    await p.setString('auth_token', token);
    await p.setString('auth_username', username);
  }

  static Future<void> signOut() async {
    // Remote-diagnosis: capture who requested the sign-out.
    diag('signOut CALLED: ${StackTrace.current.toString().split('\n').take(6).join(' | ')}');
    _token = null;
    _username = null;
    final p = await SharedPreferences.getInstance();
    await p.remove('auth_token');
    await p.remove('auth_username');
  }

  /// Pre-warm the on-device image cache: logos + banners get downloaded once
  /// and served from disk afterwards (faster UI, less data on reopen).
  static Future<void> warmImages(Feed? feed) async {
    if (feed == null) return;
    final urls = <String>{
      for (final m in feed.matches)
        if (m.thumbnail != null && m.thumbnail!.isNotEmpty) imageUrl(m.thumbnail),
      for (final c in feed.channels)
        if (c.logo != null && c.logo!.isNotEmpty) imageUrl(c.logo),
      for (final b in feed.banners) if (b.image.isNotEmpty) imageUrl(b.image),
    };
    final cm = DefaultCacheManager();
    for (final u in urls) {
      try {
        await cm.downloadFile(u).timeout(const Duration(seconds: 20));
      } catch (_) {/* best-effort */}
    }
  }

  static Map<String, String> _headers() => {
        'Accept': 'application/json',
        'User-Agent': 'ArenaLiveApp/2.0 (Android)',
        if (isSignedIn) 'Authorization': 'Bearer $token',
      };

  /// Absolutize an image URL from the API against the site base, so relative
  /// paths like /api/image/<id> or /api/app/img?... load in Image.network.
  static String imageUrl(String? path) {
    if (path == null || path.isEmpty) return '';
    if (path.startsWith('http')) return path;
    return '$base$path';
  }

  static Future<Map<String, dynamic>> _get(String path) async {
    final res = await http
        .get(Uri.parse('$base$path'), headers: _headers())
        .timeout(const Duration(seconds: 20));
    if (res.statusCode == 401) throw AuthRequiredException();
    if (res.statusCode != 200) throw Exception('HTTP ${res.statusCode} for $path');
    return jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
  }

  /// Requires sign-in: app-specific direct m3u8 streams + headers.
  ///
  /// ALL-FROM-WORKER with a freshness guard (user goal: everything passes
  /// through the worker, BUT the app must never look stale). The worker
  /// snapshot is only as fresh as the last manual panel sync, so:
  ///   • /feed  — if the worker's synced_at is older than 10 minutes, use
  ///              the live site list for matches (worker still serves
  ///              channels — that part never goes stale in a harmful way).
  ///   • /match — worker first; if the worker's synced_at is older than
  ///              10 minutes OR the item is missing, use the live site.
  /// The site is always fetched in parallel as the base, so worst case the
  /// app behaves exactly like 3.1.10 (nothing ever breaks).
  // ---- Cache-first (stale-while-revalidate) -------------------------------
  // Last successful feed/channels snapshot lives on the device so the home
  // screen paints instantly on next launch (even offline); network refresh
  // then silently updates. Tokens are NEVER cached (60min TTL).
  static const _cacheKeyFeed = 'cache_feed_v1';
  static const _cacheKeyChannels = 'cache_channels_v1';

  static Future<void> _cachePut(String key, String payload) async {
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(key, payload);
    } catch (_) {/* cache is best-effort */}
  }

  static Future<Map<String, dynamic>?> _cacheGet(String key) async {
    try {
      final p = await SharedPreferences.getInstance();
      final raw = p.getString(key);
      if (raw == null || raw.isEmpty) return null;
      return jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return null;
    }
  }

  /// Instantly-available last snapshot (null on first launch).
  static Future<Feed?> cachedFeed() async {
    final j = await _cacheGet(_cacheKeyFeed);
    if (j == null) return null;
    try {
      var f = Feed.fromJson(j);
      final wc = await _cacheGet(_cacheKeyChannels);
      if (wc != null) {
        final channels = ((wc['channels'] as List?) ?? [])
            .map((c) => AppChannel.fromJson(c as Map<String, dynamic>))
            .toList();
        f = f.copyWith(channels: channels);
      }
      return f;
    } catch (_) {
      return null;
    }
  }

  static Future<Feed> feed() async {
    final wc = await _workerGet('/channels');
    // Worker /feed fetched for link-delivery visibility in logs; match
    // list/status itself always comes live from the site.
    await _workerGet('/feed');
    final j = await _get('/api/app/feed');
    var channels = ((j['channels'] as List?) ?? [])
        .map((c) => AppChannel.fromJson(c as Map<String, dynamic>))
        .toList();
    if (wc != null) {
      channels = (wc['channels'] as List? ?? [])
          .map((c) => AppChannel.fromJson(c as Map<String, dynamic>))
          .toList();
    }
    // Match list/status ALWAYS comes live from the site (worker never owns
    // state — a stale snapshot showed live→soon mixups). Worker's role is
    // link delivery only (its /feed fetch stays for log visibility).
    final matches = ((j['matches'] as List?) ?? [])
        .map((m) => AppMatch.fromJson(_normalizeMatch(m as Map<String, dynamic>)))
        .toList();
    final f = Feed.fromJson(j).copyWith(matches: matches, channels: channels);
    // Persist for next-launch instant paint (matches + channels separately so
    // one of them failing doesn't kill the other's cache).
    try {
      await _cachePut(_cacheKeyFeed, jsonEncode({
        'matches': j['matches'],
        'banners': j['banners'],
      }));
      if (wc != null) await _cachePut(_cacheKeyChannels, jsonEncode(wc));
    } catch (_) {}
    return f;
  }

  /// The worker snapshot is trustworthy only if it was synced recently.
  /// 10 minutes: loose enough that a pre-match "Sync all" covers the whole
  /// match window, tight enough that a forgotten sync falls back to the
  /// live site instead of showing stale live→soon statuses.
  static bool _freshEnough(String? syncedAt) {
    if (syncedAt == null || syncedAt.isEmpty) return false;
    final t = DateTime.tryParse(syncedAt)?.toUtc();
    if (t == null) return false;
    // 65 min: worker tokens are signed at sync time with a 60-minute TTL —
    // a snapshot older than that hands the player dead links, so anything
    // beyond this window must use the site's own (always-fresh) links.
    return DateTime.now().toUtc().difference(t).inMinutes <= 65;
  }

  /// Worker feed rows lack slug/description/recap — normalize keys so the
  /// main parsers work unchanged. Images still resolve against site base.
  static Map<String, dynamic> _normalizeMatch(Map<String, dynamic> m) {
    return {
      ...m,
      'slug': m['slug'] ?? '',
      'thumbnail': m['thumbnail'] ?? m['thumbnail_url'],
    };
  }

  /// Public: ended matches from the last 7 days (recap + recap video).
  static Future<Feed> archive() async {
    final j = await _get('/api/app/feed?archive=1');
    return Feed.fromJson(j);
  }

  /// Requires sign-in: app-specific direct m3u8 streams + headers.
  /// Worker first (signed /s/ tokens hide panel URLs); falls back to the
  /// live site when the worker is missing the item or its sync is stale —
  /// goal: everything through the worker, without ever showing stale data.
  static Future<MatchDetail> match(String id) async {
    // Worker first = link delivery always attempted and logged (fresh
    // signed /s/ tokens, 60min TTL). Detail fields come from the site.
    final w = await _workerGet('/match/$id');
    final j = await _get('/api/app/match/$id');
    if (w != null && _freshEnough(w['synced_at'] as String?)) {
      try {
        return MatchDetail.fromJson(
            _mergeWorkerStreams(j, _normalizeMatchDetail(w)));
      } catch (_) {/* fall through to site links */}
    }
    return MatchDetail.fromJson(j);
  }

  /// Keep the site's detail fields but swap in the worker's fresh tokenized
  /// streams (with per-stream referer/origin/UA) so playback passes through
  /// the worker like channels do.
  static Map<String, dynamic> _mergeWorkerStreams(
      Map<String, dynamic> site, Map<String, dynamic> worker) {
    final ws = (worker['streams'] as List? ?? []);
    if (ws.isEmpty) return site;
    return {
      ...site,
      'app_streams': ws
          .map((s) => {
                'label': s['label'],
                'url': s['url'],
                'headers': s['headers'],
                if (s['token_source'] != null) 'token_source': s['token_source'],
              })
          .toList(),
    };
  }

  /// Worker match detail uses 'streams' (label/url) instead of the site's
  /// 'app_streams'; each stream can carry its own referer/origin/UA headers.
  static Map<String, dynamic> _normalizeMatchDetail(Map<String, dynamic> j) {
    final streams = (j['streams'] as List? ?? [])
        .map((s) => {
              'label': s['label'],
              'url': s['url'],
              'headers': s['headers'],
              if (s['token_source'] != null) 'token_source': s['token_source'],
            })
        .toList();
    return {
      ...j,
      'slug': j['slug'] ?? '',
      'thumbnail': j['thumbnail'] ?? j['thumbnail_url'],
      'viewer_count': j['viewer_count'] ?? 0,
      'app_streams': streams,
    };
  }

  /// Aparatchii-hosted HLS (gg.hls2.xyz) needs a fresh wmsAuthSign token
  /// (30-minute Wowza signature, IP-bound to the viewer). Fetch it from the
  /// public token endpoint right before playback; the player then streams
  /// directly from the origin — no relay through our servers.
  static bool needsAparatchiToken(String url) =>
      url.contains('hls2.xyz') || url.contains('aparatchii.com');

  static Future<String> resolveAparatchi(String url) async {
    if (!needsAparatchiToken(url)) return url;
    // The wmsAuthSign hash is IP-bound: the token must be signed from the
    // DEVICE's own IP, so hit token.php directly first (Dart has no CORS).
    // The site proxy signs from the server's IP — that token always 403s
    // for the viewer, so only use it as a last resort.
    try {
      final res = await http
          .post(Uri.parse('https://www.aparatchii.com/token.php'),
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'ArenaLiveApp/3.1',
              },
              body: 'video_url=${Uri.encodeComponent(url)}')
          .timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        final j = jsonDecode(res.body) as Map<String, dynamic>;
        final signed = (j['url'] ?? '') as String;
        if (signed.isNotEmpty) return signed.replaceFirst(' ', '%20');
      }
    } catch (_) {}
    try {
      final res = await http
          .post(Uri.parse('$base/api/aparatchi-token'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({'url': url}))
          .timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        final j = jsonDecode(res.body) as Map<String, dynamic>;
        final signed = (j['url'] ?? '') as String;
        if (signed.isNotEmpty) return signed.replaceFirst(' ', '%20');
      }
    } catch (_) {}
    try {
      final res = await http
          .post(Uri.parse('https://www.aparatchii.com/token.php'),
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'ArenaLiveApp/3.1',
              },
              body: 'video_url=${Uri.encodeComponent(url)}')
          .timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        final j = jsonDecode(res.body) as Map<String, dynamic>;
        final signed = (j['url'] ?? '') as String;
        if (signed.isNotEmpty) return signed.replaceFirst(' ', '%20');
      }
    } catch (_) {}
    return url; // fall back to raw — may 403; caller refreshes on error
  }

  /// Resolve a signed worker /s/ token into the player's real URL. Dart's
  /// HttpClient demonstrably reaches the worker, so we take the 302 Location
  /// here and hand the native player a direct link (no redirect handling).
  static Future<String> resolveStream(String url) async {
    // Aparatchii (hls2.xyz): fresh 30-min wmsAuthSign token per play.
    if (needsAparatchiToken(url)) return resolveAparatchi(url);
    if (!url.contains('/s/')) return url;
    try {
      final client = HttpClient();
      client.autoUncompress = true;
      final req = await client.getUrl(Uri.parse(url))
          .timeout(const Duration(seconds: 10));
      req.followRedirects = false;
      final res = await req.close();
      final loc = res.headers.value(HttpHeaders.locationHeader);
      client.close();
      if (res.statusCode >= 300 && res.statusCode < 400 &&
          loc != null && loc.isNotEmpty) {
        return loc;
      }
      return url;
    } catch (_) {
      return url;
    }
  }

  /// Signed-in user profile: invite code, premium status, active referrals.
  static Future<Map<String, dynamic>> me() async => _get('/api/app/me');

  /// Crypto payment info: wallets, price, user's own payment requests.
  static Future<Map<String, dynamic>> premiumInfo() async => _get('/api/app/premium/pay');

  /// Poll notifications + update config (signed-in users).
  static Future<Map<String, dynamic>> notifications() async => _get('/api/app/notifications');

  /// Mark notification ids as seen so they aren't shown again.
  static Future<void> markNotificationsSeen(List<String> ids) async {
    try {
      await http.post(
        Uri.parse('$base/api/app/notifications'),
        headers: {'Content-Type': 'application/json', ..._headers()},
        body: jsonEncode({'ids': ids}),
      ).timeout(const Duration(seconds: 15));
    } catch (_) {}
  }

  /// Submit a crypto payment (txid) for admin review.
  static Future<void> submitPayment({required String txRef, String? wallet}) async {
    final res = await http.post(
      Uri.parse('$base/api/app/premium/pay'),
      headers: {'Content-Type': 'application/json', ..._headers()},
      body: jsonEncode({'txRef': txRef, if (wallet != null) 'wallet': wallet}),
    ).timeout(const Duration(seconds: 20));
    if (res.statusCode != 200) {
      final j = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
      throw Exception(j['error'] ?? 'Could not submit payment');
    }
  }

  static Future<void> login(String username, String password) async {
    final res = await http.post(
      Uri.parse('$base/api/app/auth'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'username': username, 'password': password}),
    ).timeout(const Duration(seconds: 20));
    final j = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    if (res.statusCode != 200) throw Exception(j['error'] ?? 'Login failed');
    await saveSession(j['token'] as String, (j['user']['username'] ?? username) as String);
  }

  static Future<void> register(String username, String password, String inviteCode) async {
    final res = await http.post(
      Uri.parse('$base/api/app/auth/register'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'username': username, 'password': password, 'inviteCode': inviteCode}),
    ).timeout(const Duration(seconds: 20));
    final j = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    if (res.statusCode != 200) throw Exception(j['error'] ?? 'Sign-up failed');
    await saveSession(j['token'] as String, (j['user']['username'] ?? username) as String);
  }
}

class AuthRequiredException implements Exception {
  @override
  String toString() => 'signin_required';
}

class Feed {
  final List<AppMatch> matches;
  final List<AppChannel> channels;
  final List<AppBanner> banners;
  Feed({required this.matches, required this.channels, this.banners = const []});

  Feed copyWith({List<AppMatch>? matches, List<AppChannel>? channels}) =>
      Feed(matches: matches ?? this.matches, channels: channels ?? this.channels, banners: banners);

  factory Feed.fromJson(Map<String, dynamic> j) => Feed(
        matches: ((j['matches'] as List?) ?? [])
            .map((m) => AppMatch.fromJson(m as Map<String, dynamic>))
            .toList(),
        channels: ((j['channels'] as List?) ?? [])
            .map((c) => AppChannel.fromJson(c as Map<String, dynamic>))
            .toList(),
        banners: ((j['banners'] as List?) ?? [])
            .map((b) => AppBanner.fromJson(b as Map<String, dynamic>))
            .toList(),
      );
}

class AppBanner {
  final String id, title, image;
  final String? subtitle, link;
  AppBanner({required this.id, required this.title, required this.image, this.subtitle, this.link});

  factory AppBanner.fromJson(Map<String, dynamic> j) => AppBanner(
        id: j['id'] as String,
        title: (j['title'] ?? '') as String,
        image: (j['image'] ?? '') as String,
        subtitle: j['subtitle'] as String?,
        link: j['link'] as String?,
      );
}

class AppMatch {
  final String id, slug, title, status, kickoffAt;
  final String? competition, thumbnail, webUrl, description, recap, recapVideoUrl;

  AppMatch({
    required this.id,
    required this.slug,
    required this.title,
    required this.status,
    required this.kickoffAt,
    this.competition,
    this.thumbnail,
    this.webUrl,
    this.description,
    this.recap,
    this.recapVideoUrl,
  });

  factory AppMatch.fromJson(Map<String, dynamic> j) => AppMatch(
        id: j['id'] as String,
        slug: (j['slug'] ?? '') as String,
        title: (j['title'] ?? '') as String,
        status: (j['status'] ?? 'upcoming') as String,
        kickoffAt: (j['kickoff_at'] ?? '') as String,
        competition: j['competition'] as String?,
        thumbnail: j['thumbnail'] as String?,
        webUrl: j['web_url'] as String?,
        description: j['description'] as String?,
        recap: j['recap'] as String?,
        recapVideoUrl: j['recap_video_url'] as String?,
      );

  bool get isLive => status == 'live';
}

class AppChannel {
  final String id, name, category;
  final String? logo, hls, description;
  final String? referer, origin, userAgent;
  AppChannel({required this.id, required this.name, required this.category, this.logo, this.hls, this.description, this.referer, this.origin, this.userAgent});

  /// Playable = direct m3u8/ts OR a signed worker redirect (/s/<token>).
  bool get isPlayable =>
      hls != null &&
      (hls!.toLowerCase().contains('.m3u8') ||
          hls!.toLowerCase().contains('.ts') ||
          hls!.contains('/s/'));

  factory AppChannel.fromJson(Map<String, dynamic> j) => AppChannel(
        id: j['id'] as String,
        name: (j['name'] ?? '') as String,
        category: (j['category'] ?? 'other') as String,
        logo: j['logo'] as String?,
        hls: j['hls'] as String?,
        referer: (j['headers']?['referer']) as String?,
        origin: (j['headers']?['origin']) as String?,
        userAgent: (j['headers']?['user_agent']) as String?,
        description: j['description'] as String?,
      );
}

class MatchDetail {
  final String id, title, status, kickoffAt;
  final String? competition, thumbnail, description, recap, recapVideoUrl;
  final int viewerCount;
  final String? referer, userAgent, origin;
  final List<AppStream> streams;

  MatchDetail({
    required this.id,
    required this.title,
    required this.status,
    required this.kickoffAt,
    required this.viewerCount,
    required this.streams,
    this.competition,
    this.thumbnail,
    this.description,
    this.recap,
    this.recapVideoUrl,
    this.referer,
    this.userAgent,
    this.origin,
  });

  factory MatchDetail.fromJson(Map<String, dynamic> j) => MatchDetail(
        id: j['id'] as String,
        title: (j['title'] ?? '') as String,
        status: (j['status'] ?? '') as String,
        kickoffAt: (j['kickoff_at'] ?? '') as String,
        competition: j['competition'] as String?,
        thumbnail: j['thumbnail'] as String?,
        description: j['description'] as String?,
        recap: j['recap'] as String?,
        recapVideoUrl: j['recap_video_url'] as String?,
        viewerCount: (j['viewer_count'] ?? 0) as int,
        referer: (j['headers']?['referer']) as String?,
        origin: (j['headers']?['origin']) as String?,
        userAgent: (j['headers']?['user_agent']) as String?,
        streams: ((j['app_streams'] as List?) ?? [])
            .map((s) => AppStream.fromJson(s as Map<String, dynamic>))
            .toList(),
      );
}

class AppStream {
  final String kind, label, url;
  final String? referer, origin, userAgent;
  AppStream({required this.kind, required this.label, required this.url, this.referer, this.origin, this.userAgent});

  factory AppStream.fromJson(Map<String, dynamic> j) => AppStream(
        kind: (j['kind'] ?? 'hls') as String,
        label: (j['label'] ?? 'Stream') as String,
        url: (j['url'] ?? '') as String,
        referer: (j['headers']?['referer']) as String?,
        origin: (j['headers']?['origin']) as String?,
        userAgent: (j['headers']?['user_agent']) as String?,
      );
}
