import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

/// Local channel favorites (hearts) — persisted on-device, no server needed.
class FavoritesStore {
  static const _key = 'fav_channels';
  static const _keyMatches = 'fav_matches';

  static Future<Set<String>> loadMatches() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString(_keyMatches);
    if (raw == null || raw.isEmpty) return <String>{};
    try {
      return (jsonDecode(raw) as List).cast<String>().toSet();
    } catch (_) {
      return <String>{};
    }
  }

  static Future<void> saveMatches(Set<String> ids) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_keyMatches, jsonEncode(ids.toList()));
  }


  static Future<Set<String>> load() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString(_key);
    if (raw == null || raw.isEmpty) return <String>{};
    try {
      return (jsonDecode(raw) as List).cast<String>().toSet();
    } catch (_) {
      return <String>{};
    }
  }

  static Future<void> save(Set<String> ids) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_key, jsonEncode(ids.toList()));
  }
}
