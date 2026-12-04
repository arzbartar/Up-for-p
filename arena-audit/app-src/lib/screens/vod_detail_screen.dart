import 'package:flutter/material.dart';
import '../theme.dart';
import '../i18n.dart';
import '../vod_api.dart';
import 'package:flutter/services.dart';
import 'dart:math' as math;
import 'downloads_screen.dart';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'probe_player_screen.dart';
import 'windows_player_screen.dart';

/// VOD detail: poster, IMDb, genres, story, and for series: season
/// accordions -> episode rows -> quality buttons (1080p زیرنویس / دوبله…).
class VodDetailScreen extends StatefulWidget {
  final VodItem item;
  const VodDetailScreen({super.key, required this.item});
  @override
  State<VodDetailScreen> createState() => _VodDetailScreenState();
}

class _VodDetailScreenState extends State<VodDetailScreen> {
  S get _tr => S(S.lastCode);

  VodDetail? _d;
  bool _loading = true;
  String? _error;
  final Set<int> _openSeasons = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final d = await VodApi.detail(widget.item.id);
      if (!mounted) return;
      setState(() { _d = d; _loading = false; });
    } catch (_) {
      if (!mounted) return;
      setState(() { _error = 'err'; _loading = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    final title = (d?.title.isNotEmpty ?? false) ? d!.title : widget.item.title;
    return Scaffold(
      backgroundColor: AT.bg,
      appBar: AppBar(
        backgroundColor: AT.bg,
        surfaceTintColor: Colors.transparent,
        title: Text(title,
            maxLines: 1, overflow: TextOverflow.ellipsis,
            style: const TextStyle(color: AT.text, fontSize: 16, fontWeight: FontWeight.w700)),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AT.accent))
          : _error != null
              ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.wifi_off, size: 44, color: Colors.white24),
                  const SizedBox(height: 12),
                  ElevatedButton(onPressed: _load, child: const Text('تلاش دوباره')),
                ]))
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 30),
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                          color: const Color(0xFF3A2A10),
                          border: Border.all(color: const Color(0xFFF5A524), width: 1),
                          borderRadius: BorderRadius.circular(10)),
                      child: Row(children: [
                        const Icon(Icons.vpn_key_off, color: Color(0xFFF5A524), size: 18),
                        const SizedBox(width: 8),
                        Expanded(child: Text('برای تماشا حتماً فیلترشکن خود را خاموش کنید',
                            style: const TextStyle(color: Color(0xFFF5C518), fontSize: 12, fontWeight: FontWeight.w600))),
                      ]),
                    ),
                    const SizedBox(height: 10),
                    Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(14),
                        child: SizedBox(
                          width: 110, height: 160,
                          child: (d!.poster.isNotEmpty)
                              ? Image.network(d.poster, fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) => Container(color: AT.card, child: const Icon(Icons.movie, color: AT.textGhost)))
                              : Container(color: AT.card, child: const Icon(Icons.movie, color: AT.textGhost)),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Wrap(spacing: 8, runSpacing: 8, children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(color: AT.accentDark.withOpacity(0.25), borderRadius: BorderRadius.circular(8)),
                            child: Text(_typeLabel(d.type), style: const TextStyle(color: AT.accentLight, fontSize: 12, fontWeight: FontWeight.w700)),
                          ),
                          if (d.imdb != null)
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(color: const Color(0xFFF5C518), borderRadius: BorderRadius.circular(8)),
                              child: Text('★ IMDb ${d.imdb!.toStringAsFixed(1)}',
                                  style: const TextStyle(color: Colors.black, fontSize: 12, fontWeight: FontWeight.w800)),
                            ),
                          if (d.year != null)
                            Text(d.year!, style: const TextStyle(color: AT.textFaint, fontSize: 12)),
                        ]),
                        if (d.genres.isNotEmpty) ...[
                          const SizedBox(height: 10),
                          Wrap(spacing: 6, runSpacing: 6, children: [
                            for (final g in d.genres)
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(color: AT.card, border: Border.all(color: AT.cardBorder), borderRadius: BorderRadius.circular(8)),
                                child: Text(g, style: const TextStyle(color: AT.textDim, fontSize: 11)),
                              ),
                          ]),
                        ],
                      ])),
                    ]),
                    if (d.story.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      const Text('خلاصه داستان', style: TextStyle(color: AT.text, fontSize: 15, fontWeight: FontWeight.w800)),
                      const SizedBox(height: 8),
                      Text(d.story, style: const TextStyle(color: AT.textDim, fontSize: 13, height: 1.7)),
                    ],
                    const SizedBox(height: 20),
                    ..._seasonSection(d),
                  ],
                ),
    );
  }

  String _typeLabel(String t) {
    switch (t) {
      case 'series': return 'سریال';
      case 'anime': return 'انیمه';
      case 'animation': return 'انیمیشن';
      case 'collection': return 'مجموعه';
      default: return 'فیلم';
    }
  }

  List<Widget> _seasonSection(VodDetail d) {
    if (d.seasons.isEmpty) {
      return [Container(margin: const EdgeInsets.only(bottom: 10), padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: AT.card, borderRadius: BorderRadius.circular(12), border: Border.all(color: AT.cardBorder)),
        child: Text(_tr.t('det_no_links'), style: TextStyle(color: AT.textFaint, fontSize: 13)))];
    }
    // Movie (single anonymous season) → flat list, no accordion
    final isMovie = d.seasons.length == 1 && d.seasons.first.label.isEmpty;
    final out = <Widget>[Text(isMovie ? _tr.t('det_qualities') : _tr.t('det_seasons'),
        style: const TextStyle(color: AT.text, fontSize: 15, fontWeight: FontWeight.w800)),
      const SizedBox(height: 10)];
    for (var i = 0; i < d.seasons.length; i++) {
      final sn = d.seasons[i];
      if (isMovie) {
        out.addAll(_episodeTiles(sn.episodes, i));
        continue;
      }
      final open = _openSeasons.contains(i);
      out.add(Container(
        margin: const EdgeInsets.only(bottom: 10),
        decoration: BoxDecoration(color: AT.card, borderRadius: BorderRadius.circular(12), border: Border.all(color: AT.cardBorder)),
        child: Column(children: [
          InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: () => setState(() => open ? _openSeasons.remove(i) : _openSeasons.add(i)),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
              child: Row(children: [
                const Icon(Icons.play_circle_outline, color: AT.accentLight, size: 20),
                const SizedBox(width: 10),
                Expanded(child: Text('${sn.label} — ${sn.episodes.length} قسمت',
                    style: const TextStyle(color: AT.text, fontSize: 14, fontWeight: FontWeight.w700))),
                Icon(open ? Icons.expand_less : Icons.expand_more, color: AT.textFaint),
              ]),
            ),
          ),
          if (open) ...[
            const Divider(color: AT.cardBorder, height: 1),
            ..._episodeTiles(sn.episodes, i),
            const SizedBox(height: 8),
          ],
        ]),
      ));
    }
    return out;
  }

  List<Widget> _episodeTiles(List<VodEpisode> eps, int seasonNo) {
    return [
      for (final ep in eps)
        Container(
          margin: const EdgeInsets.fromLTRB(10, 6, 10, 6),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(color: AT.surface, borderRadius: BorderRadius.circular(10), border: Border.all(color: AT.cardBorder)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (ep.episode > 0)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Text('${_tr.t('det_episode')} ${ep.episode}',
                    style: const TextStyle(color: AT.text, fontSize: 13, fontWeight: FontWeight.w800)),
              ),
            Column(children: [
              for (final q in ep.qualities)
                Container(
                  margin: const EdgeInsets.symmetric(vertical: 4),
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(color: AT.card, borderRadius: BorderRadius.circular(8)),
                  child: Row(children: [
                    Text(q.quality,
                        style: const TextStyle(color: AT.accentLight, fontSize: 12.5, fontWeight: FontWeight.w800)),
                    const Spacer(),
                    // x265 can't hardware-decode on most phones → download-only row.
                    if (!q.quality.contains('x265'))
                    InkWell(
                      onTap: () => _play(q),
                      borderRadius: BorderRadius.circular(8),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(
                            color: AT.accentDark.withOpacity(0.25),
                            borderRadius: BorderRadius.circular(8)),
                        child: Text(_tr.t('det_play'),
                            style: TextStyle(color: AT.accentLight, fontSize: 12, fontWeight: FontWeight.w700)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    InkWell(
                      onTap: () => _download(q, ep, seasonNo),
                      borderRadius: BorderRadius.circular(8),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(
                            border: Border.all(color: AT.cardBorder),
                            borderRadius: BorderRadius.circular(8)),
                        child: Text(_tr.t('det_download'),
                            style: TextStyle(color: AT.textDim, fontSize: 12)),
                      ),
                    ),
                  ]),
                ),
            ]),
          ]),
        ),
    ];
  }


  /// Short English filename: silo-S3-ep1-1080p-dubPersian-arenalive.mkv
  String _buildFilename(String title, String quality, VodEpisode ep, int seasonNo) {
    final latin = title.replaceAll(RegExp(r'[^a-zA-Z0-9]+'), ' ').trim().split(RegExp(r'\s+'));
    var slug = latin.take(3).join('-');
    if (slug.isEmpty) slug = 'video';
    final qNum = RegExp(r'(\d{3,4})p').firstMatch(quality)?.group(1);
    final srcM = RegExp(r'(WEB-?DL|WEBRip|BluRay|BDRip|HDTV|HDRip)', caseSensitive: false).firstMatch(quality);
    final src = srcM?.group(1)?.replaceAll('-', '').toLowerCase() ?? '';
    final isH265 = quality.contains('x265');
    final parts = <String>[slug];
    if (seasonNo >= 0) parts.add('S${seasonNo + 1}');
    if (ep.episode > 0) parts.add('ep${ep.episode}');
    if (qNum != null) parts.add('${qNum}p');
    if (src.isNotEmpty) parts.add(src);
    if (isH265) parts.add('x265');
    if (quality.contains('دوبله') && quality.contains('زیرنویس')) {
      parts.add('dubPersian-sub');
    } else if (quality.contains('دوبله')) {
      parts.add('dubPersian');
    } else if (quality.contains('زیرنویس')) {
      parts.add('subPersian');
    }
    parts.add('arenalive');
    return '${parts.join('-')}.mkv';
  }
  static const _ch = MethodChannel('probe_player');

   String _slug(String t) => t.toLowerCase()
      .replaceAll(RegExp(r'[^a-z0-9\u0600-\u06FF]+'), '_');

  Future<void> _download(VodQuality q, VodEpisode ep, int seasonNo) async {
    final title = _d?.title ?? widget.item.title;
    if (Platform.isWindows) {
      await _downloadWindows(q, title);
      return;
    }
    final qTag = q.quality.replaceAll(RegExp(r'\s+'), '_')
        .replaceAll('دوبله_فارسی', 'dub').replaceAll('زیرنویس', 'sub')
        .replaceAll('زیرنویس_و_دوبله', 'sub_dub');
    final id = '${_slug(title)}_${qTag}'.replaceAll('__', '_');

    // Storage choice: internal Downloads/Arena Live, or SD card (if present).
    String storage = 'internal';
    final hasSd = await _ch.invokeMethod('hasSdCard');
    if (hasSd == true) {
      final pick = await showDialog<String>(
        context: context,
        builder: (_) => AlertDialog(
          backgroundColor: AT.surface,
          title: const Text('محل ذخیره', style: TextStyle(color: AT.text, fontSize: 16)),
          content: Text('فایل در پوشه‌ی Download/Arena Live ذخیره می‌شود',
              style: const TextStyle(color: AT.textDim, fontSize: 13)),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context),
                child: Text(_tr.t('det_cancel'), style: const TextStyle(color: AT.textFaint))),
            TextButton(onPressed: () => Navigator.pop(context, 'internal'),
                child: Text(_tr.t('det_internal'), style: const TextStyle(color: AT.accentLight))),
            TextButton(onPressed: () async {
              Navigator.pop(context, 'sd_pre');
            }, child: Text(_tr.t('det_sdcard'), style: const TextStyle(color: AT.accentLight))),
          ],
        ),
      );
      if (pick == null) return;
      if (pick == 'sd_pre') {
        // One-time SAF folder pick on the SD card.
        await _ch.invokeMethod('pickDownloadDir');
        storage = 'sdcard';
      }
    }

    // Short English filename: silo-S3-ep1-dubPersian-arenalive.mkv
    final fn = _buildFilename(title, q.quality, ep, seasonNo);
    final go = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        backgroundColor: AT.surface,
        title: const Text('شروع دانلود؟', style: TextStyle(color: AT.text, fontSize: 16)),
        content: Text('$title — ${q.quality}\n\nذخیره در: ' +
            (storage == 'sdcard' ? 'کارت حافظه (پوشه انتخابی)' : 'Download/Arena Live'),
            style: const TextStyle(color: AT.textDim, fontSize: 13)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false),
              child: Text(_tr.t('det_no'), style: const TextStyle(color: AT.textFaint))),
          TextButton(onPressed: () => Navigator.pop(context, true),
              child: Text(_tr.t('det_start'), style: const TextStyle(color: AT.accentLight))),
        ],
      ),
    );
    if (go != true) return;
    try {
      await _ch.invokeMethod('download', {
        'id': id,
        'url': q.url,
        'title': '$title — ${q.quality}',
        'filename': fn,
        'storage': storage,
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text('دانلود شروع شد: $title — ${q.quality}',
              style: const TextStyle(fontSize: 13)),
          backgroundColor: AT.surface,
        ));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text(_tr.t('det_failed'), style: const TextStyle(fontSize: 13)),
          backgroundColor: AT.surface,
        ));
      }
    }
  }

  /// Windows download: native "Save As" dialog (PowerShell SaveFileDialog),
  /// then stream the file with a progress dialog.
  Future<void> _downloadWindows(VodQuality q, String title) async {
    final fname = _buildFilename(title, q.quality,
        VodEpisode(episode: 0, qualities: [q]), 0);
    // Native Save-As dialog via PowerShell (no extra package needed).
    final initialDir = '${Platform.environment['USERPROFILE']!}\\Downloads';
    final ps = """
Add-Type -AssemblyName System.Windows.Forms
\$d = New-Object System.Windows.Forms.SaveFileDialog
\$d.FileName = '$fname'
\$d.InitialDirectory = '$initialDir'
\$d.Filter = 'Video (*.mkv;*.mp4)|*.mkv;*.mp4|All files (*.*)|*.*'
if (\$d.ShowDialog() -eq 'OK') { Write-Output \$d.FileName }
""";
    String? savePath;
    try {
      final out = await Process.run('powershell', ['-NoProfile', '-Command', ps]);
      final line = out.stdout.toString().trim();
      if (line.isNotEmpty) savePath = line;
    } catch (_) {}
    if (savePath == null || savePath.isEmpty) return; // user cancelled
    showDialog(context: context, barrierDismissible: false, builder: (_) =>
        const AlertDialog(backgroundColor: AT.surface,
            content: Row(children: [
              CircularProgressIndicator(color: AT.accent),
              SizedBox(width: 16),
              Text('در حال دانلود...', style: TextStyle(color: AT.text)),
            ])));
    try {
      final req = http.Request('GET', Uri.parse(q.url));
      final res = await http.Client().send(req);
      final file = File(savePath);
      final sink = file.openWrite();
      await res.stream.pipe(sink);
      await sink.close();
    } catch (_) {
      // ignore — dialog closes below
    }
    if (!mounted) return;
    Navigator.of(context, rootNavigator: true).pop();
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        backgroundColor: AT.surface,
        content: Text('ذخیره شد: $fname', style: const TextStyle(color: AT.text))));
  }

  void _play(VodQuality q) {
    final title = _d?.title ?? widget.item.title;
    if (Platform.isWindows) {
      // Desktop: in-app media_kit player.
      Navigator.push(context, MaterialPageRoute(
          builder: (_) => WindowsPlayerScreen(url: q.url, label: title)));
      return;
    }
    // VOD files play on the native PlayerActivity (mx-player style):
    // full controls (seek bar, play/pause, speed) + subtitle track support.
    _ch.invokeMethod('openNative', {
      'url': q.url,
      'label': title,
    });
  }
}
