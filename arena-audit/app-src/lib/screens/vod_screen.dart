import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import '../theme.dart';
import 'downloads_screen.dart';
import '../vod_api.dart';
import '../i18n.dart';
import 'vod_detail_screen.dart';

/// Movies & Series — poster grid with IMDb badge and movie/series tag,
/// FilmTime-style but with Arena Live's own theme.
class VodScreen extends StatefulWidget {
  final AppLocale locale;
  const VodScreen({super.key, required this.locale});
  @override
  State<VodScreen> createState() => _VodScreenState();
}

class _VodScreenState extends State<VodScreen> with SingleTickerProviderStateMixin {
  S get _t => S(widget.locale.code);
  late final TabController _cat = TabController(length: _cats.length, vsync: this);
  final List<({String key, String label})> _cats = const [
    (key: 'top', label: 'همه'),
    (key: 'movie', label: 'فیلم'),
    (key: 'series', label: 'سریال'),
    (key: 'anime', label: 'انیمه'),
    (key: 'animation', label: 'انیمیشن'),
    (key: 'turkish', label: 'ترکی'),
    (key: 'korean', label: 'کره‌ای'),
    (key: 'dubbed', label: 'دوبله'),
    (key: 'indian', label: 'هندی'),
    (key: 'documentary', label: 'مستند'),
  ];
  // One growing list per tab + page cursor; the GridView identity never
  // changes while scrolling, so no reset-to-top.
  final Map<String, List<VodItem>> _items = {};
  final Map<String, int> _page = {};
  final Map<String, bool> _loading = {};
  final Map<String, bool> _done = {};
  String? _error;
  final TextEditingController _search = TextEditingController();
  List<VodItem>? _searchResults;
  bool _searching = false;
  Timer? _searchDebounce;

  @override
  void initState() {
    super.initState();
    _cat.addListener(() {
      if (_cat.indexIsChanging) return;
      final k = _cats[_cat.index].key;
      if ((_items[k]?.isEmpty ?? true)) _loadCat(k, force: false);
      if (_searchResults != null && mounted) {
        setState(() { _searchResults = null; _search.clear(); });
      }
      if (mounted) setState(() {});
    });
    _loadCat('top');
  }

  String get _cur => _cats[_cat.index].key;

  Future<void> _loadCat(String cat, {bool force = false}) async {
    if (_loading[cat] == true) return;
    setState(() {
      _loading[cat] = true;
      if (force) {
        _items[cat] = [];
        _page[cat] = 1;
        _done[cat] = false;
      }
      _error = null;
    });
    try {
      final pageNo = force ? 1 : (_page[cat] ?? 1);
      final items = await VodApi.list(cat: cat, page: pageNo);
      if (!mounted) return;
      setState(() {
        final cur = _items[cat] ?? [];
        final seen = cur.map((e) => e.link).toSet();
        _items[cat] = [...cur, ...items.where((i) => !seen.contains(i.link))];
        _page[cat] = pageNo;
        _done[cat] = items.isEmpty;
        _loading[cat] = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() { _loading[cat] = false; _error = 'err'; });
    }
  }

  Future<void> _loadMore() async {
    final cat = _cur;
    if (_loading[cat] == true || _done[cat] == true) return;
    _page[cat] = (_page[cat] ?? 1) + 1;
    await _loadCat(cat);
    if (_done[cat] == true && (_page[cat] ?? 1) > 1) _page[cat] = (_page[cat] ?? 2) - 1;
  }

  void _doSearch(String q) {
    _searchDebounce?.cancel();
    if (q.trim().isEmpty) { setState(() => _searchResults = null); return; }
    _searchDebounce = Timer(const Duration(milliseconds: 550), () => _doSearchNow(q));
  }

  Future<void> _doSearchNow(String q) async {
    if (q.trim().isEmpty) { setState(() => _searchResults = null); return; }
    setState(() => _searching = true);
    try {
      final r = await VodApi.search(q);
      if (!mounted) return;
      setState(() { _searchResults = r; _searching = false; });
    } catch (_) {
      if (!mounted) return;
      setState(() => _searching = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = S(widget.locale.code);
    S.lastCode = widget.locale.code;
    return Scaffold(
      backgroundColor: AT.bg,
      appBar: AppBar(
        backgroundColor: AT.bg,
        surfaceTintColor: Colors.transparent,
        title: RichText(
          text: const TextSpan(children: [
            TextSpan(text: 'ARENA', style: TextStyle(color: AT.text, fontSize: 18, fontWeight: FontWeight.w900, letterSpacing: 2)),
            TextSpan(text: 'VOD', style: TextStyle(color: AT.accentLight, fontSize: 18, fontWeight: FontWeight.w900, letterSpacing: 2)),
          ]),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.download_outlined, color: AT.textDim),
            tooltip: s.t('vod_downloads'),
            onPressed: () => Navigator.of(context, rootNavigator: true).push(
                MaterialPageRoute(builder: (_) => const DownloadsScreen())),
          ),
          IconButton(
            icon: const Icon(Icons.refresh, color: AT.textDim),
            onPressed: () => _loadCat(_cur, force: true),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(96),
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
                child: TextField(
                  controller: _search,
                  onChanged: _doSearch,
                  style: const TextStyle(color: AT.text),
                  decoration: InputDecoration(
                    hintText: s.t('vod_search_hint'),
                    hintStyle: const TextStyle(color: AT.textGhost),
                    prefixIcon: const Icon(Icons.search, color: AT.textFaint, size: 20),
                    filled: true,
                    fillColor: AT.card,
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(vertical: 12),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: AT.cardBorder)),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: AT.cardBorder)),
                  ),
                ),
              ),
              TabBar(
                controller: _cat,
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                dividerColor: Colors.transparent,
                indicatorColor: AT.accent,
                labelColor: AT.text,
                unselectedLabelColor: AT.textFaint,
                labelStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                tabs: [for (final c in _cats) Tab(text: s.t('vodcat_' + c.key))],
              ),
            ],
          ),
        ),
      ),
      body: Column(
        children: [
          Container(
            margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
                color: const Color(0xFF3A2A10),
                border: Border.all(color: const Color(0xFFF5A524), width: 1),
                borderRadius: BorderRadius.circular(10)),
            child: Row(children: [
              const Icon(Icons.vpn_key_off, color: Color(0xFFF5A524), size: 18),
              const SizedBox(width: 8),
              Expanded(child: Text(s.t('vod_vpn_warning'),
                  style: const TextStyle(color: Color(0xFFF5C518), fontSize: 12, fontWeight: FontWeight.w600))),
            ]),
          ),
          Expanded(child: _searchResults != null || _searching
          ? _grid(_searchResults ?? const [], searching: _searching)
          : _error != null && (_items[_cur]?.isEmpty ?? true)
              ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.wifi_off, size: 48, color: Colors.white24),
                  const SizedBox(height: 12),
                  ElevatedButton(onPressed: () => _loadCat(_cur, force: true), child: Text(s.t('vod_retry'))),
                ]))
              : _grid(_items[_cur] ?? const [], loadingMore: _loading[_cur] ?? false)),
        ],
      ),
    );
  }

  Widget _grid(List<VodItem> items, {bool searching = false, bool loadingMore = false}) {
    if (searching) {
      return const Center(child: CircularProgressIndicator(color: AT.accent));
    }
    if (items.isEmpty) {
      return Center(child: Text(_t.t('vod_empty'), style: const TextStyle(color: AT.textFaint)));
    }
    return GridView.builder(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 20),
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: Platform.isWindows ? 6 : 3,
        childAspectRatio: 0.55,
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
      ),
      itemCount: items.length + 1,
      itemBuilder: (_, i) {
        if (i >= items.length) {
          // "Load more" tile — explicit, like the site's page-next button.
          return Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 18),
              child: loadingMore
                  ? const CircularProgressIndicator(color: AT.accent)
                  : OutlinedButton.icon(
                      style: OutlinedButton.styleFrom(
                        side: BorderSide(color: AT.cardBorder),
                        foregroundColor: AT.text,
                        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
                      ),
                      onPressed: _loadMore,
                      icon: const Icon(Icons.expand_more, size: 20),
                      label: Text(_t.t('vod_more'),
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                    ),
            ),
          );
        }
        return VodCard(item: items[i]);
      },
    );
  }
}

class VodCard extends StatelessWidget {
  final VodItem item;
  const VodCard({super.key, required this.item});
  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () {
        Navigator.of(context, rootNavigator: true).push(MaterialPageRoute(
            builder: (_) => VodDetailScreen(item: item)));
      },
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Stack(
              fit: StackFit.expand,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    color: AT.card,
                    child: item.poster.isEmpty
                        ? const Center(child: Icon(Icons.movie, color: AT.textGhost))
                        : Image.network(
                            item.poster,
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) => const Center(child: Icon(Icons.movie, color: AT.textGhost)),
                            loadingBuilder: (_, child, p) =>
                                p == null ? child : Center(child: CircularProgressIndicator(color: AT.accent, strokeWidth: 2)),
                          ),
                  ),
                ),
                // type tag
                Positioned(
                  top: 6,
                  right: 6,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.black.withOpacity(0.65),
                      borderRadius: BorderRadius.circular(7),
                    ),
                    child: Text(item.typeLabel,
                        style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              if (item.imdb != null) ...[
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                  decoration: BoxDecoration(color: const Color(0xFFF5C518), borderRadius: BorderRadius.circular(5)),
                  child: Text('★ ${item.imdb!.toStringAsFixed(1)}',
                      style: const TextStyle(color: Colors.black, fontSize: 10, fontWeight: FontWeight.w800)),
                ),
                const SizedBox(width: 5),
              ],
              Expanded(
                child: Text(
                  item.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: AT.text, fontSize: 11.5, height: 1.25),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
