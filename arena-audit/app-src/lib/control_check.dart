import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:package_info_plus/package_info_plus.dart';

/// Independent control-plane check (arena-control worker, separate CF account).
/// Fail-safe: 4s timeout, any error ignored — the app must never depend on it.
/// Result drives the in-app updater even when the user is signed out.
class ControlCheck {
  // Base URL of the control worker. When the user installs arena-control,
  // replace this constant (single change) — key sent as ?key=<APP_KEY>.
  static const String base = 'https://arena-control.dicamir9.workers.dev';
  static const String appKey = 'ARENACTRL-7Kq2mV9pXw4bRn8s';

  /// Returns null when there is nothing to do (no cfg, same version).
  static Future<({String versionName, String apkUrl, bool force, String? notes, String? status})?>
      check() async {
    try {
      final pi = await PackageInfo.fromPlatform();
      final myCode = int.tryParse(pi.buildNumber) ?? 0;
      final r = await HttpClient()
          .getUrl(Uri.parse('$base/cfg?key=$appKey'))
          .then((rq) => rq.close())
          .timeout(const Duration(seconds: 4));
      if (r.statusCode != 200) return null;
      final body = await r.transform(utf8.decoder).join();
      final j = jsonDecode(body) as Map<String, dynamic>;
      final latestCode = int.tryParse('${j['latest_version_code'] ?? ''}') ?? 0;
      final minCode = int.tryParse('${j['min_version_code'] ?? ''}') ?? 0;
      final apk = (j['apk_url'] ?? '') as String;
      final name = '${j['latest_version'] ?? ''}';
      if (apk.isEmpty || name.isEmpty) return null;
      final force = myCode > 0 && minCode > myCode;
      if (latestCode <= myCode) return null;
      return (
        versionName: name,
        apkUrl: apk,
        force: force,
        notes: j['banner_fa'] as String?,
        status: j['status'] as String?,
      );
    } catch (e) {
      debugPrint('control check skipped');
      return null;
    }
  }
}
