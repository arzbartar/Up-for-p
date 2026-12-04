import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../theme.dart';
import '../i18n.dart';
import 'probe_player_screen.dart';
import 'downloads/manager.dart';

/// Offline downloads: persistent list (title, quality, path) + player.
class DownloadsStore {
  static const _k = 'vod_downloads';
  static Future<List<Map<String, dynamic>>> load() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString(_k);
    if (raw == null) return [];
    return (jsonDecode(raw) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  static Future<void> save(List<Map<String, dynamic>> list) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_k, jsonEncode(list));
  }

  static Future<void> add(Map<String, dynamic> item) async {
    final l = await load();
    l.removeWhere((e) => e['path'] == item['path']);
    l.insert(0, item);
    await save(l);
  }

  static Future<void> remove(String path) async {
    final l = await load();
    l.removeWhere((e) => e['path'] == path);
    await save(l);
  }
}

/// Active downloads box (pause/resume/cancel, minimizable) + finished list.
class DownloadsScreen extends StatefulWidget {
  const DownloadsScreen({super.key});
  @override
  State<DownloadsScreen> createState() => _DownloadsScreenState();
}

class _DownloadsScreenState extends State<DownloadsScreen> {
  static const _ch = MethodChannel('probe_player');
  final dm = DownloadManager.instance;
  List<Map<String, dynamic>> _finished = [];

  @override
  void initState() {
    super.initState();
    DownloadManager.instance.listen();
    dm.addListener(_onDl);
    _refresh();
  }

  void _onDl() { if (mounted) setState(() {}); }

  @override
  void dispose() {
    dm.removeListener(_onDl);
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      final arr = await _ch.invokeMethod('listDownloads');
      _finished = (arr as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    } catch (_) { _finished = await DownloadsStore.load(); }
    if (mounted) setState(() {});
  }

  static String _prettyId(String name) {
    // e.g. silo_s03e01_1080p_dub → readable
    return name.replaceAll('_', ' ').replaceAll(RegExp(r'\.(mkv|mp4)$'), '');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AT.bg,
      appBar: AppBar(
        backgroundColor: AT.bg,
        surfaceTintColor: Colors.transparent,
        title: Text(S(S.lastCode).t('dl_title'),
            style: TextStyle(color: AT.text, fontSize: 17, fontWeight: FontWeight.w800)),
      ),
      body: RefreshIndicator(
        color: AT.accent,
        onRefresh: _refresh,
        child: ListView(
          padding: const EdgeInsets.all(14),
          children: [
            if (dm.active.isNotEmpty) ..._activeBox(),
            if (_finished.isEmpty && dm.active.isEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 60),
                child: Column(children: [
                  const Icon(Icons.download_done_outlined, size: 52, color: Colors.white24),
                  const SizedBox(height: 12),
                  Text(S(S.lastCode).t('dl_none'),
                      style: TextStyle(color: AT.textFaint, fontSize: 13)),
                ]),
              ),
            for (final f in _finished) _finishedTile(f),
          ],
        ),
      ),
    );
  }

  List<Widget> _activeBox() {
    if (dm.minimized) {
      return [
        Container(
          margin: const EdgeInsets.only(bottom: 12),
          child: Align(
            alignment: Alignment.centerLeft,
            child: ActionChip(
              backgroundColor: AT.card,
              avatar: const Icon(Icons.download_rounded, size: 16, color: AT.accentLight),
              label: Text('${dm.active.length} دانلود فعال',
                  style: const TextStyle(color: AT.text, fontSize: 12)),
              onPressed: () => setState(() => dm.minimized = false),
            ),
          ),
        ),
      ];
    }
    return [
      Container(
        margin: const EdgeInsets.only(bottom: 14),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
            color: AT.card, borderRadius: BorderRadius.circular(14), border: Border.all(color: AT.cardBorder)),
        child: Column(children: [
          Row(children: [
            const Icon(Icons.download_rounded, color: AT.accentLight, size: 18),
            const SizedBox(width: 8),
            Text(S(S.lastCode).t('dl_active'), style: const TextStyle(color: AT.text, fontWeight: FontWeight.w700, fontSize: 13)),
            const Spacer(),
            GestureDetector(
              onTap: () { setState(() => dm.minimized = true); },
              child: const Icon(Icons.minimize, size: 18, color: AT.textFaint),
            ),
          ]),
          const SizedBox(height: 8),
          for (final e in dm.active.entries)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(e.value['title'] ?? '',
                    maxLines: 1, overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: AT.text, fontSize: 12)),
                const SizedBox(height: 6),
                Row(children: [
                  Expanded(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: LinearProgressIndicator(
                        value: (e.value['progress'] ?? 0) / 100,
                        color: AT.accent,
                        backgroundColor: AT.cardBorder,
                        minHeight: 6,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text('${e.value['progress'] ?? 0}٪',
                      style: const TextStyle(color: AT.textDim, fontSize: 11)),
                  const SizedBox(width: 6),
                  InkWell(
                    onTap: () => _ch.invokeMethod('downloadPause', {'id': e.key}),
                    child: const Icon(Icons.pause_circle_outline, size: 20, color: AT.textDim),
                  ),
                  const SizedBox(width: 6),
                  InkWell(
                    onTap: () => _ch.invokeMethod('downloadResume', {'id': e.key}),
                    child: const Icon(Icons.play_circle_outline, size: 20, color: AT.textDim),
                  ),
                  const SizedBox(width: 6),
                  InkWell(
                    onTap: () => dm.cancel(e.key),
                    child: const Icon(Icons.close, size: 18, color: AT.liveRed),
                  ),
                ]),
              ]),
            ),
        ]),
      ),
    ];
  }

  Widget _finishedTile(Map<String, dynamic> f) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
          color: AT.card, borderRadius: BorderRadius.circular(12), border: Border.all(color: AT.cardBorder)),
      child: Row(children: [
        const Icon(Icons.movie_outlined, color: AT.accentLight, size: 26),
        const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_prettyId('${f['name'] ?? ''}'),
              maxLines: 2, overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: AT.text, fontSize: 13, fontWeight: FontWeight.w600)),
          Text('${S(S.lastCode).t('dl_offline')} · ${(((double.tryParse('${f['size'] ?? 0}') ?? 0)) / 1048576).toStringAsFixed(0)} MB',
              style: const TextStyle(color: AT.textFaint, fontSize: 11)),
        ])),
        IconButton(
          icon: const Icon(Icons.play_circle_fill, color: AT.accent, size: 32),
          onPressed: () {
            _ch.invokeMethod('openNative', {
              'url': '${f['path']}'.startsWith('/') ? 'file://${f['path']}' : '${f['path']}',
              'fallbackUrl': '${f['url'] ?? ''}',
              'label': _prettyId('${f['name'] ?? ''}'),
            });
          },
        ),
        IconButton(
          icon: const Icon(Icons.delete_outline, color: AT.liveRed, size: 22),
          onPressed: () async {
            final path = '${f['path']}';
            final ok = await showDialog<bool>(
              context: context,
              builder: (_) => AlertDialog(
                backgroundColor: AT.surface,
                title: Text(S(S.lastCode).t('dl_confirm_del'), style: const TextStyle(color: AT.text, fontSize: 16)),
                content: Text(_prettyId('${f['name'] ?? ''}'),
                    style: const TextStyle(color: AT.textDim, fontSize: 13)),
                actions: [
                  TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('نه')),
                  TextButton(onPressed: () => Navigator.pop(context, true), child: Text(S(S.lastCode).t('dl_del'), style: const TextStyle(color: AT.liveRed))),
                ],
              ),
            );
            if (ok == true) {
              try { File('${f['path']}').deleteSync(); } catch (_) {}
              await DownloadsStore.remove(path);
              _refresh();
            }
          },
        ),
      ]),
    );
  }
}
