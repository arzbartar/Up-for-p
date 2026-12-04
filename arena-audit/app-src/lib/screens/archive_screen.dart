import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../i18n.dart';
import '../theme.dart';
import 'match_detail_screen.dart';

/// Archive tab: ended matches from the last 7 days, newest first.
/// Each card shows the recap text and, when the admin set a recap video,
/// a "Watch recap" pill that opens the player directly on the video.
class ArchiveScreen extends StatefulWidget {
  final AppLocale locale;
  const ArchiveScreen({super.key, required this.locale});
  @override
  State<ArchiveScreen> createState() => _ArchiveScreenState();
}

class _ArchiveScreenState extends State<ArchiveScreen> {
  late AppLocale _locale = widget.locale;
  late S s = S(widget.locale.code);
  Feed? _feed;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final f = await Api.archive();
      if (!mounted) return;
      setState(() { _feed = f; _loading = false; });
    } catch (e) {
      if (!mounted) return;
      setState(() { _error = e.toString(); _loading = false; });
    }
  }

  String _fmtDate(String iso) {
    try {
      final t = DateTime.parse(iso).toLocal();
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      return '${t.day} ${months[t.month - 1]}';
    } catch (_) {
      return '';
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: _locale.rtl ? TextDirection.rtl : TextDirection.ltr,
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
                      const Icon(Icons.history, size: 48, color: Colors.white24),
                      const SizedBox(height: 12),
                      Text(s.t('connection_error'), style: const TextStyle(color: AT.textDim)),
                      const SizedBox(height: 16),
                      ElevatedButton(onPressed: _load, child: Text(s.t('retry'))),
                    ],
                  ),
                )
              : RefreshIndicator(
                  color: AT.accent,
                  onRefresh: _load,
                  child: (_feed?.matches.isEmpty ?? true)
                      ? ListView(children: [
                          const SizedBox(height: 120),
                          Center(child: Text(s.t('no_archive'), style: const TextStyle(color: AT.textFaint))),
                        ])
                      : ListView(
                          padding: const EdgeInsets.fromLTRB(12, 4, 12, 20),
                          children: (_feed?.matches ?? const <AppMatch>[])
                              .map((m) => Padding(
                                    padding: const EdgeInsets.only(bottom: 10),
                                    child: _archiveCard(m),
                                  ))
                              .toList(),
                        ),
                ),
    );
  }

  Widget _archiveCard(AppMatch m) {
    final hasVideo = (m.recapVideoUrl ?? '').isNotEmpty;
    void open() => Navigator.push(context, MaterialPageRoute(
        builder: (_) => MatchDetailScreen(matchId: m.id, title: m.title, locale: _locale)));
    return Focus(
      onKeyEvent: (node, ev) {
        if (ev is KeyDownEvent &&
            (ev.logicalKey == LogicalKeyboardKey.select ||
             ev.logicalKey == LogicalKeyboardKey.enter ||
             ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
          open();
          return KeyEventResult.handled;
        }
        return KeyEventResult.ignored;
      },
      child: Builder(builder: (ctx) {
        final focused = Focus.of(ctx).hasFocus;
        return InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: open,
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
              begin: Alignment.centerLeft, end: Alignment.centerRight,
              colors: [AT.card, AT.surface]),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
              color: focused ? Colors.white : AT.cardBorder,
              width: focused ? 2.5 : 1),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 4,
              height: hasVideo ? 64 : 44,
              decoration: BoxDecoration(color: Colors.grey, borderRadius: BorderRadius.circular(2)),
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
                    [m.competition, _fmtDate(m.kickoffAt)]
                        .where((x) => x != null && x.isNotEmpty)
                        .join('  •  '),
                    style: const TextStyle(color: AT.textFaint, fontSize: 12),
                  ),
                  if ((m.recap ?? '').isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(m.recap!,
                        maxLines: 2, overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: AT.textDim, fontSize: 12, height: 1.35)),
                  ],
                  if (hasVideo) ...[
                    const SizedBox(height: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(colors: [AT.accent, AT.accentDark]),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 16),
                        const SizedBox(width: 4),
                        Text(s.t('watch_recap'),
                            style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.bold)),
                      ]),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: Colors.grey.withOpacity(0.15),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Text(s.t('ft'),
                  style: const TextStyle(color: Colors.grey, fontSize: 11, fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      ),
    );
      }),
    );
  }
}
