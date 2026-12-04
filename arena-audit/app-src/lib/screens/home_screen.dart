import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../i18n.dart';
import '../theme.dart';
import 'match_detail_screen.dart';
import 'channels_screen.dart';
import 'vod_screen.dart';
import 'settings_screen.dart';
import 'channel_tiles.dart';
import 'archive_screen.dart';
import 'settings_store.dart';
import '../tv_flag.dart';
import 'matches_slider.dart';

class HomeScreen extends StatefulWidget {
  final AppLocale locale;
  final ValueChanged<AppLocale> onLocaleChanged;
  const HomeScreen({super.key, required this.locale, required this.onLocaleChanged});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with SingleTickerProviderStateMixin {
  late TabController _tab;
  Feed? _feed;
  String? _error;
  bool _loading = true;
  late AppLocale _locale = widget.locale;
  bool _isTv = false;
  late S s = S(widget.locale.code);

  @override
  void initState() {
    super.initState();
    TvFlag.get().then((v) { if (mounted) setState(() => _isTv = v); });
    _tab = TabController(length: 5, vsync: this);
    _tab.addListener(() { if (mounted) setState(() {}); });
    _load();
  }

  Future<void> _load() async {
    // Cache-first: paint instantly from the on-device snapshot (no spinner on
    // repeat launches), then silently refresh from the network.
    final cached = await Api.cachedFeed();
    if (cached != null && mounted) {
      setState(() { _feed = cached; _loading = false; _error = null; });
      Api.warmImages(cached);
    }
    if (cached != null) {
      // Background refresh — no spinner, UI just updates if anything changed.
      try {
        final fresh = await Api.feed();
        if (!mounted) return;
        setState(() { _feed = fresh; _loading = false; _error = null; });
        Api.warmImages(fresh);
      } catch (_) {/* cache stays on screen — offline-friendly */}
      return;
    }
    // First launch (no cache): normal blocking load with spinner.
    setState(() { _loading = true; _error = null; });
    try {
      final f = await Api.feed();
      if (!mounted) return;
      setState(() { _feed = f; _loading = false; });
      Api.warmImages(f);
    } catch (e) {
      if (!mounted) return;
      setState(() { _error = e.toString(); _loading = false; });
    }
  }

  void _applyLocale(AppLocale l) {
    SettingsStore.saveLocale(l);
    setState(() { _locale = l; s = S(l.code); });
    widget.onLocaleChanged(l);
  }

  String _fmtTime(String iso) {
    try {
      final t = DateTime.parse(iso).toLocal();
      return '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
    } catch (_) {
      return '';
    }
  }

  Color _statusColor(String st) => switch (st) {
        'live' => AT.liveRed,
        'finished' => Colors.grey,
        _ => AT.ok,
      };

  String _statusText(String st) => switch (st) {
        'live' => s.t('live'),
        'finished' => s.t('ft'),
        _ => s.t('soon'),
      };

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: _locale.rtl ? TextDirection.rtl : TextDirection.ltr,
      child: Scaffold(
        // Subtle top-left glow — the app's signature look.
        body: Container(
          decoration: const BoxDecoration(
            gradient: RadialGradient(
              center: Alignment(-0.8, -1.2),
              radius: 1.4,
              colors: [Color(0xFF1B1430), AT.bg],
              stops: [0.0, 0.55],
            ),
          ),
          child: SafeArea(
            bottom: false,
            child: Column(
              children: [
                // ── Custom header: ARENA LIVE wordmark + refresh ──
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
                  child: Row(
                    children: [
                      Container(
                        width: 38, height: 38,
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                              begin: Alignment.topLeft, end: Alignment.bottomRight,
                              colors: [AT.accentLight, AT.accentDark]),
                          borderRadius: BorderRadius.circular(11),
                          boxShadow: [BoxShadow(
                              color: AT.accentDark.withOpacity(0.35),
                              blurRadius: 16, spreadRadius: -4)],
                        ),
                        child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 26),
                      ),
                      const SizedBox(width: 10),
                      RichText(
                        text: const TextSpan(children: [
                          TextSpan(text: 'ARENA', style: TextStyle(
                              color: AT.text, fontSize: 19, fontWeight: FontWeight.w900, letterSpacing: 2)),
                          TextSpan(text: 'LIVE', style: TextStyle(
                              color: AT.accentLight, fontSize: 19, fontWeight: FontWeight.w900, letterSpacing: 2)),
                        ]),
                      ),
                      const Spacer(),
                      IconButton(
                          onPressed: () => showModalBottomSheet<void>(
                              context: context,
                              isScrollControlled: true,
                              backgroundColor: AT.bg,
                              shape: const RoundedRectangleBorder(
                                  borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
                              builder: (_) => SizedBox(
                                  height: MediaQuery.of(context).size.height * 0.8,
                                  child: ChannelSearch(
                                      channels: _feed?.channels ?? const [], locale: _locale))),
                          icon: const Icon(Icons.search, color: AT.textDim)),
                      IconButton(
                          onPressed: _loading ? null : _load,
                          icon: const Icon(Icons.refresh, color: AT.textDim)),
                    ],
                  ),
                ),
                if (_isTv) _tvTopNav(),
                Expanded(
                  child: _loading
                      ? Center(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const CircularProgressIndicator(color: AT.accent),
                              const SizedBox(height: 12),
                              Text(s.t('loading'), style: const TextStyle(color: AT.textFaint)),
                            ],
                          ),
                        )
                      : _error != null
                          ? Center(
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  const Icon(Icons.wifi_off, size: 48, color: Colors.white24),
                                  const SizedBox(height: 12),
                                  Text(s.t('connection_error'), style: const TextStyle(color: AT.textDim)),
                                  const SizedBox(height: 16),
                                  ElevatedButton(onPressed: _load, child: Text(s.t('retry'))),
                                ],
                              ),
                            )
                          : TabBarView(
                              controller: _tab,
                              children: [
                                _matchesList(),
                                ArchiveScreen(locale: _locale),
                                ChannelsScreen(channels: _feed?.channels ?? [], locale: _locale),
                                VodScreen(locale: _locale),
                                SettingsScreen(locale: _locale, onLocaleChanged: _applyLocale),
                              ],
                            ),
                ),
              ],
            ),
          ),
        ),
        // TV: the nav sits at the TOP (thumb doesn't exist on a remote);
        // phone: bottom navigation bar (NBA-app style).
        bottomNavigationBar: _isTv ? null : Container(
          decoration: BoxDecoration(
            color: AT.surface.withOpacity(0.96),
            border: Border(top: BorderSide(color: AT.cardBorder)),
            boxShadow: [BoxShadow(color: Colors.black.withOpacity(0.4), blurRadius: 18, spreadRadius: -6)],
          ),
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
              child: Row(
                children: [
                  _navItem(0, Icons.sports_soccer_outlined, s.t('matches')),
                  _navItem(1, Icons.history_rounded, s.t('archive')),
                  _navItem(2, Icons.live_tv_outlined, s.t('channels')),
                  _navItem(3, Icons.movie_creation_outlined, s.t('vod')),
                  _navItem(4, Icons.settings_outlined, s.t('settings')),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// TV top navigation: same items as the bottom bar, rendered under the
  /// header so the remote user reaches it with a single Up press.
  Widget _tvTopNav() {
    return Container(
      decoration: BoxDecoration(
        color: AT.surface.withOpacity(0.96),
        border: Border(bottom: BorderSide(color: AT.cardBorder)),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
        child: Row(
          children: [
            _navItem(0, Icons.sports_soccer_outlined, s.t('matches')),
            _navItem(1, Icons.history_rounded, s.t('archive')),
            _navItem(2, Icons.live_tv_outlined, s.t('channels')),
            _navItem(3, Icons.movie_creation_outlined, s.t('vod')),
            _navItem(4, Icons.settings_outlined, s.t('settings')),
          ],
        ),
      ),
    );
  }

  /// Bottom nav item: icon on a pill that fills with the purple gradient
  /// when selected + label underneath.
  Widget _navItem(int index, IconData icon, String label) {
    final sel = _tab.index == index;
    return Expanded(
      child: Focus(
        onKeyEvent: (node, ev) {
          if (ev is KeyDownEvent &&
              (ev.logicalKey == LogicalKeyboardKey.select ||
               ev.logicalKey == LogicalKeyboardKey.enter ||
               ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
            _tab.animateTo(index);
            setState(() {});
            return KeyEventResult.handled;
          }
          return KeyEventResult.ignored;
        },
        child: Builder(builder: (ctx) {
          final focused = Focus.of(ctx).hasFocus;
          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () { _tab.animateTo(index); setState(() {}); },
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 8),
                  decoration: BoxDecoration(
                    gradient: sel
                        ? const LinearGradient(colors: [AT.accent, AT.accentDark])
                        : null,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                        color: focused ? Colors.white : Colors.transparent,
                        width: 2),
                    boxShadow: sel
                        ? [BoxShadow(color: AT.accentDark.withOpacity(0.4), blurRadius: 12, spreadRadius: -3)]
                        : null,
                  ),
                  child: Icon(icon, size: 22,
                      color: sel || focused ? Colors.white : AT.textFaint),
                ),
              ],
            ),
          );
        }),
      ),
    );
  }

  Widget _matchesList() {
    final matches = _feed?.matches ?? [];
    if (matches.isEmpty) {
      // End of day: keep the promo banner visible above the empty state.
      return RefreshIndicator(
        color: AT.accent,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 20),
          children: [
            MatchesSlider(banners: _feed?.banners ?? const [], locale: _locale),
            const SizedBox(height: 24),
            Center(child: Text(s.t('no_matches'), style: const TextStyle(color: AT.textFaint))),
          ],
        ),
      );
    }
    return RefreshIndicator(
      color: AT.accent,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(12, 4, 12, 20),
        children: [
          MatchesSlider(banners: _feed?.banners ?? const [], locale: _locale),
          const SizedBox(height: 12),
          ...matches.map((m) => Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: _matchCard(m),
          )),
        ],
      ),
    );
  }

  /// Signature match card: purple-tinted gradient when LIVE, status rail,
  /// rounded LIVE/SOON chip on the right.
  Widget _matchCard(AppMatch m) {
    final live = m.isLive;
    return Focus(
      onKeyEvent: (node, ev) {
        if (ev is KeyDownEvent &&
            (ev.logicalKey == LogicalKeyboardKey.select ||
             ev.logicalKey == LogicalKeyboardKey.enter ||
             ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
          Navigator.push(context, MaterialPageRoute(
              builder: (_) => MatchDetailScreen(
                  matchId: m.id, title: m.title, locale: _locale)));
          return KeyEventResult.handled;
        }
        return KeyEventResult.ignored;
      },
      child: Builder(builder: (ctx) {
        final focused = Focus.of(ctx).hasFocus;
        return Card(
      elevation: 0,
      color: Colors.transparent,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(
              color: focused ? Colors.white : Colors.transparent, width: 2)),
      child: InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: () => Navigator.push(context, MaterialPageRoute(
          builder: (_) => MatchDetailScreen(
              matchId: m.id, title: m.title, locale: _locale))),
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        decoration: BoxDecoration(
          gradient: live
              ? const LinearGradient(
                  begin: Alignment.centerLeft, end: Alignment.centerRight,
                  colors: [Color(0xFF241A3F), AT.card])
              : const LinearGradient(
                  begin: Alignment.centerLeft, end: Alignment.centerRight,
                  colors: [AT.card, AT.surface]),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: live ? AT.accent.withOpacity(0.3) : AT.cardBorder),
          boxShadow: live
              ? [BoxShadow(color: AT.accentDark.withOpacity(0.25), blurRadius: 18, spreadRadius: -6)]
              : null,
        ),
        child: Row(
          children: [
            Container(
              width: 4, height: 44,
              decoration: BoxDecoration(
                color: _statusColor(m.status),
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(m.title,
                      maxLines: 2, overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: AT.text, fontWeight: FontWeight.bold, fontSize: 14.5)),
                  const SizedBox(height: 3),
                  Text(
                    [m.competition, _fmtTime(m.kickoffAt)]
                        .where((x) => x != null && x.isNotEmpty)
                        .join('  •  '),
                    style: const TextStyle(color: AT.textFaint, fontSize: 12),
                  ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: _statusColor(m.status).withOpacity(0.15),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                if (live) ...[
                  const Icon(Icons.circle, color: AT.liveRed, size: 7),
                  const SizedBox(width: 4),
                ],
                Text(_statusText(m.status),
                    style: TextStyle(
                        color: _statusColor(m.status),
                        fontSize: 11, fontWeight: FontWeight.bold)),
              ]),
            ),
          ],
        ),
      ),
      ),
        );
      }),
    );
  }
}
