import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api.dart';
import '../i18n.dart';
import '../theme.dart';

/// Custom promo banners from the admin panel (arena_live_app_banners),
/// served via /api/app/feed → banners[]. Full-bleed edge-to-edge slider
/// with gradient scrim, title/subtitle overlay, auto-cycling + dots.
/// Falls back to hiding itself when the admin hasn't added banners yet.
class MatchesSlider extends StatefulWidget {
  final List<AppBanner> banners;
  final AppLocale locale;
  const MatchesSlider({super.key, required this.banners, required this.locale});
  @override
  State<MatchesSlider> createState() => _MatchesSliderState();
}

class _MatchesSliderState extends State<MatchesSlider> {
  final _controller = PageController();
  int _page = 0;

  @override
  void initState() {
    super.initState();
    _controller.addListener(() {
      final p = _controller.page?.round() ?? 0;
      if (p != _page && mounted) setState(() => _page = p);
    });
    _autoAdvance();
  }

  Future<void> _autoAdvance() async {
    await Future.delayed(const Duration(seconds: 5));
    if (!mounted) return;
    final n = widget.banners.length;
    if (n > 1 && _controller.hasClients) {
      final next = (_page + 1) % n;
      await _controller.animateToPage(next,
          duration: const Duration(milliseconds: 500), curve: Curves.easeOutCubic);
    }
    _autoAdvance();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final slides = widget.banners;
    if (slides.isEmpty) return const SizedBox.shrink();

    return Column(
      children: [
        SizedBox(
          height: 190,
          child: PageView.builder(
            controller: _controller,
            itemCount: slides.length,
            itemBuilder: (_, i) {
              final b = slides[i];
              return GestureDetector(
                onTap: b.link != null && b.link!.isNotEmpty
                    ? () => launchUrl(Uri.parse(b.link!), mode: LaunchMode.externalApplication)
                    : null,
                child: Container(
                  color: AT.card,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (b.image.isNotEmpty)
                        CachedNetworkImage(imageUrl: Api.imageUrl(b.image), fit: BoxFit.cover,
                            errorWidget: (_, __, ___) => const SizedBox.shrink()),
                      // Scrim gradient like the site hero.
                      Container(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            stops: const [0.35, 1.0],
                            colors: [Colors.transparent, AT.bg.withOpacity(0.92)],
                          ),
                        ),
                      ),
                      Positioned(
                        left: 14,
                        right: 14,
                        bottom: 12,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(b.title,
                                maxLines: 1, overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    color: AT.text, fontWeight: FontWeight.bold, fontSize: 18,
                                    shadows: [Shadow(blurRadius: 8, color: Colors.black54)])),
                            if (b.subtitle != null && b.subtitle!.isNotEmpty) ...[
                              const SizedBox(height: 3),
                              Text(b.subtitle!,
                                  maxLines: 1, overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(color: AT.textDim, fontSize: 13)),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: List.generate(slides.length, (i) => AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            width: i == _page ? 20 : 6,
            height: 6,
            margin: const EdgeInsets.symmetric(horizontal: 3),
            decoration: BoxDecoration(
              color: i == _page ? AT.accent : AT.cardBorder,
              borderRadius: BorderRadius.circular(3),
            ),
          )),
        ),
      ],
    );
  }
}
