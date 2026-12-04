import 'package:shared_preferences/shared_preferences.dart';
import '../i18n.dart';

/// App settings: language + signed-in account info.
class SettingsStore {
  static const _langKey = 'locale_code';

  static Future<AppLocale> loadLocale() async {
    final p = await SharedPreferences.getInstance();
    final c = p.getString(_langKey) ?? 'en';
    return AppLocale.all.firstWhere((l) => l.code == c, orElse: () => AppLocale.en);
  }

  static Future<void> saveLocale(AppLocale l) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_langKey, l.code);
  }
}
