import 'dart:io' show Platform;
import 'package:flutter/material.dart' show Color;
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:workmanager/workmanager.dart';
import 'api.dart';

/// Background notifier: polls /api/app/notifications every 15 minutes while
/// the app is open; new rows are shown as LOCAL notifications on the device
/// (no Firebase needed — works on every Android, including TV).
/// Also handles the in-app update prompt from the same endpoint.
class AppNotifier {
  static final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  static bool _initialized = false;
  static int _versionCode = 1;
  static void Function(String versionName, String? notes, bool force, String apkUrl)?
      onUpdateAvailable;

  static Future<void> init({required int versionCode}) async {
    _versionCode = versionCode;
    if (_initialized || Platform.isWindows) return; // no local notifications on Windows yet
    if (!Platform.isAndroid) return;
    const android = AndroidInitializationSettings('@mipmap/ic_launcher');
    await _plugin.initialize(
        const InitializationSettings(android: android),
        onDidReceiveNotificationResponse: (resp) {
      final payload = resp.payload;
      if (payload != null && payload.startsWith('http')) {
        launchUrl(Uri.parse(payload), mode: LaunchMode.externalApplication);
      }
    });
    await _plugin
        .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>()
        ?.requestNotificationsPermission();
    _initialized = true;
    _poll();
  }

  /// One-shot poll used by the background Workmanager task (app closed).
  static Future<void> backgroundPoll() async {
    try {
      final j = await Api.notifications();
      final list = (j['notifications'] as List?) ?? [];
      for (final n in list) {
        final title = (n['title'] ?? '') as String;
        final body = (n['body'] ?? '') as String;
        final url = n['url'] as String?;
        if (title.isEmpty || body.isEmpty) continue;
        await _plugin.show(
          (n['id'] ?? '').hashCode & 0x7fffffff,
          title,
          body,
          NotificationDetails(
            android: AndroidNotificationDetails(
              'arena_general',
              'Arena Live',
              channelDescription: 'Match reminders & announcements',
              importance: Importance.high,
              priority: Priority.high,
              color: const Color(0xFF8B5CF6),
            ),
          ),
          payload: url,
        );
      }
      final seen = list.map((n) => (n['id'] ?? '') as String).toList();
      if (seen.isNotEmpty) await Api.markNotificationsSeen(seen);
    } catch (_) {}
    return Future.value(true);
  }

  /// Register a 15-min periodic background poll (Android only).
  static Future<void> registerBackground() async {
    try {
      await Workmanager().registerPeriodicTask(
        'arena_notif_poll',
        'arenaNotifPoll',
        frequency: const Duration(minutes: 15),
        constraints: Constraints(networkType: NetworkType.connected),
        existingWorkPolicy: ExistingWorkPolicy.keep,
      );
    } catch (_) {}
  }

  static Future<void> _poll() async {
    try {
      final j = await Api.notifications();
      // ── notifications ──
      final list = (j['notifications'] as List?) ?? [];
      final seen = <String>[];
      for (final n in list) {
        final id = (n['id'] ?? '') as String;
        seen.add(id);
        final title = (n['title'] ?? '') as String;
        final body = (n['body'] ?? '') as String;
        final url = n['url'] as String?;
        if (title.isEmpty || body.isEmpty) continue;
        await _plugin.show(
          id.hashCode & 0x7fffffff,
          title,
          body,
          NotificationDetails(
            android: AndroidNotificationDetails(
              'arena_general',
              'Arena Live',
              channelDescription: 'Match reminders & announcements',
              importance: Importance.high,
              priority: Priority.high,
              color: const Color(0xFF8B5CF6),
              ledColor: const Color(0xFF8B5CF6),
              ledOnMs: 800,
              ledOffMs: 2000,
            ),
          ),
          payload: url,
        );
      }
      if (seen.isNotEmpty) {
        await Api.markNotificationsSeen(seen);
      }
      // ── update ──
      final up = j['update'] as Map<String, dynamic>?;
      // Remote-config: learn the app-worker base early (before feed loads).
      Api.setWorkerBase(up?['app_worker_base'] as String?);
      if (up != null) {
        final latest = (up['latest_version'] ?? 0) as int;
        if (latest > _versionCode) {
          onUpdateAvailable?.call(
            (up['version_name'] ?? latest.toString()) as String,
            up['release_notes'] as String?,
            (up['force_update'] ?? false) as bool,
            (up['apk_url'] as String?) ?? 'https://arenalive.ir/app',
          );
        }
      }
    } catch (_) {
      // offline / signed out — silent.
    }
    // next poll in 15 minutes
    await Future.delayed(const Duration(minutes: 15));
    if (_initialized) _poll();
  }
}


/// Workmanager top-level callback dispatcher (must be top-level).
@pragma('vm:entry-point')
void callbackDispatcher() {
  Workmanager().executeTask((task, inputData) async {
    await AppNotifier.backgroundPoll();
    return Future.value(true);
  });
}
