import 'package:flutter/material.dart';
import '../theme.dart';

/// Animated intro / splash: pulsing glowing logo mark on the void-dark
/// background with the app name fading in — plays once at launch.
class IntroScreen extends StatefulWidget {
  final Widget child; // the screen to reveal after the intro
  const IntroScreen({super.key, required this.child});
  @override
  State<IntroScreen> createState() => _IntroScreenState();
}

class _IntroScreenState extends State<IntroScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1800))..forward();
  late final Animation<double> _glow = CurvedAnimation(parent: _c, curve: const Interval(0.0, 0.6, curve: Curves.easeOut));
  late final Animation<double> _title = CurvedAnimation(parent: _c, curve: const Interval(0.35, 0.8, curve: Curves.easeOut));

  @override
  void initState() {
    super.initState();
    Future.delayed(const Duration(milliseconds: 2000), () {
      if (mounted) Navigator.of(context).pushReplacement(PageRouteBuilder(
        transitionDuration: const Duration(milliseconds: 450),
        pageBuilder: (_, __, ___) => widget.child,
        transitionsBuilder: (_, a, __, child) => FadeTransition(opacity: a, child: child),
      ));
    });
  }

  @override
  void dispose() { _c.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AT.bg,
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            // Glowing logo mark: gradient play-bolt in a rounded square
            AnimatedBuilder(
              animation: _glow,
              builder: (_, __) => Container(
                width: 96 + 40 * _glow.value,
                height: 96 + 40 * _glow.value,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                      color: AT.accentDark.withOpacity(0.45 * _glow.value),
                      blurRadius: 60 + 50 * _glow.value,
                      spreadRadius: 6 + 14 * _glow.value),
                  ],
                ),
                child: Center(
                  child: Container(
                    width: 92, height: 92,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft, end: Alignment.bottomRight,
                        colors: [AT.accentLight, AT.accentDark]),
                      borderRadius: BorderRadius.circular(26),
                      border: Border.all(color: Colors.white.withOpacity(0.18)),
                    ),
                    child: const Icon(Icons.play_arrow_rounded, color: Colors.white, size: 56),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 28),
            // App name
            FadeTransition(
              opacity: _title,
              child: SlideTransition(
                position: Tween<Offset>(begin: const Offset(0, 0.25), end: Offset.zero).animate(_title),
                child: RichText(
                  text: const TextSpan(children: [
                    TextSpan(text: 'ARENA', style: TextStyle(
                        color: AT.text, fontSize: 34, fontWeight: FontWeight.w900, letterSpacing: 4)),
                    TextSpan(text: 'LIVE', style: TextStyle(
                        color: AT.accentLight, fontSize: 34, fontWeight: FontWeight.w900, letterSpacing: 4)),
                  ]),
                ),
              ),
            ),
            const SizedBox(height: 8),
            FadeTransition(
              opacity: _title,
              child: const Text('Live Sports · Everywhere',
                  style: TextStyle(color: AT.textFaint, fontSize: 13, letterSpacing: 2)),
            ),
          ],
        ),
      ),
    );
  }
}
