import 'package:flutter/services.dart';

/// Runtime TV detection: the native MainActivity reports whether the device
/// has the Android TV (leanback) feature. Cached after the first call.
class TvFlag {
  static bool? _tv;
  static const _ch = MethodChannel('probe_player');

  static Future<bool> get() async {
    if (_tv != null) return _tv!;
    try {
      _tv = await _ch.invokeMethod<bool>('isTv') ?? false;
    } catch (_) {
      _tv = false;
    }
    return _tv!;
  }

  static bool get cached => _tv ?? false;
}
