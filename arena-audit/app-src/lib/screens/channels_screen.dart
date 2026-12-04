import 'dart:io' show Platform;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../api.dart';
import 'ad_preroll_screen.dart';
import '../i18n.dart';
import '../theme.dart';
import 'hls_player_screen.dart';
import 'favorites_store.dart';

/// Channels: first a category grid (tiles), then tapping a category lists
/// that category's channels; tapping a channel plays its HLS.
class ChannelsScreen extends StatefulWidget {
  final List<AppChannel> channels;
  final AppLocale locale;
  const ChannelsScreen({super.key, required this.channels, required this.locale});
  @override
  State<ChannelsScreen> createState() => _ChannelsScreenState();
}

class _ChannelsScreenState extends State<ChannelsScreen> {
  static const favCat = '__fav__';
  String? _openCategory;
  Set<String> _favs = {};
  bool get _isWindows => Platform.isWindows;


  @override
  void initState() {
    super.initState();
    FavoritesStore.load().then((s) { if (mounted) setState(() => _favs = s); });
  }

  void _toggleFav(String id) async {
    final set = Set<String>.from(_favs);
    set.contains(id) ? set.remove(id) : set.add(id);
    setState(() => _favs = set);
    await FavoritesStore.save(set);
  }

  String _catLabel(String cat) => cat == favCat
        ? switch (widget.locale.code) {
            'fa' => 'علاقه‌مندی',
            'ar' => 'المفضلة',
            _ => 'Favourites',
          }
        : switch (widget.locale.code) {
        'fa' => switch (cat) {
            'sport' || 'sports' => 'ورزشی',
            'news' => 'خبری',
            'movies' => 'فیلم و سینما',
            'series' => 'سریال',
            'music' => 'موزیک',
            'adult' => 'بزرگسال',
            'other' => 'سایر',
            _ => cat,
          },
        'ar' => switch (cat) {
            'sport' || 'sports' => 'رياضة',
            'news' => 'أخبار',
            'movies' => 'أفلام',
            'series' => 'مسلسلات',
            'music' => 'موسيقى',
            'adult' => 'للبالغين',
            'other' => 'أخرى',
            _ => cat,
          },
        _ => switch (cat) {
            'sport' || 'sports' => 'Sport',
            'news' => 'News',
            'movies' => 'Movies',
            'series' => 'Series',
            'music' => 'Music',
            'adult' => 'Adult',
            'other' => 'Other',
            _ => cat,
          },
      };

  IconData _catIcon(String cat) => cat == favCat
        ? Icons.favorite
        : switch (cat) {
        'sport' || 'sports' => Icons.sports_soccer,
        'news' => Icons.newspaper,
        'movies' => Icons.movie,
        'series' => Icons.tv,
        'music' => Icons.music_note,
        'adult' => Icons.warning_amber_rounded,
        _ => Icons.live_tv,
      };

  // ── Windows: compact "apple-sized" square tiles ──────────────────────
  Widget _channelGrid(List<AppChannel> list) {
    return GridView.builder(
      padding: const EdgeInsets.all(12),
      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
          maxCrossAxisExtent: 132, childAspectRatio: 0.92,
          crossAxisSpacing: 10, mainAxisSpacing: 10),
      itemCount: list.length,
      itemBuilder: (_, i) {
        final c = list[i];
        final playable = c.isPlayable;
        return Focus(
          autofocus: i == 0,
          onKeyEvent: (node, ev) {
            if (ev is KeyDownEvent &&
                (ev.logicalKey == LogicalKeyboardKey.select ||
                 ev.logicalKey == LogicalKeyboardKey.enter ||
                 ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
              if (playable) _openSheet(context, c, siblings: list);
              return KeyEventResult.handled;
            }
            return KeyEventResult.ignored;
          },
          child: Builder(builder: (ctx) {
          final focused = Focus.of(ctx).hasFocus;
          final fav = _favs.contains(c.id);
          return InkWell(
            focusColor: Colors.white24,
            borderRadius: BorderRadius.circular(14),
            onTap: playable ? () => _openSheet(context, c, siblings: list) : null,
            child: Container(
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft, end: Alignment.bottomRight,
                  colors: [AT.card, AT.surface]),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                    color: focused ? Colors.white : (playable ? AT.accent.withOpacity(0.15) : AT.cardBorder),
                    width: focused ? 2.5 : 1),
              ),
              padding: const EdgeInsets.all(8),
              child: Column(
                children: [
                  Expanded(
                    child: Center(
                      child: (c.logo != null && c.logo!.isNotEmpty)
                          ? CachedNetworkImage(imageUrl: Api.imageUrl(c.logo), fit: BoxFit.contain,
                              errorWidget: (_, __, ___) => const Icon(Icons.live_tv, color: AT.accentLight, size: 26))
                          : const Icon(Icons.live_tv, color: AT.accentLight, size: 26),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(c.name,
                      maxLines: 1, overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AT.text, fontSize: 11.5, fontWeight: FontWeight.w600)),
                ],
              ),
            ),
          );
          }),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final cats = <String>[favCat, ...(widget.channels.map((c) => c.category).toSet().toList()..sort())];
    return _openCategory == null
        ? _categoryGrid(cats)
        : _openCategory == favCat
            ? _channelList(widget.channels
                .where((c) => _favs.contains(c.id)).toList(), isFav: true)
            : _channelList(
                widget.channels.where((c) => c.category == _openCategory).toList());
  }

  // ── Level 1: BIG full-width category tiles (2 per row) ───────────────
  Widget _categoryGrid(List<String> cats) {
    return GridView.builder(
      padding: const EdgeInsets.all(12),
      gridDelegate: _isWindows
          ? const SliverGridDelegateWithMaxCrossAxisExtent(
              maxCrossAxisExtent: 132, childAspectRatio: 0.92,
              crossAxisSpacing: 10, mainAxisSpacing: 10)
          : const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2, childAspectRatio: 1.5, crossAxisSpacing: 12, mainAxisSpacing: 12),
      itemCount: cats.length,
      itemBuilder: (_, i) {
        final c = cats[i];
        final count = c == favCat
            ? widget.channels.where((x) => _favs.contains(x.id)).length
            : widget.channels.where((x) => x.category == c).length;
        return Focus(
          onKeyEvent: (node, ev) {
            if (ev is KeyDownEvent &&
                (ev.logicalKey == LogicalKeyboardKey.select ||
                 ev.logicalKey == LogicalKeyboardKey.enter ||
                 ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
              setState(() => _openCategory = c);
              return KeyEventResult.handled;
            }
            return KeyEventResult.ignored;
          },
          child: Builder(builder: (ctx) {
          final focused = Focus.of(ctx).hasFocus;
          return InkWell(
          focusColor: Colors.white24,
          borderRadius: BorderRadius.circular(18),
          onTap: () => setState(() => _openCategory = c),
          child: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [AT.card, AT.surface],
              ),
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                  color: focused ? Colors.white : AT.accent.withOpacity(0.18),
                  width: focused ? 2.5 : 1),
              boxShadow: [
                BoxShadow(color: AT.accentDark.withOpacity(0.15), blurRadius: 18, spreadRadius: -8),
              ],
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: c == favCat ? AT.liveRed.withOpacity(0.12) : AT.accent.withOpacity(0.12),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(_catIcon(c),
                      color: c == favCat ? AT.liveRed : AT.accentLight, size: 30),
                ),
                const SizedBox(height: 10),
                Text(_catLabel(c),
                    maxLines: 1, overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: AT.text, fontWeight: FontWeight.bold, fontSize: 15)),
                const SizedBox(height: 3),
                Text('$count channels',
                    style: const TextStyle(color: AT.textFaint, fontSize: 11)),
              ],
            ),
          ),
        );
          }),
        );
      },
    );
  }

  // ── Level 2: channels of the chosen category ─────────────────────────
  Widget _channelList(List<AppChannel> list, {bool isFav = false}) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(8, 8, 12, 4),
          child: Row(
            children: [
              IconButton(
                autofocus: true,
                focusColor: Colors.white24,
                icon: const Icon(Icons.arrow_back, color: AT.textDim),
                onPressed: () => setState(() => _openCategory = null),
              ),
              Text(_catLabel(_openCategory!),
                  style: const TextStyle(
                      color: AT.text, fontSize: 16, fontWeight: FontWeight.bold)),
            ],
          ),
        ),
        Expanded(
          child: _isWindows ? _channelGrid(list) : ListView.separated(
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 12),
            itemCount: list.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (_, i) {
              final c = list[i];
              final playable = c.isPlayable;
              // Windows-details-style rows: one full-width strip per channel —
              // logo left, name + description middle, play affordance right.
              return Focus(
                autofocus: i == 0,
                onKeyEvent: (node, ev) {
                  if (ev is KeyDownEvent &&
                      (ev.logicalKey == LogicalKeyboardKey.select ||
                       ev.logicalKey == LogicalKeyboardKey.enter ||
                       ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
                    if (playable) _openSheet(context, c, siblings: list);
                    return KeyEventResult.handled;
                  }
                  return KeyEventResult.ignored;
                },
                child: Builder(builder: (ctx) {
                final focused = Focus.of(ctx).hasFocus;
                return InkWell(
                focusColor: Colors.white24,
                borderRadius: BorderRadius.circular(14),
                onTap: playable ? () => _openSheet(context, c, siblings: list) : null,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.centerLeft,
                      end: Alignment.centerRight,
                      colors: [AT.card, AT.surface],
                    ),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                        color: focused ? Colors.white : (playable ? AT.accent.withOpacity(0.15) : AT.cardBorder),
                        width: focused ? 2.5 : 1),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 48, height: 48,
                        padding: const EdgeInsets.all(5),
                        decoration: BoxDecoration(
                          color: AT.bg,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: AT.cardBorder),
                        ),
                        child: (c.logo != null && c.logo!.isNotEmpty)
                            ? CachedNetworkImage(imageUrl: Api.imageUrl(c.logo), fit: BoxFit.contain)
                            : const Icon(Icons.live_tv, color: AT.accentLight, size: 24),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(c.name,
                                maxLines: 1, overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: AT.text, fontSize: 14.5, fontWeight: FontWeight.w600)),
                            if (c.description != null && c.description!.isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(c.description!,
                                  maxLines: 1, overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(color: AT.textFaint, fontSize: 12)),
                            ],
                          ],
                        ),
                      ),
                      // TV: the heart is its own focus stop — D-pad Right from
                      // the row reaches it, Select toggles it (the row's own
                      // Select = play). The heart ALSO reds up instantly via
                      // setState in _toggleFav.
                      Focus(
                        onKeyEvent: (node, ev) {
                          if (ev is KeyDownEvent &&
                              (ev.logicalKey == LogicalKeyboardKey.select ||
                               ev.logicalKey == LogicalKeyboardKey.enter ||
                               ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
                            _toggleFav(c.id);
                            return KeyEventResult.handled;
                          }
                          return KeyEventResult.ignored;
                        },
                        child: Builder(builder: (hctx) {
                          final hf = Focus.of(hctx).hasFocus;
                          return GestureDetector(
                            onTap: () => _toggleFav(c.id),
                            child: Container(
                              padding: const EdgeInsets.all(5),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(8),
                                // Focused-but-empty heart also gets a clear
                                // ring, so remote users see WHERE they are.
                                border: Border.all(
                                    color: hf
                                        ? (_favs.contains(c.id) ? AT.liveRed : Colors.white)
                                        : Colors.transparent,
                                    width: 2),
                              ),
                              child: Icon(
                                _favs.contains(c.id) ? Icons.favorite : Icons.favorite_border,
                                color: _favs.contains(c.id) ? AT.liveRed : AT.textGhost,
                                size: 20,
                              ),
                            ),
                          );
                        }),
                      ),
                      const SizedBox(width: 6),
                      playable
                          ? const Icon(Icons.play_circle_fill, color: AT.accent, size: 26)
                          : const Icon(Icons.lock_outline, color: AT.textGhost, size: 20),
                    ],
                  ),
                ),
                );
                }),
              );
            },
          ),
        ),
      ],
    );
  }

  Future<void> _openSheet(BuildContext context, AppChannel c,
      {List<AppChannel>? siblings}) async {
    // Fast path: resolve ONLY the tapped channel before the sheet shows —
    // resolving every sibling (a 10s-timeout request each) made the sheet
    // appear very late. Siblings resolve lazily in the player on switch.
    final src = (siblings ?? const <AppChannel>[]).where((x) => x.hls != null);
    final chList = src
        .map((e) => (
              label: e.name,
              url: e.hls!,
              referer: (e.referer ?? e.origin) as String?,
              userAgent: e.userAgent as String?,
              origin: e.origin as String?,
            ))
        .toList();
    final playUrl = await Api.resolveStream(c.hls ?? '');
    // chList entries are raw (unresolved) — match by name instead of url.
    var initIdx = chList.indexWhere((x) => x.label == c.name);
    if (initIdx < 0) initIdx = 0;
    showModalBottomSheet<void>(
        context: context,
        backgroundColor: AT.card,
        shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
        builder: (_) => _ChannelSheet(
            channel: c, locale: widget.locale,
            onPlay: () => AdLauncher.play(context, 'channel', () => HlsPlayerScreen(
                    url: playUrl, label: c.name,
                    referer: c.referer ?? c.origin,
                    userAgent: c.userAgent,
                    subtitleInfo: c.description,
                    channelList: chList.length > 1 ? chList : null,
                    initialChannel: initIdx < 0 ? 0 : initIdx))));
  }
}

/// Bottom sheet on channel tap: logo + name + description + Play button.
class _ChannelSheet extends StatelessWidget {
  final AppChannel channel;
  final AppLocale locale;
  final VoidCallback onPlay;
  const _ChannelSheet({required this.channel, required this.locale, required this.onPlay});

  @override
  Widget build(BuildContext context) {
    final s = S(locale.code);
    return Directionality(
      textDirection: locale.rtl ? TextDirection.rtl : TextDirection.ltr,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              Container(
                width: 52, height: 52,
                decoration: BoxDecoration(
                  color: AT.bg, borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AT.cardBorder)),
                padding: const EdgeInsets.all(6),
                child: (channel.logo != null && channel.logo!.isNotEmpty)
                    ? CachedNetworkImage(imageUrl: Api.imageUrl(channel.logo), fit: BoxFit.contain)
                    : const Icon(Icons.live_tv, color: AT.accentLight, size: 30),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(channel.name,
                      maxLines: 1, overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: AT.text, fontSize: 16, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 2),
                  Text(channel.category.toUpperCase(),
                      style: const TextStyle(color: AT.textFaint, fontSize: 11, letterSpacing: 1)),
                ]),
              ),
            ]),
            if (channel.description != null && channel.description!.isNotEmpty) ...[
              const SizedBox(height: 14),
              Text(channel.description!,
                  style: const TextStyle(color: AT.textDim, fontSize: 13.5, height: 1.6)),
            ],
            const SizedBox(height: 18),
            SizedBox(
              width: double.infinity,
              child: Focus(
                autofocus: true,
                onKeyEvent: (node, ev) {
                  if (ev is KeyDownEvent &&
                      (ev.logicalKey == LogicalKeyboardKey.select ||
                       ev.logicalKey == LogicalKeyboardKey.enter ||
                       ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
                    Navigator.of(context).pop();
                    onPlay();
                    return KeyEventResult.handled;
                  }
                  return KeyEventResult.ignored;
                },
                child: Builder(builder: (bctx) {
                  final bf = Focus.of(bctx).hasFocus;
                  return ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AT.accent,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      side: bf ? BorderSide(color: Colors.white, width: 2.5) : null,
                    ),
                    onPressed: () { Navigator.of(context).pop(); onPlay(); },
                    icon: const Icon(Icons.play_circle_fill),
                    label: Text(s.t('watch_now'), style: const TextStyle(fontWeight: FontWeight.bold)),
                  );
                }),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
