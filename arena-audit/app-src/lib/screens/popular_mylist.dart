import 'package:flutter/material.dart';
import '../api.dart';
import '../i18n.dart';
import '../theme.dart';
import 'channel_tiles.dart';
import 'favorites_store.dart';

/// Popular: admin-picked channels first (banners-style "popular" category),
/// falling back to the first N channels. Heart on every row.
class PopularScreen extends StatefulWidget {
  final List<AppChannel> channels;
  final AppLocale locale;
  const PopularScreen({super.key, required this.channels, required this.locale});
  @override
  State<PopularScreen> createState() => _PopularScreenState();
}

class _PopularScreenState extends State<PopularScreen> {
  Set<String> _favs = {};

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
    // "popular" category wins; otherwise show playable channels in order.
    var list = widget.channels.where((c) => c.category == 'popular').toList();
    if (list.isEmpty) {
      list = widget.channels
          .where((c) => c.isPlayable)
          .take(12)
          .toList();
    }
    if (list.isEmpty) {
      return Center(child: Text('No channels yet',
          style: const TextStyle(color: AT.textFaint)));
    }
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 16),
      itemCount: list.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (_, i) => ChannelTile(
          channel: list[i],
          locale: widget.locale,
          favs: _favs,
          onToggleFav: () => _toggle(list[i].id)),
    );
  }
}

/// Mylist: locally-favorited channels.
class MylistScreen extends StatefulWidget {
  final List<AppChannel> channels;
  final List<AppMatch>? matches;
  final AppLocale locale;
  const MylistScreen({super.key, required this.channels, required this.locale, this.matches});
  @override
  State<MylistScreen> createState() => _MylistScreenState();
}

class _MylistScreenState extends State<MylistScreen> {
  Set<String> _favs = {};

  @override
  void initState() {
    super.initState();
    FavoritesStore.load().then((s) { if (mounted) setState(() => _favs = s); });
  }

  void _toggle(String id) async {
    final s = Set<String>.from(_favs);
    s.remove(id); // from Mylist, the heart always removes
    setState(() => _favs = s);
    await FavoritesStore.save(s);
  }

  @override
  Widget build(BuildContext context) {
    final list = widget.channels.where((c) => _favs.contains(c.id)).toList();
    if (list.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.favorite_border, size: 44, color: Colors.white24),
            const SizedBox(height: 10),
            Text('Tap the heart on any channel to save it here',
                textAlign: TextAlign.center,
                style: const TextStyle(color: AT.textFaint)),
          ],
        ),
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 16),
      itemCount: list.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (_, i) => ChannelTile(
          channel: list[i],
          locale: widget.locale,
          favs: _favs,
          onToggleFav: () => _toggle(list[i].id)),
    );
  }
}
