import 'dart:io' show Platform;
import 'package:flutter/material.dart';
import 'probe_player_screen.dart';
import 'windows_player_screen.dart';

/// Backwards-compatible wrapper: playback runs on the probe-verified native
/// ExoPlayer backend (DoH + 403 retry) rendered via Flutter Texture.
class HlsPlayerScreen extends StatelessWidget {
  final String url, label;
  final String? referer, userAgent, origin, subtitleInfo;
  final bool startFullscreen;
  final List<({String label, String url, String? referer, String? userAgent, String? origin})>? streams;
  final int initialStream;
  final List<({String label, String url, String? referer, String? userAgent, String? origin})>? channelList;
  final int initialChannel;
  const HlsPlayerScreen({
    super.key,
    required this.url,
    required this.label,
    this.referer,
    this.userAgent,
    this.origin,
    this.subtitleInfo,
    this.startFullscreen = false,
    this.streams,
    this.initialStream = 0,
    this.channelList,
    this.initialChannel = 0,
  });

  @override
  Widget build(BuildContext context) {
    if (Platform.isWindows) {
      return WindowsPlayerScreen(
        url: url,
        label: label,
        referer: referer,
        userAgent: userAgent,
        origin: origin,
        startFullscreen: startFullscreen,
        streams: streams,
        initialStream: initialStream,
        channelList: channelList,
        initialChannel: initialChannel,
      );
    }
    return ProbePlayerScreen(
        url: url,
        label: label,
        referer: referer,
        userAgent: userAgent,
        origin: origin,
        startFullscreen: startFullscreen,
        streams: streams,
        initialStream: initialStream,
        channelList: channelList,
        initialChannel: initialChannel,
      );
  }
}
