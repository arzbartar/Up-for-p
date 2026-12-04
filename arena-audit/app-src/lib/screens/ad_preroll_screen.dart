import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:media_kit/media_kit.dart';
import 'package:media_kit_video/media_kit_video.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../api.dart';
import '../theme.dart';

/// Pre-roll ad: fetched geo-aware from the site (/api/app/ads), shown before
/// match/channel playback. Skippable after N seconds (admin-configured),
/// tap opens the click-through URL. When no ad matches, playback starts
/// immediately (this screen never appears).
class AdPrerollScreen extends StatefulWidget {
  final String target; // 'match' | 'channel' | 'vod'
  final VoidCallback onDone;
  const AdPrerollScreen({super.key, required this.target, required this.onDone});

  /// Fetch a matching ad; null → skip straight to playback.
  static Future<Map<String, dynamic>?> fetch(String target) async {
    try {
      final r = await http
          .get(Uri.parse('${Api.base}/api/app/ads?target=$target'))
          .timeout(const Duration(seconds: 4));
      if (r.statusCode != 200) return null;
      final j = jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
      final ad = j['ad'] as Map<String, dynamic>?;
      if (ad == null) return null;
      final url = '${ad['video_url'] ?? ''}';
      final banner = '${ad['banner_url'] ?? ''}';
      if (!url.startsWith('http') && !banner.startsWith('http')) return null;
      return ad;
    } catch (_) {
      return null;
    }
  }

  @override
  State<AdPrerollScreen> createState() => _AdPrerollScreenState();
}

class _AdPrerollScreenState extends State<AdPrerollScreen> {
  VideoController? _controller;
  Player? _player;
  int _skipAfter = 5;
  bool _canSkip = false;
  String? _clickUrl;
  StreamSubscription<Duration>? _posSub;

  @override
  void initState() {
    super.initState();
    _start();
  }

  String? _bannerUrl, _title;
  Timer? _bannerTimer;

  Future<void> _start() async {
    try {
      await _startInner();
    } catch (_) {
      if (mounted) widget.onDone();
    }
  }

  Future<void> _startInner() async {
    final ad = AdLauncher.current;
    if (ad == null) {
      widget.onDone();
      return;
    }
    _skipAfter = (ad['skip_after_seconds'] as num?)?.toInt() ?? 5;
    _clickUrl = ad['click_url'] as String?;
    _bannerUrl = ad['banner_url'] as String?;
    _title = ad['title'] as String?;

    // Static-banner interstitial mode: no video to play — show the banner for
    // the skip duration (tap = click-through), then auto-continue.
    if (_bannerUrl != null && _bannerUrl!.startsWith('http')) {
      _bannerTimer = Timer(Duration(seconds: _skipAfter <= 0 ? 5 : _skipAfter), () {
        if (mounted) widget.onDone();
      });
      Future.delayed(const Duration(seconds: 1), () {
        if (mounted) setState(() => _canSkip = true);
      });
      setState(() {});
      return;
    }

    final video = ad['video_url'] as String?;
    if (video == null || !video.startsWith('http')) {
      widget.onDone();
      return;
    }
    MediaKit.ensureInitialized();
    _player = Player();
    _controller = VideoController(_player!);
    _player!.streams.completed.listen((done) {
      if (done && mounted) widget.onDone();
    });
    _posSub = _player!.streams.position.listen((p) {
      if (!_canSkip && p.inSeconds >= _skipAfter && mounted) {
        setState(() => _canSkip = true);
      }
    });
    await _player!.open(Media(video));
  }

  @override
  void dispose() {
    _bannerTimer?.cancel();
    _posSub?.cancel();
    _player?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bannerMode = _bannerUrl != null && _bannerUrl!.startsWith('http');
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        alignment: Alignment.center,
        children: [
          if (bannerMode)
            Positioned.fill(
              child: Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (_title != null && _title!.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: Text(_title!,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                                color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold)),
                      ),
                    GestureDetector(
                      onTap: () async {
                        final uri = Uri.tryParse(_clickUrl ?? '');
                        if (uri != null) {
                          try {
                            await launchUrl(uri, mode: LaunchMode.externalApplication);
                          } catch (_) {}
                        }
                      },
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: CachedNetworkImage(
                          imageUrl: _bannerUrl!,
                          fit: BoxFit.contain,
                          placeholder: (_, __) => const SizedBox(
                              height: 120,
                              child: Center(child: CircularProgressIndicator(color: Colors.white24))),
                          errorWidget: (_, __, ___) => const Icon(Icons.broken_image,
                              color: Colors.white24, size: 60),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            )
          else
            Positioned.fill(
              child: Video(controller: _controller!),
            ),
          // Tap → click-through (webview-adjacent: external browser).
          Positioned.fill(
            child: GestureDetector(
              onTap: _clickUrl == null
                  ? null
                  : () async {
                      final uri = Uri.tryParse(_clickUrl!);
                      if (uri != null) {
                        try {
                          await launchUrl(uri, mode: LaunchMode.externalApplication);
                        } catch (_) {}
                      }
                    },
              behavior: HitTestBehavior.opaque,
            ),
          ),
          if (_canSkip)
            Positioned(
              top: 40,
              right: 16,
              child: SafeArea(
                child: TextButton.icon(
                  style: TextButton.styleFrom(
                    backgroundColor: Colors.black54,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                  ),
                  onPressed: () => widget.onDone(),
                  icon: const Icon(Icons.skip_next, size: 18),
                  label: const Text('Skip'),
                ),
              ),
            ),
          Positioned(
            top: 40,
            left: 16,
            child: SafeArea(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.black54,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Text('Ad',
                    style: TextStyle(color: Colors.white70, fontSize: 12)),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Holds the fetched ad for the next preroll screen instance and provides the
/// one-liner used by match/channel screens: if an ad matches, it plays first.
class AdLauncher {
  static Map<String, dynamic>? current;

  /// Returns true when an ad will be shown — caller pushes [AdPrerollScreen]
  /// with onDone = continue-to-playback. False → go straight to playback.
  static Future<bool> prepare(String target) async {
    current = await AdPrerollScreen.fetch(target);
    return current != null;
  }

  /// One-liner for play buttons: optionally shows the pre-roll, then pushes
  /// [buildPlayer]. [target] is 'match' or 'channel'.
  static Future<void> play(BuildContext context, String target,
      Widget Function() buildPlayer) async {
    final show = await prepare(target);
    if (!context.mounted) return;
    if (show) {
      await Navigator.of(context, rootNavigator: true).push(MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => AdPrerollScreen(
            target: target, onDone: () => _continue(context, buildPlayer)),
      ));
    } else {
      await Navigator.of(context, rootNavigator: true).push(
          MaterialPageRoute(builder: (_) => buildPlayer()));
    }
  }

  static void _continue(BuildContext context, Widget Function() buildPlayer) {
    final nav = Navigator.of(context, rootNavigator: true);
    nav.pop(); // close the ad
    nav.push(MaterialPageRoute(builder: (_) => buildPlayer()));
  }
}
