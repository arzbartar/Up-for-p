import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../api.dart';
import '../theme.dart';

/// In-app updater: downloads the new APK from the panel-provided URL with a
/// progress bar, then hands it to the Android package installer — the user
/// never leaves the app or visits the site by hand.
class UpdaterScreen extends StatefulWidget {
  final String apkUrl;
  final String versionName;
  final bool force;
  const UpdaterScreen({super.key, required this.apkUrl, required this.versionName, required this.force});

  @override
  State<UpdaterScreen> createState() => _UpdaterScreenState();
}

class _UpdaterScreenState extends State<UpdaterScreen> {
  double _progress = 0;
  bool _done = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _download();
  }

  Future<void> _download() async {
    try {
      final dir = await getTemporaryDirectory();
      final path = '${dir.path}/arena-update-${widget.versionName}.apk';
      await Dio().download(widget.apkUrl, path,
          onReceiveProgress: (r, t) {
        if (t > 0 && mounted) setState(() => _progress = r / t);
      });
      if (!mounted) return;
      setState(() => _done = true);
      await OpenFilex.open(path);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !widget.force,
      child: AlertDialog(
        backgroundColor: AT.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text('Updating to v${widget.versionName}',
            style: const TextStyle(color: AT.text, fontWeight: FontWeight.bold)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_error != null) ...[
              Text('Download failed. Check your connection.',
                  style: const TextStyle(color: AT.textDim, fontSize: 14)),
              const SizedBox(height: 12),
              ElevatedButton(onPressed: () { setState(() { _error = null; _progress = 0; }); _download(); }, child: const Text('Retry')),
            ] else if (!_done) ...[
              LinearProgressIndicator(value: _progress, color: AT.accent, backgroundColor: AT.cardBorder),
              const SizedBox(height: 10),
              Text('${(_progress * 100).toStringAsFixed(0)}%',
                  style: const TextStyle(color: AT.textDim, fontSize: 13)),
            ] else
              const Text('Opening installer…',
                  style: TextStyle(color: AT.textDim, fontSize: 14)),
          ],
        ),
      ),
    );
  }
}
