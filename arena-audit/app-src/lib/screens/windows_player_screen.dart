import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:media_kit/media_kit.dart';
import 'package:media_kit_video/media_kit_video.dart';
import 'package:window_manager/window_manager.dart';
import '../api.dart';
import '../theme.dart';

/// Windows desktop player: media_kit (libmpv) — HLS, MP4, TS, DASH(.mpd).
class WindowsPlayerScreen extends StatefulWidget {
  final String url, label;
  final String? referer, userAgent, origin;
  final bool startFullscreen;
  final List<({String label, String url, String? referer, String? userAgent, String? origin})>? streams;
  final int initialStream;
  final List<({String label, String url, String? referer, String? userAgent, String? origin})>? channelList;
  final int initialChannel;
  const WindowsPlayerScreen({
    super.key,
    required this.url,
    required this.label,
    this.referer,
    this.userAgent,
    this.origin,
    this.startFullscreen = false,
    this.streams,
    this.initialStream = 0,
    this.channelList,
    this.initialChannel = 0,
  });
  @override
  State<WindowsPlayerScreen> createState() => _WindowsPlayerScreenState();
}

class _WindowsPlayerScreenState extends State<WindowsPlayerScreen>
    with WidgetsBindingObserver, WindowListener {
  late final Player _player;
  late final VideoController _controller;
  bool _showControls = true;
  String _err = '';
  int _active = 0;
  bool _theater = false;
  bool _wasFullscreen = false;
  // Aparatchii raw URL (hls2.xyz) for the 24-min token refresh timer.
  String? _aparatchiRaw;
  Timer? _aparatchiTimer;
  // When true, requests go with a browser UA (CDN blocks the app UA).
  bool _aparatchiBrowserUa = false;

  Map<String, String> _headersFor({String? referer, String? userAgent, String? origin}) {
    final h = <String, String>{};
    final hasRef = (referer ?? widget.referer ?? '').isNotEmpty;
    if (hasRef) h['Referer'] = (referer ?? widget.referer)!;
    // Referer-locked hosts (liveland etc.) 403 non-browser UAs; send a
    // browser UA for those unless the panel set an explicit one.
    final ua = (userAgent ?? widget.userAgent ?? '').isNotEmpty
        ? (userAgent ?? widget.userAgent)!
        : _aparatchiBrowserUa
            ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
            : (hasRef
                ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
                : 'ArenaLiveApp/2.0 (Windows)');
    h['User-Agent'] = ua;
    if ((origin ?? widget.origin ?? '').isNotEmpty) h['Origin'] = (origin ?? widget.origin)!;
    return h;
  }

  @override
  void initState() {
    super.initState();
    _init();
    // Aparatchii token lifetime is 30 minutes — refresh every 24 min so the
    // CDN never cuts a live channel mid-stream.
    _aparatchiTimer = Timer.periodic(const Duration(minutes: 24), (_) async {
      if (_aparatchiRaw == null || !mounted || _disposed) return;
      final fresh = await Api.resolveAparatchi(_aparatchiRaw!);
      await _play(fresh, keepQuality: true);
    });
  }

  // diagnostics disabled in public build — never leak stream URLs
  void _diag(String m) {}

  void _init() {
    _player = Player(configuration: const PlayerConfiguration(bufferSize: 32 * 1024 * 1024));
    _controller = VideoController(_player);
    final h = _headersFor();
    if (h.isNotEmpty) {
      (_player.platform as dynamic).setProperty(
          'http-header-fields',
          h.entries.map((e) => '${e.key}: ${e.value}').join('\r\n'));
    }
    _diag('player init');
    try {
      (_player.platform as dynamic).setProperty('media-title', widget.label);
    } catch (_) {}
    _player.streams.error.listen((e) {
      _diag('ERROR: $e');
      _lastError = '$e';
      // Never leak stream URLs in user-facing errors.
      final safe = e.toString().replaceAll(RegExp(r'https?://\S+'), '').trim();
      if (mounted) setState(() => _err = safe.isEmpty ? 'خطا در پخش استریم' : safe);
    });
    _active = widget.channelList != null ? widget.initialChannel : widget.initialStream;
    _play(widget.url);
  }

  Future<void> _play(String url, {String? audioOverride, bool keepQuality = false}) async {
    if (_disposed || !mounted) return;
    _diag('open: <stream>');
    if (!keepQuality) _currentQ = -1;
    // Aparatchii (hls2.xyz): fresh 30-min wmsAuthSign token + Referer gate.
    if (Api.needsAparatchiToken(url)) {
      url = await Api.resolveAparatchi(url);
      _aparatchiRaw = url.contains('wmsAuthSign')
          ? Uri.decodeComponent(Uri.parse(url).queryParameters['wmsAuthSign'] ?? '') != ''
              ? url.split('?wmsAuthSign=').first
              : url
          : url;
      // CDN fingerprints the client — the app UA is blocked while the site's
      // browser player works, so send a browser UA for these streams.
      _aparatchiBrowserUa = true;
    }
    String openUrl = url;
    final match = (widget.streams ?? []).where((x) => x.url == url).toList();
    Map<String, String> hdrs = _headersFor(
      referer: match.isNotEmpty ? match.first.referer : null,
      userAgent: match.isNotEmpty ? match.first.userAgent : null,
      origin: match.isNotEmpty ? match.first.origin : null,
    );
    // DASH live manifests crash mpv's demuxer. Unified Streaming packagers
    // (ESPN.isml/…mpd) serve an HLS twin at the same path with .m3u8 —
    // probe it first and fall back to the mpd only if it doesn't exist.
    if (Uri.parse(url).path.endsWith('.mpd')) {
      try {
        final hlsUrl = url.replaceFirst(RegExp(r'\.mpd.*$'), '.m3u8');
        final probe = await http.head(Uri.parse(hlsUrl), headers: hdrs);
        if (probe.statusCode == 200) {
          _diag('mpd -> hls twin: $hlsUrl');
          url = hlsUrl;
          openUrl = hlsUrl;
        }
      } catch (_) {}
    }
    try { await _player.stop(); } catch (_) {}
    final mp = _player.platform as dynamic;
    // Raw-IP https hosts almost always have unverifiable certificates
    // (VLC asks "insecure site — proceed?") — skip verification for them.
    final host = Uri.parse(openUrl).host;
    if (RegExp(r'^\d{1,3}(\.\d{1,3}){3}$').hasMatch(host)) {
      try { mp.setProperty('tls-verify', 'no'); } catch (_) {}
    }
    try {
      if (audioOverride != null) {
        mp.setProperty('audio-file', audioOverride);
      }
      // Clearing via '' errors in some builds; on failure the auto-retry
      // below rebuilds the player with clean options instead.
    } catch (_) {}
    _lastError = '';
    await _player.open(Media(openUrl, httpHeaders: hdrs.isEmpty ? null : hdrs), play: true);
    await Future.delayed(const Duration(milliseconds: 1500));
    if (_lastError.contains('Failed to open') || _lastError.contains('Cannot open')) {
      _diag('open failed — rebuilding player and retrying once');
      // http→https servers redirect; mpv may fail TLS verify on the
      // redirected host (self-signed) — retry the https URL directly and
      // tolerate the certificate.
      if (openUrl.startsWith('http://')) {
        final httpsUrl = openUrl.replaceFirst('http://', 'https://');
        try {
          final probe = await http.head(Uri.parse(httpsUrl));
          if (probe.statusCode == 200) openUrl = httpsUrl;
        } catch (_) {
          openUrl = httpsUrl; // probe may fail on cert — still try
        }
        _diag('retry with https: ok');
      }
      if (_disposed || !mounted) return;
      try { await _player.dispose(); } catch (_) {}
      _player = Player(configuration: const PlayerConfiguration(bufferSize: 32 * 1024 * 1024));
      _controller = VideoController(_player);
      if (mounted) setState(() {});
      try {
        (_player.platform as dynamic).setProperty('media-title', widget.label);
      } catch (_) {}
      _player.streams.error.listen((e) {
        _diag('ERROR: $e');
        _lastError = '$e';
        final safe = e.toString().replaceAll(RegExp(r'https?://\S+'), '').trim();
        if (mounted) setState(() => _err = safe.isEmpty ? 'خطا در پخش استریم' : safe);
      });
      final mp2 = _player.platform as dynamic;
      if (hdrs.isNotEmpty) {
        try {
          mp2.setProperty('http-header-fields',
              hdrs.entries.map((e) => '${e.key}: ${e.value}').join('\r\n'));
        } catch (_) {}
      }
      try {
        mp2.setProperty('tls-verify', 'no');
      } catch (_) {}
      _lastError = '';
      await _player.open(Media(openUrl, httpHeaders: hdrs.isEmpty ? null : hdrs), play: true);
      await Future.delayed(const Duration(milliseconds: 1500));
      _diag('retry result: ${_lastError.isEmpty ? 'OK' : _lastError}');
    }
    await _parseQualities(openUrl,
        referer: match.isNotEmpty ? match.first.referer : null,
        userAgent: match.isNotEmpty ? match.first.userAgent : null,
        origin: match.isNotEmpty ? match.first.origin : null);
    // Multi-quality master: auto-start on the LOWEST variant so the picture
    // appears fast (mpv's default "highest" pick made first load very slow);
    // the user can still switch up anytime from the quality menu. Only on the
    // initial load of a master (not when a variant was explicitly picked).
    if (!_disposed &&
        !keepQuality &&
        _activeMaster.isNotEmpty &&
        _currentQ < 0 &&
        _qualities.length > 1) {
      final lowest = _qualities.asMap().entries
          .reduce((a, b) => (_qBandwidth[a.key] ?? 0) <= (_qBandwidth[b.key] ?? 0) ? a : b)
          .key;
      _currentQ = lowest;
      final lowUrl = _qualities[lowest].url;
      final audio = _variantAudio[lowest];
      if (mounted) setState(() {});
      return _play(lowUrl,
          audioOverride: audio, keepQuality: true);
    }
    if (mounted) setState(() {});
  }

  Future<void> _switchTo(int i) async {
    final list = widget.channelList ?? widget.streams;
    if (list == null || i >= list.length) return;
    setState(() => _active = i);
    final raw = list[i].url;
    // Channel lists hold unresolved /s/ + aparatchii links — resolve like
    // Android does, otherwise "nothing plays" when switching channels.
    final resolved = await Api.resolveStream(raw);
    await _play(resolved);
  }

  // Quality list parsed from the manifest itself (HLS master / DASH MPD).
  List<({String label, String url})> _qualities = [];
  final Map<int, int> _qBandwidth = {};
  String _activeMaster = '';
  int _currentQ = -1;
  String _lastError = '';
  bool _disposed = false;
  String _masterUrl = '';
  final Map<String, String> _audioGroups = {};
  final Map<int, String> _variantAudio = {};

  String _resLabel(int h) {
    if (h >= 1080) return '1080p';
    if (h >= 720) return '720p';
    if (h >= 576) return '576p';
    if (h >= 480) return '480p';
    if (h >= 360) return '360p';
    if (h >= 240) return '240p';
    return h > 0 ? '${h}p' : 'Auto';
  }

  Future<void> _parseQualities(String url, {String? referer, String? userAgent, String? origin}) async {
    final prev = _qualities;
    final prevGroups = Map<String, String>.from(_audioGroups);
    final prevVariant = Map<int, String>.from(_variantAudio);
    _qualities = [];
    _masterUrl = url;
    _qBandwidth.clear();
    if (!url.startsWith('http')) _activeMaster = '';
    try {
      if (!url.startsWith('http')) {
        _diag('local manifest — keep previous qualities');
        _qualities = prev;
        _audioGroups.addAll(prevGroups);
        _variantAudio.addAll(prevVariant);
        return;
      }
      final u = Uri.parse(url);
      if (u.path.endsWith('.m3u8')) {
        final res = await http.get(u, headers: _headersFor(referer: referer, userAgent: userAgent, origin: origin));
        if (res.statusCode != 200) {
          _qualities = prev;
          return;
        }
        if (!res.body.contains('#EXT-X-STREAM-INF')) {
          _diag('not a master playlist — keep previous qualities');
          _qualities = prev;
          _audioGroups.addAll(prevGroups);
          _variantAudio.addAll(prevVariant);
          return;
        }
        // AUDIO rendition groups first.
        for (final raw in res.body.split('\n')) {
          final l = raw.trim();
          if (l.startsWith('#EXT-X-MEDIA') && l.contains('TYPE=AUDIO')) {
            final gid = RegExp(r'GROUP-ID="([^"]*)"').firstMatch(l)?.group(1);
            final uri = RegExp(r'URI="([^"]*)"').firstMatch(l)?.group(1);
            if (gid != null && uri != null) {
              _audioGroups[gid] = u.resolve(uri).toString();
            }
          }
        }
        int? bw; String? reso; String? audioG;
        for (final raw in res.body.split('\n')) {
          final l = raw.trim();
          if (l.startsWith('#EXT-X-STREAM-INF')) {
            bw = int.tryParse(RegExp(r'BANDWIDTH=(\d+)').firstMatch(l)?.group(1) ?? '');
            final rm = RegExp(r'RESOLUTION=(\d+)x(\d+)').firstMatch(l);
            reso = rm?.group(0);
            audioG = RegExp(r'AUDIO="([^"]*)"').firstMatch(l)?.group(1);
          } else if (l.isNotEmpty && !l.startsWith('#')) {
            final idx = _qualities.length;
            final vUrl = u.resolve(l).toString();
            final m = RegExp(r'(\d+)x(\d+)').firstMatch(reso ?? '');
            final h = m != null ? int.parse(m.group(2)!) : 0;
            final label = h > 0 ? _resLabel(h) : (bw != null ? (bw ~/ 1000).toString() + 'kbps' : 'Auto');
            _qualities.add((label: label, url: vUrl));
            if (bw != null) _qBandwidth[idx] = bw;
            if (audioG != null && _audioGroups.containsKey(audioG)) {
              _variantAudio[idx] = _audioGroups[audioG]!;
            }
            bw = null; reso = null; audioG = null;
          }
        }
        _activeMaster = url;
        _diag('qualities: ' + _qualities.map((q) => q.label).join(','));
      }
    } catch (e) {
      _diag('quality parse failed: $e');
      _qualities = prev;
      _audioGroups.addAll(prevGroups);
      _variantAudio.addAll(prevVariant);
    }
    if (mounted) setState(() {});
  }

  // Build a local master that pairs the chosen video variant with its
  // separate audio rendition (ESPN-style AUDIO groups lose audio when the
  // variant is opened directly).
  Future<String?> _buildLocalMaster(int idx) async {
    try {
      final audioUrl = _variantAudio[idx];
      if (audioUrl == null) return null;
      final gid = 'arena-audio';
      final sb = StringBuffer();
      sb.writeln('#EXTM3U');
      sb.writeln('#EXT-X-VERSION:6');
      sb.writeln('#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="$gid",NAME="Audio",DEFAULT=YES,AUTOSELECT=YES,CHANNELS="2",URI="$audioUrl"');
      sb.writeln('#EXT-X-STREAM-INF:BANDWIDTH=4000000,CODECS="mp4a.40.2,avc1.4D6029",AUDIO="$gid"');
      sb.writeln(_qualities[idx].url);
      final tmp = File('${Directory.systemTemp.path}/arena_quality_$idx.m3u8');
      await tmp.writeAsString(sb.toString(), flush: true);
      _diag('local master built for quality $idx (audio grouped)');
      return tmp.path;
    } catch (e) {
      _diag('local master failed: $e');
      return null;
    }
  }

  Future<void> _showQuality() async {
    if (_qualities.length < 2) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Only one quality available')));
      }
      return;
    }
    final sel = await showModalBottomSheet<int>(
      context: context,
      backgroundColor: const Color(0xFF161616),
      builder: (_) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          for (final q in _qualities.asMap().entries)
            ListTile(
              leading: Icon(q.key == _currentQ
                  ? Icons.check_circle
                  : Icons.circle_outlined,
                  color: Colors.white70, size: 20),
              title: Text(q.value.label,
                  style: const TextStyle(color: Colors.white)),
              onTap: () => Navigator.pop(context, q.key),
            ),
        ]),
      ),
    );
    if (sel != null && sel != _currentQ) {
      setState(() => _currentQ = sel);
      // Switch by opening the variant DIRECTLY (mpv sniffs the chunklist) —
      // `hls-bitrate` often doesn't match any variant (AVERAGE-BANDWIDTH vs
      // BANDWIDTH mismatch) and mpv silently stays on the highest variant,
      // which read as "quality never changes". For variants that need a
      // separate audio rendition (ESPN-style masters), open a local master
      // pairing the variant with its audio group instead.
      final audioUrl = _variantAudio[sel];
      if (audioUrl != null) {
        final local = await _buildLocalMaster(sel);
        if (local != null) {
          await _play(local, keepQuality: true);
          return;
        }
      }
      await _play(_qualities[sel].url, keepQuality: true);
    }
  }

  Future<void> _toggleTheater() async {
    if (!_theater) {
      await windowManager.setFullScreen(true);
      await windowManager.setTitleBarStyle(TitleBarStyle.hidden);
      if (mounted) setState(() => _theater = true);
    } else {
      await _exitTheater();
    }
  }

  Future<void> _exitTheater() async {
    await windowManager.setFullScreen(false);
    await windowManager.setTitleBarStyle(TitleBarStyle.normal);
    if (mounted) setState(() => _theater = false);
  }


  /// Audio & subtitle track picker (VOD files often have dual audio / subs).
  Future<void> _showTracks() async {
    final audio = _player.state.tracks.audio;
    final subs = _player.state.tracks.subtitle;
    await showDialog<void>(
      context: context,
      builder: (dctx) => StatefulBuilder(builder: (dctx, setD) => AlertDialog(
        backgroundColor: AT.surface,
        title: const Text('صدا و زیرنویس', style: TextStyle(color: AT.text, fontSize: 16)),
        content: SizedBox(width: 360, child: Column(mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('صدا', style: TextStyle(color: AT.accentLight, fontSize: 13, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          ...audio.map((t) => ListTile(dense: true,
              title: Text(t.title?.isNotEmpty == true ? t.title! : (t.language ?? 'Track ${t.id}'),
                  style: const TextStyle(color: AT.text, fontSize: 13)),
              trailing: _player.state.track.audio == t ? const Icon(Icons.check, color: AT.accent, size: 18) : null,
              onTap: () { _player.setAudioTrack(t); setD(() {}); })),
          const SizedBox(height: 8),
          const Text('زیرنویس', style: TextStyle(color: AT.accentLight, fontSize: 13, fontWeight: FontWeight.bold)),
          const SizedBox(height: 4),
          ListTile(dense: true,
              title: const Text('خاموش', style: TextStyle(color: AT.text, fontSize: 13)),
              trailing: _player.state.track.subtitle == SubtitleTrack.no()
                  ? const Icon(Icons.check, color: AT.accent, size: 18) : null,
              onTap: () { _player.setSubtitleTrack(SubtitleTrack.no()); setD(() {}); }),
          ...subs.map((t) => ListTile(dense: true,
              title: Text(t.title?.isNotEmpty == true ? t.title! : (t.language ?? 'Track ${t.id}'),
                  style: const TextStyle(color: AT.text, fontSize: 13)),
              trailing: _player.state.track.subtitle == t ? const Icon(Icons.check, color: AT.accent, size: 18) : null,
              onTap: () { _player.setSubtitleTrack(t); setD(() {}); })),
        ])),
        actions: [TextButton(onPressed: () => Navigator.pop(dctx),
            child: const Text('بستن', style: TextStyle(color: AT.accentLight)))],
      )),
    );
  }

  @override
  void dispose() {
    _disposed = true;
    _aparatchiTimer?.cancel();
    try { _player.dispose(); } catch (_) {}
    super.dispose();
  }

  @override
  void onWindowClose() async {
    if (_theater) {
      await _exitTheater();
      if (mounted) Navigator.of(context).maybePop();
    } else {
      await windowManager.destroy();
    }
  }

  @override
  Widget build(BuildContext context) {
    // ESC exits theater (like PowerPoint).
    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.escape): () {
          if (_theater) _exitTheater();
        },
      },
      child: Focus(
        autofocus: true,
        child: _buildScaffold(),
      ),
    );
  }

  Widget _buildScaffold() {
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(children: [
        Positioned.fill(
          child: MouseRegion(
            onHover: (_) => setState(() => _showControls = true),
            child: Video(controller: _controller, controls: NoVideoControls),
          ),
        ),
        if (_err.isNotEmpty)
          Positioned(
            bottom: 60, left: 16, right: 16,
            child: Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                  color: Colors.red.shade900.withOpacity(0.85),
                  borderRadius: BorderRadius.circular(8)),
              child: Text(_err,
                  style: const TextStyle(color: Colors.white, fontSize: 12))),
          ),
        Positioned(
          top: 0, left: 0, right: 0,
          child: AnimatedOpacity(
            opacity: _showControls ? 1 : 0,
            duration: const Duration(milliseconds: 250),
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                    begin: Alignment.topCenter, end: Alignment.bottomCenter,
                    colors: [Colors.black87, Colors.transparent])),
              child: Row(children: [
                IconButton(
                    icon: const Icon(Icons.arrow_back, color: Colors.white),
                    onPressed: () => Navigator.of(context).maybePop()),
                Expanded(
                    child: Text(widget.label,
                        maxLines: 1, overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: Colors.white, fontSize: 16))),
                // Theater mode: true fullscreen (like PowerPoint), ESC exits.
                IconButton(
                    icon: Icon(_theater ? Icons.fullscreen_exit : Icons.fullscreen, color: Colors.white),
                    tooltip: 'Theater (fullscreen)',
                    onPressed: _toggleTheater),
                // Quality button.
                IconButton(
                    icon: const Icon(Icons.high_quality, color: Colors.white),
                    tooltip: 'Quality',
                    onPressed: _showQuality),
                // Audio & subtitle tracks.
                IconButton(
                    icon: const Icon(Icons.audiotrack, color: Colors.white),
                    tooltip: 'Audio / Subtitles',
                    onPressed: _showTracks),
              ]),
            ),
          ),
        ),
        // Stream chips (Main / Persian / ...) bottom bar.
        if ((widget.streams?.length ?? 0) > 1)
          Positioned(
            bottom: 0, left: 0, right: 0,
            child: AnimatedOpacity(
              opacity: _showControls ? 1 : 0,
              duration: const Duration(milliseconds: 250),
              child: Container(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                      begin: Alignment.bottomCenter, end: Alignment.topCenter,
                      colors: [Colors.black87, Colors.transparent])),
                child: Row(children: [
                  for (final e in widget.streams!.asMap().entries)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: ChoiceChip(
                        label: Text(e.value.label,
                            style: TextStyle(
                                color: e.key == _active
                                    ? Colors.black
                                    : Colors.white)),
                        selected: e.key == _active,
                        selectedColor: Colors.white,
                        backgroundColor: Colors.white24,
                        onSelected: (_) => _switchTo(e.key)),
                    ),
                ]),
              ),
            ),
          ),
      ]),
    );
  }
}
