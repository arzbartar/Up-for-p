import 'dart:io' show File;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:flutter/material.dart';
import 'package:package_info_plus/package_info_plus.dart';
import '../app_nav.dart';
import 'welcome_screen.dart';
import 'home_screen.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../control_check.dart';
import 'updater_screen.dart';
import '../i18n.dart';
import 'invite_premium_screen.dart';
import 'settings_store.dart';

class SettingsScreen extends StatefulWidget {
  final AppLocale locale;
  final ValueChanged<AppLocale> onLocaleChanged;
  const SettingsScreen({super.key, required this.locale, required this.onLocaleChanged});
  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  late AppLocale _locale = widget.locale;
  late S s = S(widget.locale.code);


  @override
  Widget build(BuildContext context) {
    S.lastCode = widget.locale.code;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(s.t('language'),
            style: const TextStyle(color: Colors.white54, fontSize: 13, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        ...AppLocale.all.map((l) {
          final sel = _locale.code == l.code;
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: 2),
            child: Focus(
              autofocus: sel,
              onKeyEvent: (node, ev) {
                if (ev is KeyDownEvent &&
                    (ev.logicalKey == LogicalKeyboardKey.select ||
                     ev.logicalKey == LogicalKeyboardKey.enter ||
                     ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
                  () async {
                    await SettingsStore.saveLocale(l);
                    setState(() => _locale = l);
                    widget.onLocaleChanged(l);
                  }();
                  return KeyEventResult.handled;
                }
                return KeyEventResult.ignored;
              },
              child: Builder(builder: (ctx) {
                final f = Focus.of(ctx).hasFocus;
                return InkWell(
                  onTap: () async {
                    await SettingsStore.saveLocale(l);
                    setState(() => _locale = l);
                    widget.onLocaleChanged(l);
                  },
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    decoration: BoxDecoration(
                      color: f ? Colors.white.withOpacity(0.10) : Colors.transparent,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                          color: f ? Colors.white : Colors.white12,
                          width: f ? 2 : 1),
                    ),
                    child: Row(children: [
                      Text('${l.flag}  ${l.name}',
                          style: const TextStyle(color: Colors.white)),
                      const Spacer(),
                      if (sel)
                        const Icon(Icons.check_circle,
                            color: Color(0xFF16A34A), size: 20),
                    ]),
                  ),
                );
              }),
            ),
          );
        }),
        const Divider(color: Colors.white12, height: 32),
        Text(s.t('account'),
            style: const TextStyle(color: Colors.white54, fontSize: 13, fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        Focus(
          onKeyEvent: (node, ev) {
            if (ev is KeyDownEvent &&
                (ev.logicalKey == LogicalKeyboardKey.select ||
                 ev.logicalKey == LogicalKeyboardKey.enter ||
                 ev.logicalKey == LogicalKeyboardKey.gameButtonA) &&
                Api.isSignedIn) {
              () async {
                await Api.signOut();
                if (!context.mounted) return;
                Navigator.of(context).pushAndRemoveUntil(
                  MaterialPageRoute(
                      builder: (_) => WelcomeScreen(
                          onDone: () {
                            // Login succeeded → straight into the app.
                            // Use the GLOBAL navigator: the settings page
                            // context died with the stack reset.
                            final nav = appNavKey.currentContext;
                            if (nav == null) return;
                            Navigator.of(nav).pushAndRemoveUntil(
                              MaterialPageRoute(
                                  builder: (_) => HomeScreen(
                                      locale: _locale,
                                      onLocaleChanged: (l) =>
                                          SettingsStore.saveLocale(l))),
                              (r) => false,
                            );
                          })),
                  (r) => false,
                );
              }();
              return KeyEventResult.handled;
            }
            return KeyEventResult.ignored;
          },
          child: Builder(builder: (ctx) {
            final f = Focus.of(ctx).hasFocus;
            return Card(
          color: const Color(0xFF131A15),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12),
              side: f ? BorderSide(color: Colors.white, width: 2) : BorderSide.none),
          child: ListTile(
            leading: const Icon(Icons.account_circle, color: Color(0xFF16A34A), size: 36),
            title: Text(Api.isSignedIn ? (Api.username ?? '') : s.t('signin_required'),
                style: const TextStyle(color: Colors.white)),
            subtitle: Api.isSignedIn
                ? Text(s.t('signed_in_as'), style: const TextStyle(color: Colors.white38, fontSize: 12))
                : null,
            trailing: Api.isSignedIn
                ? TextButton(
                    onPressed: () async {
                      await Api.signOut();
                      if (!context.mounted) return;
                      Navigator.of(context).pushAndRemoveUntil(
                        MaterialPageRoute(
                            builder: (_) => WelcomeScreen(
                                onDone: () {
                                  final nav = appNavKey.currentContext;
                                  if (nav == null) return;
                                  Navigator.of(nav).pushAndRemoveUntil(
                                    MaterialPageRoute(
                                        builder: (_) => HomeScreen(
                                            locale: _locale,
                                            onLocaleChanged: (l) =>
                                                SettingsStore.saveLocale(l))),
                                    (r) => false,
                                  );
                                })),
                        (r) => false,
                      );
                    },
                    child: Text(s.t('sign_out'), style: const TextStyle(color: Colors.redAccent)))
                : null,
          ),
            );
          }),
        ),
        const SizedBox(height: 24),
        if (Api.isSignedIn) ...[
          Focus(
            onKeyEvent: (node, ev) {
              if (ev is KeyDownEvent &&
                  (ev.logicalKey == LogicalKeyboardKey.select ||
                   ev.logicalKey == LogicalKeyboardKey.enter ||
                   ev.logicalKey == LogicalKeyboardKey.gameButtonA)) {
                Navigator.push(context, MaterialPageRoute(
                    builder: (_) => InvitePremiumScreen(locale: _locale)));
                return KeyEventResult.handled;
              }
              return KeyEventResult.ignored;
            },
            child: Builder(builder: (ctx) {
              final f = Focus.of(ctx).hasFocus;
              return Card(
            color: const Color(0xFF131A15),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12),
                side: f ? BorderSide(color: Colors.white, width: 2) : BorderSide.none),
            child: ListTile(
              leading: const Icon(Icons.card_giftcard, color: Color(0xFFA78BFA), size: 30),
              title: const Text('Invite & Premium',
                  style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
              subtitle: const Text('Get 1 month premium free — invite friends',
                  style: TextStyle(color: Colors.white38, fontSize: 12)),
              trailing: const Icon(Icons.chevron_right, color: Colors.white24),
              onTap: () => Navigator.push(context, MaterialPageRoute(
                  builder: (_) => InvitePremiumScreen(locale: _locale))),
            ),
              );
            }),
          ),
          const SizedBox(height: 16),
          // In-app update row: checks the control plane (and panel notifications),
          // shows a download progress box, then hands the APK to the installer.
          Builder(builder: (ctx) {
            return Card(
              color: const Color(0xFF131A15),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              child: ListTile(
                leading: const Icon(Icons.system_update_alt_rounded, color: Color(0xFF4ADE80), size: 30),
                title: Text(S(widget.locale.code).t('upd_title'),
                    style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                subtitle: Text(S(widget.locale.code).t('upd_sub'),
                    style: TextStyle(color: Colors.white38, fontSize: 12)),
                trailing: const Icon(Icons.chevron_right, color: Colors.white24),
                onTap: () async {
                  final messenger = ScaffoldMessenger.of(ctx);
                  messenger.showSnackBar(SnackBar(content: Text(S(widget.locale.code).t('upd_checking'))));
                  try {
                    final up = await ControlCheck.check();
                    if (up != null) {
                      await Navigator.push(ctx, MaterialPageRoute(
                          builder: (_) => UpdaterScreen(
                              apkUrl: up.apkUrl, versionName: up.versionName, force: up.force)));
                      return;
                    }
                    // Fallback: panel notification channel update URL.
                    final n = await Api.notifications();
                    final upd = (n['update'] ?? {}) as Map;
                    final apkUrl = (upd['apk_url'] ?? '') as String;
                    final vname = '${upd['version'] ?? ''}';
                    if (apkUrl.isNotEmpty && vname.isNotEmpty) {
                      await Navigator.push(ctx, MaterialPageRoute(
                          builder: (_) => UpdaterScreen(apkUrl: apkUrl, versionName: vname, force: false)));
                      return;
                    }
                    messenger.hideCurrentSnackBar();
                    messenger.showSnackBar(SnackBar(content: Text(S(widget.locale.code).t('upd_uptodate'))));
                  } catch (_) {
                    messenger.hideCurrentSnackBar();
                    messenger.showSnackBar(SnackBar(content: Text(S(widget.locale.code).t('upd_fail'))));
                  }
                },
              ),
            );
          }),
          const SizedBox(height: 16),
        ],
        FutureBuilder<PackageInfo>(
          future: PackageInfo.fromPlatform(),
          builder: (context, snap) => Center(
            child: Text(
              'Arena Live · arenalive.ir · v${snap.data?.version ?? '…'}',
              style: const TextStyle(color: Colors.white24, fontSize: 12),
            ),
          ),
        ),
      ],
    );
  }
}
