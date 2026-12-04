import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../api.dart';
import '../i18n.dart';
import '../theme.dart';
import 'favorites_store.dart';
import 'ad_preroll_screen.dart';
import 'hls_player_screen.dart';

/// Shared channel row with a favorite heart + optional play, used by
/// Popular, Mylist and category lists.
class ChannelTile extends StatefulWidget {
  final AppChannel channel;
  final AppLocale locale;
  final Set<String> favs;
  final VoidCallback onToggleFav;
  final bool showHeart;
  const ChannelTile({
    super.key,
    required this.channel,
    required this.locale,
    required this.favs,
    required this.onToggleFav,
    this.showHeart = true,
  });
  @override
  State<ChannelTile> createState() => _ChannelTileState();
}

class _ChannelTileState extends State<ChannelTile> {
  @override
  Widget build(BuildContext context) {
    final c = widget.channel;
    final fav = widget.favs.contains(c.id);
    final playable = c.isPlayable;
    return Focus(
      autofocus: true,
      onKeyEvent: (node, ev) {
        if (ev is KeyDownEvent &&
            (ev.logicalKey == LogicalKeyboardKey.select ||
             ev.logicalKey == LogicalKeyboardKey.enter ||
             ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
          if (playable) {
            Api.resolveStream(c.hls!).then((u) {
              if (!context.mounted) return;
              AdLauncher.play(context, 'channel', () => HlsPlayerScreen(
                  url: u, label: c.name, subtitleInfo: c.description));
            });
          }
          return KeyEventResult.handled;
        }
        return KeyEventResult.ignored;
      },
      child: Builder(builder: (ctx) {
      final focused = Focus.of(ctx).hasFocus;
      return InkWell(
      focusColor: Colors.white24,
      borderRadius: BorderRadius.circular(14),
      onTap: playable
          ? () => Api.resolveStream(c.hls!).then((u) {
              if (!context.mounted) return;
              AdLauncher.play(context, 'channel', () => HlsPlayerScreen(
                  url: u, label: c.name, subtitleInfo: c.description));
            })
          : null,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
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
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: (c.logo ?? '').isNotEmpty
                  ? CachedNetworkImage(imageUrl: Api.imageUrl(c.logo!), width: 44, height: 44,
                      fit: BoxFit.cover,
                      errorWidget: (_, __, ___) => _logoFallback())
                  : _logoFallback(),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(c.name,
                      maxLines: 1, overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          color: AT.text, fontWeight: FontWeight.w600, fontSize: 14)),
                  if ((c.description ?? '').isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(c.description!,
                        maxLines: 1, overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: AT.textFaint, fontSize: 11.5)),
                  ],
                ],
              ),
            ),
            if (widget.showHeart)
              // TV: heart is its own focus stop (D-pad Right from the row),
              // Select on it toggles. Wrapped in a Builder so the ring is
              // visible on the remote.
              Focus(
                onKeyEvent: (node, ev) {
                  if (ev is KeyDownEvent &&
                      (ev.logicalKey == LogicalKeyboardKey.select ||
                       ev.logicalKey == LogicalKeyboardKey.enter ||
                       ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
                    widget.onToggleFav();
                    return KeyEventResult.handled;
                  }
                  return KeyEventResult.ignored;
                },
                child: Builder(builder: (hctx) {
                  final hf = Focus.of(hctx).hasFocus;
                  return GestureDetector(
                    onTap: widget.onToggleFav,
                    child: Container(
                      padding: const EdgeInsets.all(5),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(
                            color: hf
                                ? (fav ? AT.liveRed : Colors.white)
                                : Colors.transparent,
                            width: 2),
                      ),
                      child: Icon(
                        fav ? Icons.favorite : Icons.favorite_border,
                        color: fav ? AT.liveRed : AT.textGhost,
                        size: 20,
                      ),
                    ),
                  );
                }),
              ),
            if (playable)
              const Icon(Icons.play_circle_fill, color: AT.accentLight, size: 26),
          ],
        ),
      ),
      );
      }),
    );
  }

  Widget _logoFallback() => Container(
        width: 44, height: 44,
        decoration: BoxDecoration(
          color: AT.accent.withOpacity(0.12),
          borderRadius: BorderRadius.circular(10),
        ),
        child: const Icon(Icons.live_tv, color: AT.accentLight, size: 22),
      );
}

/// Lightweight local search across channels (name + category).
class ChannelSearch extends StatefulWidget {
  final List<AppChannel> channels;
  final AppLocale locale;
  const ChannelSearch({super.key, required this.channels, required this.locale});
  @override
  State<ChannelSearch> createState() => _ChannelSearchState();
}

class _ChannelSearchState extends State<ChannelSearch> {
  String _q = '';
  Set<String> _favs = {};
  final _firstResultKey = GlobalKey();
  final _firstResultFocus = FocusNode();

  @override
  void dispose() {
    _firstResultFocus.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    FavoritesStore.load().then((s) { if (mounted) setState(() => _favs = s); });
  }

  void _toggle(String id) async {
    final s = Set<String>.from(_favs);
    s.contains(id) ? s.remove(id) : s.add(id);
    setState(() => _favs = s);
    await FavoritesStore.save(s);
  }

  @override
  Widget build(BuildContext context) {
    final q = _q.trim().toLowerCase();
    final results = q.isEmpty
        ? const <AppChannel>[]
        : widget.channels
            .where((c) =>
                c.name.toLowerCase().contains(q) ||
                c.category.toLowerCase().contains(q))
            .toList();
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
          child: TextField(
            autofocus: true,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) {
              // OK on remote: close the keyboard AND move focus onto the
              // first result so Down/Up scrolls the list (before this fix
              // focus died and D-pad scrolled nothing).
              FocusScope.of(context).unfocus();
              WidgetsBinding.instance.addPostFrameCallback((_) {
                final ctx = _firstResultKey.currentContext;
                if (ctx != null) {
                  Scrollable.ensureVisible(ctx);
                  FocusScope.of(context).requestFocus(_firstResultFocus);
                }
              });
            },
            onChanged: (v) => setState(() => _q = v),
            style: const TextStyle(color: AT.text),
            decoration: InputDecoration(
              hintText: 'Search channels…',
              hintStyle: const TextStyle(color: AT.textFaint),
              prefixIcon: const Icon(Icons.search, color: AT.textDim),
              filled: true,
              fillColor: AT.card,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
                borderSide: BorderSide(color: AT.cardBorder),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
                borderSide: BorderSide(color: AT.cardBorder),
              ),
            ),
          ),
        ),
        Expanded(
          child: q.isEmpty
              ? const SizedBox()
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                  itemCount: results.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (_, i) => i == 0
                ? Container(
                    key: _firstResultKey,
                    child: ChannelTile(
                        channel: results[i],
                        locale: widget.locale,
                        favs: _favs,
                        onToggleFav: () => _toggle(results[i].id)))
                : ChannelTile(
                    channel: results[i],
                    locale: widget.locale,
                    favs: _favs,
                    onToggleFav: () => _toggle(results[i].id)),
                ),
        ),
      ],
    );
  }
}
