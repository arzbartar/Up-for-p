import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../theme.dart';
import '../../i18n.dart';

/// App-wide download progress manager: listens to native download events on
/// the 'probe_player' channel (registered once), exposes active tasks and a
/// floating progress banner widget usable on any screen.
class DownloadManager extends ChangeNotifier {
  DownloadManager._();
  static final instance = DownloadManager._();
  static const _ch = MethodChannel('probe_player');
  bool _listening = false;
  bool minimized = false;

  /// id -> {title, progress, paused}
  final Map<String, Map<String, dynamic>> active = {};

  void listen() {
    if (_listening) return;
    _listening = true;
    _ch.setMethodCallHandler((call) async {
      if (call.method != 'event') return;
      final m = call.arguments as Map;
      if (m['type'] != 'download') return;
      final parts = (m['msg'] as String).split('|');
      if (parts.length < 4) return;
      final what = parts[0];
      final path = parts[1];
      final id = parts[2];
      final pct = int.tryParse(parts[3]) ?? 0;
      final title = parts.sublist(4).join('|');
      if (what == 'done') {
        active.remove(id);
      } else if (what == 'error') {
        active.remove(id);
      } else if (what == 'progress') {
        active[id] = {
          ...active[id] ?? <String, dynamic>{'title': title},
          'progress': pct,
          'title': active[id]?['title'] ?? title,
        };
      }
      notifyListeners();
    });
  }

  Future<void> pause(String id) async {
    try { await _ch.invokeMethod('downloadPause', {'id': id}); } catch (_) {}
    active[id]?['paused'] = true;
    notifyListeners();
  }

  Future<void> resume(String id) async {
    try { await _ch.invokeMethod('downloadResume', {'id': id}); } catch (_) {}
    active[id]?['paused'] = false;
    notifyListeners();
  }

  Future<void> cancel(String id) async {
    try { await _ch.invokeMethod('downloadCancel', {'id': id}); } catch (_) {}
    active.remove(id);
    notifyListeners();
  }
}

/// Floating, colorful progress box shown above app content while downloads
/// run. play/pause + stop per task, and a close button that minimizes the
/// box (downloads keep running in the notification bar).
class DownloadBanner extends StatelessWidget {
  const DownloadBanner({super.key});
  @override
  Widget build(BuildContext context) {
    final dm = DownloadManager.instance;
    return AnimatedBuilder(
      animation: dm,
      builder: (context, _) {
        if (dm.minimized || dm.active.isEmpty) return const SizedBox.shrink();
        return Positioned(
          left: 12, right: 12, bottom: 84,
          child: DefaultTextStyle(
          style: const TextStyle(color: AT.text, fontSize: 12, decoration: TextDecoration.none,
              fontFamilyFallback: ['Vazirmatn', 'Roboto', 'sans-serif']),
          child: Container(
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topRight, end: Alignment.bottomLeft,
                colors: [Color(0xFF1E2A4A), Color(0xFF152238)]),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AT.accent.withOpacity(0.55), width: 1),
              boxShadow: [
                BoxShadow(color: Colors.black.withOpacity(0.45), blurRadius: 14, offset: const Offset(0, 5)),
              ],
            ),
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(children: [
                  Container(
                    padding: const EdgeInsets.all(5),
                    decoration: BoxDecoration(
                        color: AT.accent.withOpacity(0.2), shape: BoxShape.circle),
                    child: const Icon(Icons.downloading_rounded, color: AT.accentLight, size: 18),
                  ),
                  const SizedBox(width: 8),
                  Text(S(S.lastCode).t('ban_active'),
                      style: TextStyle(color: AT.text, fontSize: 13, fontWeight: FontWeight.w800)),
                  const Spacer(),
                  GestureDetector(
                    onTap: () => dm.minimized = true,
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                          color: Colors.white.withOpacity(0.08),
                          borderRadius: BorderRadius.circular(8)),
                      child: const Icon(Icons.close_rounded, size: 15, color: AT.textDim),
                    ),
                  ),
                ]),
                const SizedBox(height: 8),
                for (final e in dm.active.entries) _taskRow(dm, e.key, e.value),
              ],
            ),
          ),
          ),
        );
      },
    );
  }

  Widget _taskRow(DownloadManager dm, String id, Map<String, dynamic> t) {
    final pct = (t['progress'] ?? 0) as int;
    final paused = (t['paused'] ?? false) as bool;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(
            child: Text(t['title'] ?? '',
                maxLines: 1, overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: AT.text, fontSize: 11.5)),
          ),
          Text('$pct٪',
              style: const TextStyle(color: AT.accentLight, fontSize: 11.5, fontWeight: FontWeight.w800)),
        ]),
        const SizedBox(height: 5),
        Row(children: [
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: pct / 100),
                duration: const Duration(milliseconds: 300),
                builder: (_, v, __) => LinearProgressIndicator(
                  value: v, minHeight: 7,
                  color: AT.accent,
                  backgroundColor: Colors.white.withOpacity(0.1),
                ),
              ),
            ),
          ),
          const SizedBox(width: 10),
          _iconBtn(
            paused ? Icons.play_arrow_rounded : Icons.pause_rounded,
            paused ? AT.accent : AT.textDim,
            () => paused ? dm.resume(id) : dm.pause(id),
          ),
          const SizedBox(width: 4),
          _iconBtn(Icons.stop_rounded, AT.liveRed, () => dm.cancel(id)),
        ]),
      ]),
    );
  }

  Widget _iconBtn(IconData icon, Color color, VoidCallback onTap) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
            color: Colors.white.withOpacity(0.07),
            borderRadius: BorderRadius.circular(8)),
        child: Icon(icon, size: 20, color: color),
      ),
    );
  }
}
