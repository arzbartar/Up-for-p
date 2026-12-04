import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../api.dart';
import '../i18n.dart';
import '../theme.dart';
import 'ad_preroll_screen.dart';
import 'hls_player_screen.dart';
import 'welcome_screen.dart';

class MatchDetailScreen extends StatefulWidget {
  final String matchId, title;
  final AppLocale locale;
  const MatchDetailScreen(
      {super.key, required this.matchId, required this.title, required this.locale});
  @override
  State<MatchDetailScreen> createState() => _MatchDetailScreenState();
}

class _MatchDetailScreenState extends State<MatchDetailScreen> {
  MatchDetail? _detail;
  String? _error;
  bool _needAuth = false;
  bool _loading = true;
  late final S s = S(widget.locale.code);
  Timer? _tick;
  DateTime? _kickoff;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; _needAuth = false; });
    try {
      final d = await Api.match(widget.matchId);
      if (!mounted) return;
      _kickoff = DateTime.tryParse(d.kickoffAt)?.toLocal();
      _tick?.cancel();
      if (_kickoff != null && _kickoff!.isAfter(DateTime.now())) {
        _tick = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted) setState(() {}); });
      }
      setState(() { _detail = d; _loading = false; });
    } catch (e) {
      if (!mounted) return;
      final str = e.toString();
      setState(() {
        _needAuth = str.contains('signin_required') || !Api.isSignedIn;
        _error = str; _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.title,
            maxLines: 1, overflow: TextOverflow.ellipsis,
            style: const TextStyle(color: Colors.white, fontSize: 16)),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AT.accent))
          : _needAuth
              ? _authRequired()
              : _error != null
                  ? Center(child: Text('Failed to load match', style: TextStyle(color: Colors.white54)))
                  : _detail!.streams.isEmpty
                      ? (_detail!.status == 'ended' || (_detail!.recap ?? '').isNotEmpty
                          ? _streamList()
                          : _upcoming())
                      : _streamList(),
    );
  }

  // ── Countdown ring (NBA-app style) for matches without a stream yet ──
  Widget _ring(BuildContext ctx, String value, String label, double progress, Color color) {
    final sz = 72.0;
    return Column(
      children: [
        SizedBox(
          width: sz, height: sz,
          child: Stack(
            alignment: Alignment.center,
            children: [
              SizedBox(
                width: sz, height: sz,
                child: CircularProgressIndicator(
                  value: progress.clamp(0.0, 1.0),
                  strokeWidth: 4,
                  color: color,
                  backgroundColor: Colors.white.withOpacity(0.08),
                  strokeCap: StrokeCap.round,
                ),
              ),
              Text(value,
                  style: const TextStyle(
                      color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
            ],
          ),
        ),
        const SizedBox(height: 6),
        Text(label, style: TextStyle(color: AT.textFaint, fontSize: 11)),
      ],
    );
  }

  Widget _upcoming() {
    final remaining = _kickoff?.difference(DateTime.now());
    final showCountdown = _kickoff != null &&
        remaining != null &&
        !remaining.isNegative &&
        remaining.inHours < 24;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.schedule, size: 44, color: AT.accentLight),
            const SizedBox(height: 10),
            Text(s.t('no_streams'), style: const TextStyle(color: AT.textDim)),
            if (showCountdown) ...[
              const SizedBox(height: 26),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _ring(context, remaining.inHours.toString().padLeft(2, '0'), 'hours',
                      (remaining.inHours % 24) / 24, AT.accent),
                  const SizedBox(width: 18),
                  _ring(context, (remaining.inMinutes % 60).toString().padLeft(2, '0'), 'min',
                      (remaining.inMinutes % 60) / 60, AT.accent),
                  const SizedBox(width: 18),
                  _ring(context, (remaining.inSeconds % 60).toString().padLeft(2, '0'), 'sec',
                      (remaining.inSeconds % 60) / 60, AT.accentLight),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                '${_kickoff!.hour.toString().padLeft(2, '0')}:${_kickoff!.minute.toString().padLeft(2, '0')}',
                style: const TextStyle(color: AT.textFaint, fontSize: 13, letterSpacing: 1),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _authRequired() {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.lock_outline, size: 48, color: Colors.white24),
          const SizedBox(height: 12),
          Text(s.t('signin_required'), style: const TextStyle(color: Colors.white70)),
          const SizedBox(height: 16),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AT.accent),
            onPressed: () => Navigator.push(context, MaterialPageRoute(
                builder: (_) => Directionality(
                    textDirection: widget.locale.rtl ? TextDirection.rtl : TextDirection.ltr,
                    child: AuthGateScreen(locale: widget.locale, onDone: _load)))),
            child: Text(s.t('sign_in')),
          ),
        ],
      ),
    );
  }

  /// Minimal markdown renderer: **bold**, *italic*, line breaks.
  Widget _rich(String text) {
    final spans = <TextSpan>[];
    for (final line in text.split('\n')) {
      final re = RegExp(r'\*\*(.+?)\*\*|\*(.+?)\*');
      int last = 0;
      for (final m in re.allMatches(line)) {
        if (m.start > last) spans.add(TextSpan(text: line.substring(last, m.start)));
        if (m.group(1) != null) {
          spans.add(TextSpan(text: m.group(1), style: const TextStyle(fontWeight: FontWeight.bold, color: AT.text)));
        } else if (m.group(2) != null) {
          spans.add(TextSpan(text: m.group(2), style: const TextStyle(fontStyle: FontStyle.italic)));
        }
        last = m.end;
      }
      if (last < line.length) spans.add(TextSpan(text: line.substring(last)));
      spans.add(const TextSpan(text: '\n'));
    }
    return SelectableText.rich(
      TextSpan(style: const TextStyle(color: AT.textDim, fontSize: 13, height: 1.6), children: spans),
    );
  }

  String _subtitleInfo() {
    final d = _detail!;
    final parts = <String>[];
    try {
      final t = DateTime.parse(d.kickoffAt).toLocal();
      parts.add('${t.year}/${t.month.toString().padLeft(2, '0')}/${t.day.toString().padLeft(2, '0')}  '
          '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}');
    } catch (_) {}
    if (d.competition != null && d.competition!.isNotEmpty) parts.add(d.competition!);
    final head = parts.join('  •  ');
    return head;
  }

  Widget _streamList() {
    final recapVideo = ((_detail?.recapVideoUrl) ?? '').trim();
    final hasRecapVideo = recapVideo.isNotEmpty;
    String videoUrl = recapVideo.startsWith('/')
        ? Uri.parse(Api.base).resolve(recapVideo).toString()
        : recapVideo;
    // A /video/<id> PAGE link (from "Host on our domain") isn't a media file —
    // convert it to the direct mp4 endpoint so the player gets raw video.
    final vidPage = RegExp(r'/video/([A-Za-z0-9_-]+)');
    final vm = vidPage.firstMatch(Uri.parse(videoUrl).path);
    if (vm != null) {
      videoUrl = '${Uri.parse(Api.base).origin}/api/video/${vm.group(1)}/video.mp4';
    }
    // Worker /s/ tokens are 60-minute signed links created at SYNC time, not
    // at play time — a recap synced an hour ago gives the player an expired
    // token (410 "Link expired" → looked like a 404). Resolve every token to
    // its fresh direct URL the same way channels do.
    if (videoUrl.contains('/s/')) {
      Api.resolveStream(videoUrl).then((u) { if (mounted) setState(() => videoUrl = u); });
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_detail!.thumbnail != null)
          Center(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxHeight: 190),
                child: CachedNetworkImage(imageUrl: Api.imageUrl(_detail!.thumbnail),
                    fit: BoxFit.contain),
              ),
            ),
          ),
        if (_detail!.description != null && _detail!.description!.isNotEmpty) ...[
          const SizedBox(height: 16),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                  begin: Alignment.topLeft, end: Alignment.bottomRight,
                  colors: [Color(0xFF1B1430), AT.card]),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AT.accent.withOpacity(0.18)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  Container(
                    width: 4, height: 16,
                    decoration: BoxDecoration(color: AT.accent, borderRadius: BorderRadius.circular(2)),
                  ),
                  const SizedBox(width: 8),
                  Text(s.t('about_match'),
                      style: const TextStyle(
                          color: AT.text, fontSize: 12.5, fontWeight: FontWeight.bold)),
                ]),
                const SizedBox(height: 10),
                Builder(builder: (_) {
                  final d2 = _detail!;
                  final desc = (d2.recap ?? d2.description ?? '').trim();
                  return _rich(desc);
                }),
              ],
            ),
          ),
        ],
        if (hasRecapVideo)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: SizedBox(
              width: double.infinity,
              child: Focus(
                autofocus: true,
                onKeyEvent: (node, ev) {
                  if (ev is KeyDownEvent &&
                      (ev.logicalKey == LogicalKeyboardKey.select ||
                       ev.logicalKey == LogicalKeyboardKey.enter ||
                       ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
                    Api.resolveStream(videoUrl).then((u) {
                      if (!mounted) return;
                      Navigator.push(context, MaterialPageRoute(
                          builder: (_) => HlsPlayerScreen(
                              url: u,
                              label: _detail!.title,
                              referer: _detail!.referer,
                              origin: _detail!.origin,
                              userAgent: _detail!.userAgent)));
                    });
                    return KeyEventResult.handled;
                  }
                  return KeyEventResult.ignored;
                },
                child: Builder(builder: (bctx) {
                  final bf = Focus.of(bctx).hasFocus;
                  return ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AT.accent,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      side: bf ? const BorderSide(color: Colors.white, width: 2.5) : null,
                    ),
                    onPressed: () async {
                      final u = await Api.resolveStream(videoUrl);
                      if (!mounted) return;
                      Navigator.push(context, MaterialPageRoute(
                          builder: (_) => HlsPlayerScreen(
                              url: u,
                              label: _detail!.title,
                              referer: _detail!.referer,
                              origin: _detail!.origin,
                              userAgent: _detail!.userAgent)));
                    },
                    icon: const Icon(Icons.play_arrow_rounded),
                    label: const Text('Watch recap', style: TextStyle(fontWeight: FontWeight.bold)),
                  );
                }),
              ),
            ),
          ),
        const SizedBox(height: 16),
        if (_detail!.status != 'ended')
          ..._detail!.streams.map((st) => Container(
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                    begin: Alignment.centerLeft, end: Alignment.centerRight,
                    colors: [Color(0xFF241A3F), AT.card]),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AT.accent.withOpacity(0.22)),
              ),
              child: ListTile(
                leading: const Icon(Icons.play_circle_fill, color: AT.accentLight, size: 30),
                title: Text(st.label,
                    style: const TextStyle(color: AT.text, fontWeight: FontWeight.w600)),
                trailing: const Icon(Icons.chevron_right, color: AT.textGhost),
                tileColor: Colors.transparent,
                focusColor: Colors.white24,
                autofocus: false,
                onTap: () async {
                  final idx = _detail!.streams.indexWhere((x) => x.url == st.url);
                  // Resolve ANY worker /s/ token to its fresh direct URL
                  // (tokens expire 60min after sync — never pass them raw),
                  // for the tapped stream AND the sibling list, or the
                  // player will re-open raw tokens and hit raw-TS panel
                  // endpoints without the forceTs hint.
                  final all = <({String label, String url, String? referer, String? userAgent, String? origin})>[];
                  for (final x in _detail!.streams) {
                    final u = await Api.resolveStream(x.url);
                    all.add((
                      label: x.label, url: u,
                      referer: x.referer ?? _detail!.referer,
                      userAgent: x.userAgent ?? _detail!.userAgent,
                      origin: x.origin ?? _detail!.origin,
                    ));
                  }
                  final resolved = all[idx < 0 ? 0 : idx].url;
                  if (!mounted) return;
                  final title = _detail!.title;
                  final referer = st.referer ?? _detail!.referer;
                  final origin = st.origin ?? _detail!.origin;
                  final ua = st.userAgent ?? _detail!.userAgent;
                  final subtitle = _subtitleInfo();
                  AdLauncher.play(context, 'match', () => HlsPlayerScreen(
                          url: resolved,
                          label: title,
                          referer: referer,
                          origin: origin,
                          userAgent: ua,
                          startFullscreen: true,
                          streams: all,
                          initialStream: idx < 0 ? 0 : idx,
                          subtitleInfo: subtitle));
                },
              ),
            )),
      ],
    );
  }
}