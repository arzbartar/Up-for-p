import 'dart:async';
import 'package:flutter/material.dart';
import 'package:wakelock_plus/wakelock_plus.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../theme.dart';
import '../tv_flag.dart';

/// Texture-based player (verified architecture: native ExoPlayer + DoH ->
/// Flutter SurfaceTexture). UI follows My Satellite TV:
///  - Opens straight into fullscreen (like tapping a channel there).
///  - Tap on video -> fixed top panel: back, title, HD quality pill,
///    fullscreen toggle + server pills (Main/Persian...) to switch source
///    without leaving the player.
///  - Quality sheet: AUTO + all master-playlist variants (switch without
///    restarting playback via track override).
class ProbePlayerScreen extends StatefulWidget {
  final String url, label;
  final String? referer, userAgent, origin;
  final bool startFullscreen;
  final List<({String label, String url, String? referer, String? userAgent, String? origin})>? streams;
  final int initialStream;
  /// Optional sibling-channel list (TV): Up/Down switches channel in-player.
  final List<({String label, String url, String? referer, String? userAgent, String? origin})>? channelList;
  final int initialChannel;
  const ProbePlayerScreen({
    super.key,
    required this.url,
    required this.label,
    this.referer,
    this.origin,
    this.userAgent,
    this.startFullscreen = false,
    this.streams,
    this.initialStream = 0,
    this.channelList,
    this.initialChannel = 0,
  });
  @override
  State<ProbePlayerScreen> createState() => _ProbePlayerScreenState();
}

class _Quality {
  final int renderer, group, track, height, bitrate;
  _Quality(this.renderer, this.group, this.track, this.height, this.bitrate);
}

class _ProbePlayerScreenState extends State<ProbePlayerScreen> {
  static const _ch = MethodChannel('probe_player');

  int? _textureId;
  // Aspect modes: 0=Fit(contain) 1=Stretch(fill box) 2=100%(native size, cropped)
  // Aspect modes: 0=Fit 1=Stretch 2=Crop(100%) 3=Normal(native 1:1 pixels)
  int _aspectMode = 0;
  double _videoAR = 16 / 9;
  int? _videoW, _videoH;
  bool _buffering = true;
  int _vodPos = 0, _vodDur = 0;
  bool _vodPlaying = true;
  bool _isVod = false;
  String? _error;
  bool _fullscreen = false;
  bool _showControls = true;
  Timer? _hideTimer;
  int? _selGroup; // null = AUTO
  int? _selHeight; // height of the manually selected quality
  List<_Quality> _qualities = [];
  late int _streamIndex = widget.initialStream;
  late int _channelIndex = widget.initialChannel;
  String? _labelOverride;
  // TV: focus is managed manually — D-pad moves a virtual cursor over the
  // top panel (0=back, 1=quality, 2=fit, 3=fullscreen) because real Focus
  // traversal doesn't reach widgets inside IgnorePointer.
  bool _panelFocus = false;
  int _panelIdx = 0;
  static const _panelCount = 4;
  bool _tvRing(int idx) => _panelFocus && _panelIdx == idx;

  void _panelMove(int dir) {
    setState(() {
      if (!_panelFocus) {
        _panelFocus = true;
        _panelIdx = 1; // start on quality
      } else {
        _panelIdx = (_panelIdx + dir + _panelCount) % _panelCount;
      }
    });
    _bumpControls();
  }

  void _panelActivate() {
    if (!_panelFocus) return;
    switch (_panelIdx) {
      case 0:
        Navigator.of(context).pop();
        break;
      case 1:
        _pickQuality();
        break;
      case 2:
        setState(() => _aspectMode = (_aspectMode + 1) % 4);
        break;
      case 3:
        _toggleFs();
        break;
    }
  }

  bool get _hasChList => (widget.channelList?.length ?? 0) > 1;

  void _switchChannel(int dir) {
    final list = widget.channelList!;
    setState(() {
      _channelIndex = (_channelIndex + dir + list.length) % list.length;
      _streamIndex = 0;
      _selGroup = null;
      _selHeight = null;
      _qualities = [];
      _buffering = true;
    });
    // re-probe new URL through the same native backend
    _playUrl(list[_channelIndex].url,
        referer: list[_channelIndex].referer,
        origin: list[_channelIndex].origin,
        userAgent: list[_channelIndex].userAgent,
        label: list[_channelIndex].label);
  }

  List<({String label, String url, String? referer, String? userAgent, String? origin})> get _streams =>
      widget.streams ?? [(label: widget.label, url: widget.url, referer: widget.referer, userAgent: widget.userAgent, origin: widget.origin)];

  @override
  void initState() {
    super.initState();
    TvFlag.get().then((v) { if (mounted) _isTv = v; });
    WakelockPlus.enable(); // keep screen on while playing
    _ch.setMethodCallHandler((call) async {
      if (call.method == 'event') {
        final m = call.arguments as Map;
        final t = m['type'] as String;
        final msg = m['msg'];
        if (!mounted) return;
        setState(() {
          if (t == 'textureId') {
            _textureId = (msg as num).toInt();
          } else if (t == 'videoSize') {
            final parts = (msg as String).split('x');
            if (parts.length == 2) {
              final w = int.tryParse(parts[0]) ?? 0;
              final h = int.tryParse(parts[1]) ?? 0;
              if (w > 0 && h > 0) {
                _videoAR = w / h;
                _videoW = w;
                _videoH = h;
              }
            }
          } else if (t == 'state') {
            _buffering = msg == 'buffering';
            if (msg == 'playing' || msg == 'ready') _buffering = false;
          } else if (t == 'tracks') {
            _parseTracks(msg as String);
          } else if (t == 'progress' && msg is Map) {
            _vodPos = (msg['pos'] as num?)?.toInt() ?? 0;
            _vodDur = (msg['dur'] as num?)?.toInt() ?? 0;
            _vodPlaying = msg['playing'] == true;
            if (!_showControls) _bumpControls();
          } else if (t == 'error') {
            _error = msg?.toString();
            _buffering = false;
          } else if (t == 'variants') {
            _parseVariants(msg as String);
          }
        });
      }
    });
    if (widget.startFullscreen || true) {
      // Always open fullscreen (My Satellite style: channel tap -> player).
      _fullscreen = true;
      _enterFs();
    }
    _play();
    _bumpControls();
  }

  void _parseVariants(String s) {
    final re = RegExp(r'\{height=(\d+), bitrate=(\d+)\}');
    final list = <_Quality>[];
    for (final m in re.allMatches(s)) {
      final h = int.parse(m.group(1)!);
      if (h <= 0) continue;
      list.add(_Quality(-1, -1, -1, h, int.parse(m.group(2)!)));
    }
    if (list.isEmpty) return;
    list.sort((x, y) => y.height.compareTo(x.height));
    setState(() => _qualities = list);
  }

    void _parseTracks(String s) {
    final re = RegExp(
        r'\{renderer=(\d+), group=(\d+), track=(\d+), height=(-?\d+), bitrate=(-?\d+)\}');
    final map = <int, _Quality>{};
    for (final m in re.allMatches(s)) {
      final h = int.parse(m.group(4)!);
      if (h <= 0) continue;
      final q = _Quality(int.parse(m.group(1)!), int.parse(m.group(2)!),
          int.parse(m.group(3)!), h, int.parse(m.group(5)!));
      final cur = map[h];
      if (cur == null || q.bitrate > cur.bitrate) map[h] = q;
    }
    final sorted = map.values.toList()
      ..sort((x, y) => y.height.compareTo(x.height));
    setState(() => _qualities = sorted);
  }

  Future<void> _play() async {
    final u = Uri.tryParse(_streams[_streamIndex.clamp(0, _streams.length - 1)].url);
    try {
      await _ch.invokeMethod('startTicker');
    await _ch.invokeMethod('play', {
        'url': _streams[_streamIndex.clamp(0, _streams.length - 1)].url,
        'referer': widget.referer ?? '',
        if (widget.origin != null && widget.origin!.isNotEmpty) 'origin': widget.origin!,
        // Panel IPTV endpoints (/play/xxx) can be raw MPEG-TS — pass the TS
        // hint so ExoPlayer never has to sniff. BUT a .m3u8 under the same
        // path is a real HLS master (e.g. /play/abc/index.m3u8): forcing TS
        // there makes ExoPlayer parse the manifest as video and fail, while
        // desktop mpv sniffs it fine — so only hint TS for non-m3u8 paths.
        if (u != null && u.path.contains('/play/') && !u.path.toLowerCase().endsWith('.m3u8'))
          'forceTs': true,
      });
    } on PlatformException {
      // ignore — player errors surface via event stream
    }
  }

  /// Play a sibling channel (TV Up/Down) — reuses the native backend with the
  /// channel's own referer/UA, resets quality selection, keeps player alive.
  Future<void> _playUrl(String url,
      {String? referer, String? userAgent, String? origin, String? label}) async {
    setState(() {
      if (label != null) _labelOverride = label;
    });
    // Aparatchii streams (hls2.xyz) require the site's Referer on every
    // request or the CDN answers 403, and the wmsAuthSign token expires
    // after 30 minutes — refresh it on a timer so live TV never stalls.
    if (Api.needsAparatchiToken(url)) {
      referer ??= 'https://www.aparatchii.com/';
      origin ??= 'https://www.aparatchii.com';
      // The CDN fingerprints the client: our custom app UA gets blocked while
      // the site's own web player (a browser UA) plays fine — send a Chrome UA.
      userAgent ??=
          'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
      _aparatchiTimer?.cancel();
      _aparatchiUrl = url;
      _aparatchiTimer = Timer.periodic(const Duration(minutes: 24), (_) async {
        if (!mounted || _aparatchiUrl == null) return;
        final fresh = await Api.resolveAparatchi(_aparatchiUrl!);
        if (fresh != _lastPlayed) {
          _lastPlayed = fresh;
          _playUrl(fresh,
              referer: referer, origin: origin, userAgent: userAgent,
              label: _labelOverride);
        }
      });
    }
    _lastPlayed = url;
    try {
      await _ch.invokeMethod('play', {
        'url': url,
        'referer': referer ?? widget.referer ?? '',
        if (userAgent != null && userAgent.isNotEmpty) 'userAgent': userAgent,
        if (origin != null && origin.isNotEmpty) 'origin': origin,
      });
    } on PlatformException {
      // ignore — player errors surface via event stream
    }
  }

  void _bumpControls() {
    setState(() => _showControls = true);
    _hideTimer?.cancel();
    _hideTimer = Timer(const Duration(seconds: 4), () {
      if (mounted) setState(() => _showControls = false);
    });
  }

  bool _isTv = false;
  // Aparatchii token-refresh state (hls2.xyz streams).
  Timer? _aparatchiTimer;
  String? _aparatchiUrl;
  String _lastPlayed = '';

  Future<void> _enterFs() async {
    if (_isTv) return; // TV: no orientation/UI-mode games — TV is always landscape.
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    await SystemChrome.setPreferredOrientations(
        [DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
  }

  Future<void> _exitFs() async {
    if (_isTv) return; // Leaving the player must NOT snap the TV app to "phone" mode.
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  }

  Future<void> _toggleFs() async {
    if (_fullscreen) {
      await _exitFs();
    } else {
      await _enterFs();
    }
    if (mounted) setState(() => _fullscreen = !_fullscreen);
    _bumpControls();
  }

  void _pickQuality() {
    showModalBottomSheet(
      context: context,
      backgroundColor: AT.surface,
      shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
      builder: (_) => SafeArea(
        child: SingleChildScrollView(
          child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
                padding: EdgeInsets.all(14),
                child: Text('Quality',
                    style: TextStyle(
                        color: AT.text,
                        fontWeight: FontWeight.bold,
                        fontSize: 16))),
            ListTile(
              leading: Icon(Icons.auto_awesome,
                  color: _selGroup == null ? AT.accent : AT.textGhost),
              title: Text('AUTO',
                  style: TextStyle(
                      color: _selGroup == null ? AT.accent : AT.text)),
              onTap: () {
                setState(() {
                  _selGroup = null;
                  _selHeight = null;
                });
                Navigator.pop(context);
                // Clear any track override → back to ABR auto, no restart.
                _ch.invokeMethod('clearQualityOverride', {});
              },
            ),
            ..._qualities.map((q) => ListTile(
                  leading: Icon(Icons.hd,
                      color: _selGroup == q.group ? AT.accent : AT.textGhost),
                  title: Text('${q.height}p',
                      style: TextStyle(
                          color: _selGroup == q.group ? AT.accent : AT.text)),
                  subtitle: Text(
                      '${(q.bitrate / 1000000).toStringAsFixed(1)} Mbps',
                      style: const TextStyle(
                          color: AT.textGhost, fontSize: 12)),
                  onTap: () {
                    setState(() {
                      _selGroup = q.group >= 0 ? q.group : null;
                      _selHeight = q.height;
                    });
                    Navigator.pop(context);
                    if (q.renderer >= 0) {
                      // Track override (from Exo's own tracks): instant switch,
                      // no restart — works for single-host masters (Aparat,
                      // site JWT masters). Nothing to re-fetch, nothing to break.
                      _ch.invokeMethod('selectQuality', {
                        'renderer': q.renderer,
                        'group': q.group,
                        'track': q.track,
                      });
                    } else {
                      // Variant-only entry (no Exo track info): full restart on
                      // the picked variant's URL. Cross-host IPTV masters (each
                      // quality on a different server) need this — a track
                      // override freeze-frames there.
                      _ch.invokeMethod('selectVariant', {'height': q.height});
                    }
                  },
                )),
            const SizedBox(height: 8),
          ],
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    WakelockPlus.disable();
    _hideTimer?.cancel();
    _aparatchiTimer?.cancel();
    _ch.invokeMethod('stop');
    _exitFs();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final qualityLabel = _selHeight != null
        ? '${_selHeight}p'
        : 'AUTO';

    final topPanel = Positioned(
      top: 0,
      left: 0,
      right: 0,
      child: IgnorePointer(
        ignoring: !_showControls,
        child: AnimatedOpacity(
          opacity: _showControls ? 1 : 0,
          duration: const Duration(milliseconds: 200),
          child: Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Colors.black87, Colors.transparent],
              ),
            ),
            padding: const EdgeInsets.fromLTRB(8, 4, 8, 18),
            child: Column(children: [
              Row(children: [
                GestureDetector(
                  onTap: () => Navigator.pop(context),
                  child: Container(
                    padding: const EdgeInsets.all(6),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(8),
                      border: _tvRing(0)
                          ? Border.all(color: Colors.white, width: 2.5)
                          : null,
                    ),
                    child: const Icon(Icons.arrow_back,
                        color: Colors.white, size: 22),
                  ),
                ),
                Expanded(
                  child: Text(_labelOverride ?? widget.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                          color: Colors.white,
                          fontSize: 14,
                          fontWeight: FontWeight.w600)),
                ),
                // HD pill: always visible (My Satellite style). TV: ring
                // follows _panelIdx (0=back, 1=quality, 2=fit, 3=fullscreen).
                GestureDetector(
                  onTap: _pickQuality,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: AT.accent.withOpacity(0.35),
                      borderRadius: BorderRadius.circular(8),
                      border: _tvRing(1)
                          ? Border.all(color: Colors.white, width: 2.5)
                          : null,
                    ),
                    child: Text(qualityLabel,
                        style: const TextStyle(
                            color: AT.accentLight,
                            fontSize: 12,
                            fontWeight: FontWeight.bold)),
                  ),
                ),
                GestureDetector(
                  onTap: () =>
                      setState(() => _aspectMode = (_aspectMode + 1) % 4),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.12),
                      borderRadius: BorderRadius.circular(8),
                      border: _tvRing(2)
                          ? Border.all(color: Colors.white, width: 2.5)
                          : null,
                    ),
                    child: Text(
                        ['FIT', 'STR', 'CROP', 'NORM'][_aspectMode],
                        style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                            fontWeight: FontWeight.bold)),
                  ),
                ),
                GestureDetector(
                  onTap: _toggleFs,
                  child: Container(
                    padding: const EdgeInsets.all(5),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(8),
                      border: _tvRing(3)
                          ? Border.all(color: Colors.white, width: 2.5)
                          : null,
                    ),
                    child: Icon(
                        _fullscreen
                            ? Icons.fullscreen_exit
                            : Icons.fullscreen,
                        color: Colors.white,
                        size: 24),
                  ),
                ),
              ]),
              // Server switch pills (Main / Persian / ...): switch source
              // without leaving the player.
              if (_streams.length > 1)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (var i = 0; i < _streams.length; i++)
                          Padding(
                            padding:
                                const EdgeInsets.symmetric(horizontal: 4),
                            child: GestureDetector(
                              onTap: () {
                                setState(() {
                                  _streamIndex = i;
                                  _selGroup = null;
                                  _buffering = true;
                                });
                                _play();
                              },
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 12, vertical: 6),
                                decoration: BoxDecoration(
                                  color: i == _streamIndex
                                      ? AT.accent
                                      : Colors.white24,
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: Text(_streams[i].label,
                                    style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 12,
                                        fontWeight: FontWeight.bold)),
                              ),
                            ),
                          ),
                      ]),
                ),
              if (_isTv)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    'OK: منو  |  ←→: انتخاب دکمه  |  ↑↓: تعویض کانال  |  Back: خروج',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                        color: Colors.white.withOpacity(0.75),
                        fontSize: 11),
                  ),
                ),
            ]),
          ),
        ),
      ),
    );

    final errorBadge = (_error != null && !_buffering)
        ? Positioned(
            bottom: 40,
            left: 0,
            right: 0,
            child: Center(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(
                    color: Colors.black87, borderRadius: BorderRadius.circular(10)),
                child: Text('Playback error: $_error',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.redAccent, fontSize: 12)),
              ),
            ),
          )
        : const SizedBox.shrink();

    final bufferingBadge = _buffering
        ? const Positioned(
            bottom: 10,
            left: 0,
            right: 0,
            child: Center(
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(
                        color: AT.accent, strokeWidth: 2)),
                SizedBox(width: 6),
                Text('Buffering…',
                    style: TextStyle(color: Colors.white70, fontSize: 11)),
              ]),
            ),
          )
        : const SizedBox.shrink();

    // ONE structural tree for portrait AND fullscreen (rotation-safe fix).
    final mq = MediaQuery.of(context);
    final Size videoBox;
    if (_fullscreen) {
      videoBox = Size(mq.size.width, mq.size.height);
    } else {
      videoBox = Size(mq.size.width, mq.size.width * 9 / 16);
    }
    final videoArea = Expanded(
        child: Center(
            child: SizedBox(
                width: videoBox.width,
                height: videoBox.height,
                child: Container(
                    color: Colors.black,
                    child: RepaintBoundary(
                        child: _videoStack(
                            topPanel, bufferingBadge, errorBadge: errorBadge))))));

    return Scaffold(
      backgroundColor: Colors.black,
      body: Column(children: [videoArea]),
    );
  }

  Widget _vodBar() {
    String fmt(int ms) {
      final d = Duration(milliseconds: ms);
      final m = d.inMinutes.remainder(60).toString().padLeft(2, '0');
      final sec = d.inSeconds.remainder(60).toString().padLeft(2, '0');
      final h = d.inHours;
      return h > 0 ? '$h:$m:$sec' : '$m:$sec';
    }
    return Positioned(
      left: 0, right: 0, bottom: 0,
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
        decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter,
              colors: [Colors.black87, Colors.transparent])),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          SliderTheme(
            data: SliderTheme.of(context).copyWith(
              trackHeight: 3,
              thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 6),
              overlayShape: const RoundSliderOverlayShape(overlayRadius: 12),
            ),
            child: Slider(
              value: _vodPos.clamp(0, _vodDur > 0 ? _vodDur : 1).toDouble(),
              max: (_vodDur > 0 ? _vodDur : 1).toDouble(),
              onChanged: (v) {
                _ch.invokeMethod('seekTo', {'ms': v});
                setState(() => _vodPos = v.toInt());
              },
            ),
          ),
          Row(children: [
            IconButton(
              icon: Icon(_vodPlaying ? Icons.pause_circle_filled : Icons.play_circle_fill,
                  color: Colors.white, size: 32),
              onPressed: () => _ch.invokeMethod(_vodPlaying ? 'pause' : 'resume'),
            ),
            IconButton(icon: const Icon(Icons.replay_10, color: Colors.white, size: 26),
                onPressed: () => _ch.invokeMethod('seekBy', {'deltaMs': -10000})),
            IconButton(icon: const Icon(Icons.forward_10, color: Colors.white, size: 26),
                onPressed: () => _ch.invokeMethod('seekBy', {'deltaMs': 10000})),
            Text('${fmt(_vodPos)} / ${fmt(_vodDur)}',
                style: const TextStyle(color: Colors.white70, fontSize: 12)),
            const Spacer(),
            PopupMenuButton<double>(
              color: AT.surface,
              icon: const Icon(Icons.speed, color: Colors.white70, size: 22),
              onSelected: (v) => _ch.invokeMethod('setSpeed', {'speed': v}),
              itemBuilder: (_) => [
                for (final v in [0.5, 0.75, 1.0, 1.25, 1.5, 2.0])
                  PopupMenuItem(value: v, child: Text('$v×', style: const TextStyle(color: AT.text))),
              ],
            ),
          ]),
        ]),
      ),
    );
  }

  Widget _videoStack(Widget topPanel, Widget bufferingBadge,
      {Widget? errorBadge}) {
    final mq = MediaQuery.of(context);
    final raw = _textureId != null
        ? Texture(textureId: _textureId!)
        : Center(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const CircularProgressIndicator(color: AT.accent),
              if (_error != null) ...[
                const SizedBox(height: 14),
                Text('$_error', textAlign: TextAlign.center,
                    style: const TextStyle(color: AT.textDim, fontSize: 12)),
              ],
            ]),
          );
    // Mode 0 Fit: texture letterboxed (default behavior of stretched Texture
    // inside our fixed box = we let it fill the box, so Fit/Stretch differ by
    // how the native texture is scaled — Texture always fills its box, so we
    // emulate modes by resizing the box around the Texture).
    final Widget video;
    if (_aspectMode == 0) {
      // Fit: whole frame visible, no distortion (letterbox if needed)
      video = ClipRect(
          child: Center(child: AspectRatio(aspectRatio: _videoAR, child: raw)));
    } else if (_aspectMode == 1) {
      // Stretch: fill the whole box (may distort)
      video = raw;
    } else if (_aspectMode == 2) {
      // CROP: keep real proportions, crop overflow (cover)
      video = ClipRect(
          child: FittedBox(
              fit: BoxFit.cover,
              alignment: Alignment.center,
              child: SizedBox(
                  width: mq.size.width,
                  height: mq.size.width / _videoAR,
                  child: raw)));
    } else {
      // NORM: native resolution 1:1 pixels, no scaling (center-cropped if larger)
      video = ClipRect(
          child: Center(
              child: SizedBox(
                  width: _videoW?.toDouble(),
                  height: _videoH?.toDouble(),
                  child: raw)));
    }

    return Focus(
      autofocus: true,
      onKeyEvent: (node, ev) {
        if (ev is! KeyDownEvent) return KeyEventResult.ignored;
        final k = ev.logicalKey;
        if (k == LogicalKeyboardKey.arrowUp && _hasChList) {
          _switchChannel(-1);
          _bumpControls();
          return KeyEventResult.handled;
        }
        if (k == LogicalKeyboardKey.arrowDown && _hasChList) {
          _switchChannel(1);
          _bumpControls();
          return KeyEventResult.handled;
        }
        if (k == LogicalKeyboardKey.arrowRight ||
            k == LogicalKeyboardKey.arrowLeft) {
          if (_panelFocus) {
            // Move the TV cursor across the top-panel buttons.
            _panelMove(k == LogicalKeyboardKey.arrowRight ? 1 : -1);
            return KeyEventResult.handled;
          }
          if (_streams.length > 1) {
            final dir = k == LogicalKeyboardKey.arrowRight ? 1 : -1;
            setState(() {
              _streamIndex = (_streamIndex + dir + _streams.length) % _streams.length;
              _selGroup = null;
              _buffering = true;
            });
            _play();
            return KeyEventResult.handled;
          }
          return KeyEventResult.ignored;
        }
        if (k == LogicalKeyboardKey.select ||
            k == LogicalKeyboardKey.enter ||
            k == LogicalKeyboardKey.gameButtonA) {
          if (_showControls && _panelFocus) {
            _panelActivate(); // OK on a highlighted panel button = action
          } else if (_showControls && !_panelFocus) {
            setState(() { _panelFocus = true; _panelIdx = 1; });
            _bumpControls();
          } else {
            _bumpControls(); // OK: show panel
          }
          return KeyEventResult.handled;
        }
        if (k == LogicalKeyboardKey.escape || k == LogicalKeyboardKey.goBack) {
          if (_panelFocus) {
            setState(() => _panelFocus = false);
            return KeyEventResult.handled;
          }
          return KeyEventResult.ignored; // Back (handled by WillPop/modal) exits player
        }
        return KeyEventResult.ignored;
      },
      child: GestureDetector(
      behavior: HitTestBehavior.translucent,
      onTap: _bumpControls,
      onDoubleTap: _toggleFs,
      child: Stack(children: [
        Positioned.fill(child: video),
        topPanel,
        bufferingBadge,
        if (errorBadge != null) errorBadge,
        if (_showControls && _vodDur > 0) _vodBar(),
      ]),
      ),
    );
  }
}
