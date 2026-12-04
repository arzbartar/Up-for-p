import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

/// VOD (Movies & Series) — device-side scraping of Film2Media (myf2m.org).
/// WHY device-side: the site's WAF (openresty) blocks Cloudflare/datacenter
/// IPs (400 to workers) but normal ISP IPs pass — the same architecture the
/// FilmTime app uses. Bonus: zero dependency on Cloudflare, which matters
/// when CF itself is under censorship pressure.
import 'package:shared_preferences/shared_preferences.dart';

/// VOD (Movies & Series) — device-side scraping of Film2Media (myf2m.org).
/// Domain failover: if the source site stops answering, the app asks the
/// Arena Live site (`/api/app/vodconfig`) for the new domain, caches it
/// locally, and retries — so a myf2m domain move needs no app update.
class VodApi {
  static const String defaultDomain = 'https://www.myf2m.org';
  static String? _domain;
  static bool _loaded = false;
  static bool _askingSite = false;

  static Future<void> loadCached() async {
    if (_loaded) return;
    _loaded = true;
    try {
      final p = await SharedPreferences.getInstance();
      final v = p.getString('vod_base');
      if (v != null && v.isNotEmpty) _domain = v;
    } catch (_) {}
  }

  static String get domain => _domain ?? defaultDomain;
  static set domain(String? v) {
    final u = (v ?? '').trim();
    if (u.isEmpty) return;
    _domain = u;
    SharedPreferences.getInstance().then((p) => p.setString('vod_base', u)).catchError((_) => false);
  }

  /// Ask the Arena Live site for the current VOD domain and cache it.
  static Future<bool> askSiteForDomain() async {
    if (_askingSite) return false;
    _askingSite = true;
    try {
      final r = await http
          .get(Uri.parse('https://arenalive.ir/api/app/vodconfig'))
          .timeout(const Duration(seconds: 8));
      if (r.statusCode != 200) return false;
      final j = jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
      final d = '${j['vod_base'] ?? ''}'.trim();
      if (d.isEmpty || !d.startsWith('http')) return false;
      domain = d;
      return true;
    } catch (_) {
      return false;
    } finally {
      _askingSite = false;
    }
  }

  static const Map<String, String> _hdr = {
    'User-Agent':
        'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'fa,en;q=0.8',
  };

  static Future<String> _fetch(String url,
      [Duration timeout = const Duration(seconds: 15)]) async {
    await loadCached();
    try {
      final r = await http.get(Uri.parse(url), headers: _hdr).timeout(timeout);
      if (r.statusCode != 200) throw 'HTTP ${r.statusCode}';
      return utf8.decode(r.bodyBytes);
    } catch (e) {
      // Failover: source domain may have moved — ask the site, then retry once.
      final current = domain;
      if (await askSiteForDomain() && domain != current) {
        final r = await http
            .get(Uri.parse(url.replaceFirst(current, domain)), headers: _hdr)
            .timeout(timeout);
        if (r.statusCode != 200) throw 'HTTP ${r.statusCode}';
        return utf8.decode(r.bodyBytes);
      }
      rethrow;
    }
  }

  // ---- category slugs (verified against site taxonomy) ----
  static const Map<String, String> catSlug = {
    'movie': 'film',
    'series': 'دانلود-سریال',
    'anime': 'anime-series',
    'animation': 'دانلود-انیمیشن',
    'turkish': 'turkish-tv-series',
    'korean': 'korean-tv-series',
    'dubbed': 'دانلود-فیلم-دوبله-فارسی',
    'indian': 'دانلود-فیلم-هندی',
    'documentary': 'دانلود-مستند-سریالی',
    'top': 'top-movies',
  };

  static Uri _u(String path, [Map<String, String>? q]) {
    final m = q == null ? null : Uri(queryParameters: q).query;
    return Uri.parse('$domain$path${m != null ? '?$m' : ''}');
  }

  static Future<List<VodItem>> list({String cat = 'top', int page = 1}) async {
    if (page <= 1 && cat == 'top') {
      return parseCards(await _fetch('$domain/', const Duration(seconds: 18)));
    }
    final slug = catSlug[cat];
    if (slug == null || cat == 'top') {
      // fallback: page param on home
      return parseCards(
          await _fetch('$domain/page/$page/', const Duration(seconds: 18)));
    }
    final suffix = page > 1 ? '/page/$page' : '';
    final url =
        '$domain/category/${Uri.encodeComponent(slug)}/$suffix';
    return parseCards(await _fetch(url, const Duration(seconds: 18)));
  }

  static Future<List<VodItem>> search(String query) async {
    if (query.trim().isEmpty) return [];
    // Site's instant-search endpoint (their own header search uses it):
    // POST /quick-search q=... -> JSON hits across movies/series/anime/actors.
    try {
      final r = await http
          .post(Uri.parse('$domain/quick-search'),
              headers: {
                ..._hdr,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body:
                  'q=${Uri.encodeQueryComponent(query.trim())}&sort=modified_at:desc')
          .timeout(const Duration(seconds: 12));
      if (r.statusCode == 200) {
        final hits = jsonDecode(utf8.decode(r.bodyBytes)) as List;
        return hits
            .where((h) => h is Map && h['_kind'] != 'term')
            .map((h) {
          final m = h as Map;
          final urlRaw = (m['url'] ?? '') as String;
          final link = urlRaw.startsWith('http') ? urlRaw : '$domain$urlRaw';
          String title = (m['title'] ?? '') as String;
          title = decodeEntities(title.replaceAll(RegExp(r'</?em>'), ''));
          final tfa = (m['title_fa'] ?? '') as String;
          if (tfa.trim().isNotEmpty && !title.contains(tfa)) {
            title = '$title $tfa';
          }
          return VodItem(
            id: link,
            title: title,
            poster: decodeEntities((m['image'] ?? '') as String)
                .replaceFirst(RegExp(r'^/'), '$domain/'),
            type: (m['type'] ?? 'movie') as String,
            imdb: double.tryParse('${m['rating'] ?? ''}'),
            link: link,
          );
        }).toList();
      }
    } catch (_) {
      // fall through to HTML search
    }
    // Fallback: HTML search page
    return parseCards(await _fetch(
        '$domain/?s=${Uri.encodeQueryComponent(query.trim())}',
        const Duration(seconds: 18)));
  }

  static Future<VodDetail> detail(String linkOrId) async {
    final String link;
    if (int.tryParse(linkOrId) != null) {
      // resolve wp post id → permalink via API (device IP passes)
      final j = await _fetch(
          '$domain/wp-json/wp/v2/posts/$linkOrId?_fields=link,title');
      final p = jsonDecode(j) as Map;
      link = p['link'] as String;
    } else {
      link = linkOrId;
    }
    final html = await _fetch(link, const Duration(seconds: 20));
    return parseDetail(html, link);
  }

  // ================= parsers (validated against real markup) =================

  static final _reLink = RegExp(
      r'<a[^>]+href="(https://www\.myf2m\.org/[^"]+?)"[^>]*class="stretched-link"');
  static final _reLink2 =
      RegExp(r'href="(https://[^"\x27]*myf2m[^"\x27]*/\d{4,}[^"]*)"');
  static final _reImgLazy = RegExp(r'data-(?:splide-lazy|lazy|src)="(https://[^"]+?\.(?:jpg|webp|png))"');
  static final _reImg = RegExp(r'<img[^>]+src="(https://[^"]+?\.(?:jpg|webp|png))"');
  static final _reImdb = RegExp(r'#icon-imdb[\s\S]{0,400}?<strong[^>]*>([\d.]+)</strong>\s*/\s*10');
  static final _reTitle = RegExp(r'alt="([^"]{5,150})"');
  static final _reTitle2 = RegExp(r'entry-title[^>]*>\s*([^<]{5,150})');

  static List<VodItem> parseCards(String html) {
    final out = <VodItem>[];
    final arts = html.split(RegExp(r'<article[\s>]')).skip(1);
    for (final a in arts) {
      RegExpMatch? link = _reLink.firstMatch(a) ?? _reLink2.firstMatch(a);
      if (link == null) continue;
      final img =
          _reImgLazy.firstMatch(a) ?? _reImg.firstMatch(a);
      final im = _reImdb.firstMatch(a);
      final titleA = _reTitle.firstMatch(a) ?? _reTitle2.firstMatch(a);
      String rawTitle = titleA?.group(1) ?? '';
      if (rawTitle.trim().length < 5) {
        // No alt/entry-title (rare cards) → prettify the URL slug instead of
        // showing the raw link.
        final slug = link.group(1)!.split('/').where((x) => x.isNotEmpty).last;
        rawTitle = slug
            .replaceAll(RegExp(r'[-_]+'), ' ')
            .split(' ')
            .map((w) => w.isEmpty ? w : w[0].toUpperCase() + w.substring(1))
            .join(' ');
      }
      final l = link.group(1)!;
      String type = 'movie';
      if (l.contains('/series/')) {
        type = 'series';
      } else if (l.contains('/anime/')) {
        type = 'anime';
      } else if (rawTitle.contains('سریال')) {
        type = 'series';
      } else if (rawTitle.contains('انیمه')) {
        type = 'anime';
      } else if (rawTitle.contains('انیمیشن')) {
        type = 'animation';
      }
      String title = decodeEntities(rawTitle)
          .replaceFirst(RegExp(r'^(دانلود|زیرنویس)\s*'), '')
          .replaceAll(RegExp('بدون سانسور با زیرنویس فارسی چسبیده|با زیرنویس فارسی چسبیده'), '')
          .replaceFirst(RegExp(r'^(فیلم|سریال|انیمیشن|انیمه)\s+'), '')
          .trim();
      String poster = img?.group(1) ?? '';
      poster = decodeEntities(poster).replaceFirst(RegExp(r'-\d+x\d+(?=\.\w+$)'), '');
      out.add(VodItem(
        id: l,
        title: title.length > 90 ? title.substring(0, 90) : title,
        poster: poster,
        type: type,
        imdb: im != null ? double.tryParse(im.group(1)!) : null,
        link: l,
      ));
      if (out.length >= 60) break;
    }
    return out;
  }

  static VodDetail parseDetail(String html, String link) {
    final og = RegExp(r'property=["\x27]og:image["\x27] content=["\x27]([^"\x27]+)')
            .firstMatch(html)
            ?.group(1) ??
        '';
    final im = _reImdb.firstMatch(html)?.group(1);
    final yr = RegExp(r'#icon-calendar[\s\S]{0,120}?(\d{4})\s*<')
            .firstMatch(html)
            ?.group(1);
    final storyM = RegExp(
            r'class="entry-excerpt[^"]*"[^>]*>\s*<p>([\s\S]{100,1500}?)</p>')
        .firstMatch(html);
    final genres = RegExp(r'rel="category tag"[^>]*>([^<]{2,30})</a>')
        .allMatches(html)
        .map((x) => x.group(1)!.trim())
        .toSet()
        .take(8)
        .toList();
    // seasons: download-season blocks (series) — each has header line and links
    final seasons = <VodSeason>[];
    final blocks = html.split('download-season bg-card');
    for (final b in blocks.skip(1)) {
      final headerTxt = b.length > 500 ? b.substring(0, 500) : b;
      // Site header e.g. "فصل اول زیرنویس و دوبله به اتمام رسیده" —
      // normalize to "فصل اول" and map ordinal words (some posts use digits).
      final rawSeason = RegExp(r'فصل\s+([^<:,،]{1,40})').firstMatch(headerTxt)?.group(1) ?? '';
      final rt = rawSeason.trim();
      final ordWord = RegExp(r'^(اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم)').firstMatch(rt);
      String base = ordWord != null
          ? 'فصل ${ordWord.group(1)!}'
          : (RegExp(r'^(فصل\s*\d+)').firstMatch(rt)?.group(0) ?? rt.split(' ').take(1).join());
      // Variant tag after the season: زیرنویس / دوبله فارسی / زیرنویس و دوبله
      final rest = rt.replaceFirst(ordWord?.group(1) ?? base.replaceFirst('فصل ', ''), '').trim();
      String variant = '';
      if (rest.contains('دوبله') && rest.contains('زیرنویس')) variant = ' — زیرنویس و دوبله';
      else if (rest.contains('دوبله')) variant = ' — دوبله فارسی';
      else if (rest.contains('زیرنویس')) variant = ' — زیرنویس';
      final snText = '$base$variant';
      final urls = RegExp(
              r'href=["\x27]?(https://[^"\x27]+?\.(?:mkv|mp4))(?:\?[^"\x27\s]*)?["\x27]?')
          .allMatches(b)
          .map((x) => x.group(1)!)
          .toSet();
      if (urls.isEmpty) continue;
      final eps = <VodEpisode>[];
      final byEp = <String, List<VodQuality>>{};
      for (final u in urls) {
        final epM = RegExp(r'\.S(\d{1,2})E(\d{1,3})\.').firstMatch(u);
        final ep = epM != null ? int.parse(epM.group(2)!) : 0;
        final q = RegExp(r'\.(\d{3,4})p\.').firstMatch(u)?.group(1) ?? '0';
        final dubbed = u.toLowerCase().contains('dubbed');
        // Source (WEB-DL / WEBRip / BluRay / HDTV) and codec (x265/HEVC/x264) from filename tokens.
        final srcM = RegExp(r'\.(WEB-?DL|WEBRip|BluRay|BDRip|HDTV|HDRip)\.', caseSensitive: false).firstMatch(u);
        final src = srcM?.group(1)?.replaceAll('.', '-') ?? '';
        final isH265 = RegExp(r'\.(x265|h265|HEVC|10bit)\.', caseSensitive: false).hasMatch(u);
        final isH264 = RegExp(r'\.(x264|h264|AVC)\.', caseSensitive: false).hasMatch(u);
        final codecTag = isH265 ? 'x265' : (isH264 ? 'x264' : '');
        final parts = <String>['${q}p'];
        if (src.isNotEmpty) parts.add(src);
        parts.add(dubbed ? "دوبله فارسی" : "زیرنویس");
        if (codecTag.isNotEmpty) parts.add('[$codecTag]');
        final label = parts.join(' ');
        byEp.putIfAbsent('$ep', () => []).add(VodQuality(url: u, quality: label, codec: codecTag.isNotEmpty ? codecTag : (dubbed ? 'dub' : 'sub')));
      }
      final keys = byEp.keys.toList()..sort((a, b) => int.parse(a).compareTo(int.parse(b)));
      for (final k in keys) {
        final qs = byEp[k]!;
        qs.sort((a, b) {
          final ai = int.tryParse(a.quality.split(' ').first.replaceAll(RegExp(r'\D'), '')) ?? 0;
          final bi = int.tryParse(b.quality.split(' ').first.replaceAll(RegExp(r'\D'), '')) ?? 0;
          return ai.compareTo(bi);
        });
        eps.add(VodEpisode(episode: int.parse(k), qualities: qs));
      }
      seasons.add(VodSeason(
        label: snText.isNotEmpty ? snText : 'همه قسمت‌ها',
        episodes: eps,
      ));
    }
    // movie fallback links (no seasons)
    if (seasons.isEmpty) {
      final urls = RegExp(
              r'href=["\x27](https://[^"\x27]+?\.(?:mkv|mp4))(?:\?[^"\x27]*)?["\x27]')
          .allMatches(html)
          .map((x) => x.group(1)!)
          .toSet();
      final links = <VodQuality>[];
      for (final u in urls) {
        if (u.endsWith('.mka')) continue;
        final q = RegExp(r'\.(\d{3,4})p\.').firstMatch(u)?.group(1) ?? '0';
        final dubbed = u.toLowerCase().contains('dubbed');
        final srcM = RegExp(r'\.(WEB-?DL|WEBRip|BluRay|BDRip|HDTV|HDRip)\.', caseSensitive: false).firstMatch(u);
        final src = srcM?.group(1)?.replaceAll('.', '-') ?? '';
        final isH265 = RegExp(r'\.(x265|h265|HEVC|10bit)\.', caseSensitive: false).hasMatch(u);
        final isH264 = RegExp(r'\.(x264|h264|AVC)\.', caseSensitive: false).hasMatch(u);
        final codecTag = isH265 ? 'x265' : (isH264 ? 'x264' : '');
        final parts = <String>['${q}p'];
        if (src.isNotEmpty) parts.add(src);
        parts.add(dubbed ? "دوبله فارسی" : "زیرنویس");
        if (codecTag.isNotEmpty) parts.add('[$codecTag]');
        links.add(VodQuality(url: u, quality: parts.join(' '), codec: codecTag.isNotEmpty ? codecTag : (dubbed ? 'dub' : 'sub')));
      }
      links.sort((a, b) {
        final ai = int.tryParse(a.quality.split(' ').first.replaceAll(RegExp(r'\D'), '')) ?? 0;
        final bi = int.tryParse(b.quality.split(' ').first.replaceAll(RegExp(r'\D'), '')) ?? 0;
        return bi.compareTo(ai);
      });
      if (links.isNotEmpty) seasons.add(VodSeason(label: '', episodes: [VodEpisode(episode: 0, qualities: links)]));
    }
    String type = 'movie';
    if (link.contains('/series/') || link.contains('/anime/')) type = 'series';
    return VodDetail(
      id: link,
      title: decodeEntities(widgetTitle(html)),
      poster: og,
      type: type,
      imdb: im != null ? double.tryParse(im) : null,
      year: yr,
      story: storyM != null
          ? storyM.group(1)!.replaceAll(RegExp(r'<[^>]+>'), '').trim()
          : '',
      genres: genres,
      seasons: seasons,
    );
  }

  static String decodeEntities(String t) {
    t = t.replaceAllMapped(RegExp(r'&#(\d+);'), (m) {
      final c = int.tryParse(m.group(1)!);
      return c != null && c > 0 && c < 0x10000 ? String.fromCharCode(c) : m.group(1)!;
    });
    return t
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
        .replaceAll('&#39;', "'")
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>');
  }

  static String widgetTitle(String html) {
    final og = RegExp(r'property=["\x27]og:title["\x27] content=["\x27]([^"\x27]+)')
            .firstMatch(html)
            ?.group(1);
    return (og ?? '').trim();
  }
}

class VodItem {
  final String id;
  final String title;
  final String poster;
  final String type;
  final double? imdb;
  final String? year;
  final String link;
  VodItem({
    required this.id,
    required this.title,
    required this.poster,
    required this.type,
    this.imdb,
    this.year,
    required this.link,
  });

  String get typeLabel {
    switch (type) {
      case 'series':
      case 'serie':
        return 'سریال';
      case 'anime':
        return 'انیمه';
      case 'animation':
        return 'انیمیشن';
      case 'collection':
        return 'مجموعه';
      default:
        return 'فیلم';
    }
  }
}

class VodQuality {
  final String url;
  final String quality;
  final String codec;
  VodQuality({required this.url, required this.quality, required this.codec});
}

class VodEpisode {
  final int episode;
  final List<VodQuality> qualities;
  VodEpisode({required this.episode, required this.qualities});
}

class VodSeason {
  final String label;
  final List<VodEpisode> episodes;
  VodSeason({required this.label, required this.episodes});
}

class VodDetail {
  final String id;
  final String title;
  final String poster;
  final String type;
  final double? imdb;
  final String? year;
  final String story;
  final List<String> genres;
  final List<VodSeason> seasons;
  VodDetail({
    required this.id,
    required this.title,
    required this.poster,
    required this.type,
    this.imdb,
    this.year,
    required this.story,
    required this.genres,
    required this.seasons,
  });
}
