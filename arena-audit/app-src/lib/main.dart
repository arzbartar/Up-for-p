import 'dart:convert' show jsonDecode, utf8;
import 'dart:io' show Platform, File, FileMode;
import 'package:http/http.dart' as http;
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:media_kit/media_kit.dart';
import 'package:window_manager/window_manager.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:workmanager/workmanager.dart';
import 'package:url_launcher/url_launcher.dart';
import 'api.dart';
import 'i18n.dart';
import 'theme.dart';
import 'screens/home_screen.dart';
import 'screens/intro_screen.dart';
import 'screens/settings_store.dart';
import 'app_nav.dart';
import 'screens/welcome_screen.dart';
import 'screens/updater_screen.dart';
import 'control_check.dart';
import 'notifier.dart';
import 'screens/downloads/manager.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  if (Platform.isWindows) {
    MediaKit.ensureInitialized();
    () async {
      await windowManager.ensureInitialized();
      const opts = WindowOptions(
        title: 'Arena Live',
        titleBarStyle: TitleBarStyle.normal,
      );
      await windowManager.waitUntilReadyToShow(opts, () async {
        await windowManager.show();
      });
    }();
  }
  FlutterError.onError = (details) {
    try {
      if (Platform.isWindows) {
        File('arena_diag.txt').writeAsStringSync(
            'FLUTTER ERROR: ${details.exception}\n${details.stack}\n',
            mode: FileMode.append);
      }
    } catch (_) {}
    FlutterError.presentError(details);
  };
  PlatformDispatcher.instance.onError = (e, st) {
    try {
      if (Platform.isWindows) {
        File('arena_diag.txt').writeAsStringSync('DISPATCH ERROR: $e\n$st\n',
            mode: FileMode.append);
      }
    } catch (_) {}
    return true;
  };
  if (Platform.isWindows) {
    // DEBUG: prove rasterization works — red screen means rendering OK.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      try {
        File('arena_diag.txt').writeAsStringSync('first frame scheduled\n', mode: FileMode.append);
      } catch (_) {}
    });
    // Diagnostics: prove Dart is executing and where it stops.
    try {
      File('arena_diag.txt').writeAsStringSync(
          'dart alive ${DateTime.now()}\n', mode: FileMode.append);
    } catch (_) {}
  }
  if (!Platform.isWindows) {
    // Workmanager has no Windows implementation — would throw before runApp
    // and leave a black window.
    Workmanager().initialize(callbackDispatcher, isInDebugMode: false);
  }
  runApp(const ArenaLiveApp());
}

class ArenaLiveApp extends StatefulWidget {
  const ArenaLiveApp({super.key});
  static GlobalKey<NavigatorState> get navKey => appNavKey;
  @override
  State<ArenaLiveApp> createState() => _ArenaLiveAppState();
}

class _ArenaLiveAppState extends State<ArenaLiveApp> {
  AppLocale _locale = AppLocale.en;
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    // Restore the saved session FIRST — a failing diagnostic write below must
    // never prevent the session from loading (that is exactly the bug where
    // the app looked signed out on every cold start).
    await Api.loadSession();
    Api.diag('bootstrap: signedIn=${Api.isSignedIn}');
    try {
      File('arena_diag.txt').writeAsStringSync('bootstrap: loadSession ok\n', mode: FileMode.append);
      await Api.restoreWorkerBase(); // worker base from previous launch — no startup race
      final saved = await SettingsStore.loadLocale();
      File('arena_diag.txt').writeAsStringSync('bootstrap: locale ok\n', mode: FileMode.append);
      if (!mounted) return;
      setState(() { _locale = saved; _ready = true; });
      try { File('arena_diag.txt').writeAsStringSync('bootstrap: ready-2\n', mode: FileMode.append); } catch (_) {}
    } catch (e, st) {
      try { File('arena_diag.txt').writeAsStringSync('bootstrap ERROR: $e\n$st\n', mode: FileMode.append); } catch (_) {}
      // Never leave a black window on desktop: proceed to UI regardless.
      debugPrint('bootstrap failed: $e\n$st');
      if (!mounted) return;
      setState(() { _ready = true; });
      try { File('arena_diag.txt').writeAsStringSync('bootstrap: ready\n', mode: FileMode.append); } catch (_) {}
    }
    // Independent update check (works signed-out): control plane /cfg.
    // Non-blocking, fail-safe — purely additive to the notification path.
    // Startup update check — the SITE is the source of truth (dashboard
    // "Force update" locks the app). Works signed-in and signed-out.
    _siteUpdateCheck();
    // Local notification polling (also delivers the in-app update prompt).
    if (Api.isSignedIn) {
      AppNotifier.onUpdateAvailable = _showUpdateDialog;
      final pi = await PackageInfo.fromPlatform();
      AppNotifier.init(versionCode: int.parse(pi.buildNumber));
      if (!Platform.isWindows) {
        AppNotifier.registerBackground(); // poll even when app is closed (no Windows impl)
      }
    }
  }

  void _showUpdateDialog(String versionName, String? notes, bool force, String apkUrl) {
    final ctx = ArenaLiveApp.navKey.currentContext;
    if (ctx == null || !mounted) return;
    if (force) {
      // REAL force update: the app is locked behind a full-screen gate until
      // the user installs the new APK. No back, no "Later", survives restart
      // (every startup re-checks and re-locks while force_update is on).
      Navigator.of(ctx, rootNavigator: true).pushAndRemoveUntil(
        MaterialPageRoute(
          builder: (_) => PopScope(
            canPop: false,
            child: Scaffold(
              backgroundColor: AT.bg,
              body: Center(
                child: Padding(
                  padding: const EdgeInsets.all(28),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.system_update_alt_rounded, color: AT.accent, size: 64),
                      const SizedBox(height: 18),
                      Text('Arena Live needs to update to v$versionName',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                              color: AT.text, fontWeight: FontWeight.bold, fontSize: 18)),
                      const SizedBox(height: 8),
                      Text(notes?.isNotEmpty == true ? notes! : 'The app is locked until you install this update.',
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: AT.textDim, fontSize: 14)),
                      const SizedBox(height: 24),
                      ElevatedButton(
                        onPressed: () {
                          showDialog<void>(
                            context: ctx,
                            barrierDismissible: false,
                            builder: (_) => UpdaterScreen(
                                apkUrl: apkUrl, versionName: versionName, force: true),
                          );
                        },
                        child: const Text('Update now')),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        (_) => false,
      );
      return;
    }
    showDialog<void>(
      context: ctx,
      barrierDismissible: !force,
      builder: (_) => PopScope(
        canPop: !force,
        child: AlertDialog(
          backgroundColor: AT.surface,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: Text('Update available — v$versionName',
              style: const TextStyle(color: AT.text, fontWeight: FontWeight.bold)),
          content: Text(notes?.isNotEmpty == true ? notes! : 'A new version of Arena Live is available.',
              style: const TextStyle(color: AT.textDim, fontSize: 14)),
          actions: [
            if (!force)
              TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Later')),
            ElevatedButton(
              onPressed: () {
                Navigator.pop(ctx);
                showDialog<void>(
                  context: ctx,
                  barrierDismissible: !force,
                  builder: (_) => UpdaterScreen(
                      apkUrl: apkUrl, versionName: versionName, force: force),
                );
              },
              child: const Text('Update')),
          ],
        ),
      ),
    );
  }

  /// true when [remote] ("3.1.76") is strictly newer than [local] ("3.1.75").
  bool _versionNameNewer(String local, String remote) {
    List<int> parse(String v) =>
        v.split('.').map((e) => int.tryParse(e.trim()) ?? 0).toList();
    final a = parse(local), b = parse(remote);
    for (var i = 0; i < 3; i++) {
      final x = i < a.length ? a[i] : 0, y = i < b.length ? b[i] : 0;
      if (y > x) return true;
      if (y < x) return false;
    }
    return false;
  }

  /// Startup update check against the site (public /api/app/updateconfig).
  /// latest > installed → update prompt (force_update → full lock screen).
  Future<void> _siteUpdateCheck() async {
    try {
      final r = await http
          .get(Uri.parse('${Api.base}/api/app/updateconfig'))
          .timeout(const Duration(seconds: 6));
      if (r.statusCode != 200) return;
      final j = jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
      final pi = await PackageInfo.fromPlatform();
      final myCode = int.tryParse(pi.buildNumber) ?? 0;
      final latest = int.tryParse('${j['latest_version'] ?? 0}') ?? 0;
      final apk = '${j['apk_url'] ?? ''}';
      final name = '${j['version_name'] ?? ''}';
      final dispName = name.isNotEmpty ? name : '${j['latest_version'] ?? ''}';
      // Two checks: versionCode (authoritative) OR version_name semver
      // ("3.1.76" newer than installed) — the dashboard field is easy to
      // mis-enter (e.g. 65 instead of 5065), so the name catches that case.
      final nameNewer = _versionNameNewer(pi.version, name);
      if (latest <= myCode && !nameNewer) return;
      if (apk.isEmpty) return;
      if (!mounted) return;
      _showUpdateDialog(dispName, j['release_notes'] as String?,
          (j['force_update'] ?? false) as bool, apk);
    } catch (_) {
      // offline / site down — silent, never blocks startup.
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_ready) {
      return const MaterialApp(
        debugShowCheckedModeBanner: false,
        home: Scaffold(
          backgroundColor: AT.bg,
          body: Center(child: CircularProgressIndicator(color: AT.accent)),
        ),
      );
    }
    // Animated intro splash → then the real home/welcome.
    final destination = Api.isSignedIn
        ? HomeScreen(
            locale: _locale,
            onLocaleChanged: (l) => setState(() => _locale = l))
        : WelcomeScreen(
            onDone: () {
              final nav = ArenaLiveApp.navKey.currentContext;
              if (nav == null) return;
              Navigator.of(nav).pushAndRemoveUntil(
                MaterialPageRoute(
                    builder: (_) => HomeScreen(
                        locale: _locale,
                        onLocaleChanged: (l) => setState(() => _locale = l))),
                (r) => false,
              );
            },
          );
    return MaterialApp(
      navigatorKey: ArenaLiveApp.navKey,
      title: 'Arena Live',
      debugShowCheckedModeBanner: false,
      theme: arenaTheme(),
      home: IntroScreen(child: destination),
      builder: (context, child) {
        DownloadManager.instance.listen();
        return Stack(children: [
          child ?? const SizedBox.shrink(),
          const DownloadBanner(),
        ]);
      },
    );
  }
}
