import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Arena Live website theme (tailwind.config.ts):
/// void 950 #07090C / 900 #0B0E13 / 800 #12161D / 700 #1A1F29
/// ion 400 #A78BFA / 500 #8B5CF6 / 600 #7C3AED (accent purple)
/// signal.red #F26666 / signal.amber #F5A524 / mist #F4F6F8
class AT {
  // Backgrounds
  static const bg = Color(0xFF07090C); // void-950
  static const surface = Color(0xFF0B0E13); // void-900
  static const card = Color(0xFF12161D); // void-800
  static const cardBorder = Color(0xFF1A1F29); // void-700
  // Accent
  static const accent = Color(0xFF8B5CF6); // ion-500
  static const accentLight = Color(0xFFA78BFA); // ion-400
  static const accentDark = Color(0xFF7C3AED); // ion-600
  // Status
  static const liveRed = Color(0xFFF26666);
  static const amber = Color(0xFFF5A524);
  // Text
  static const text = Color(0xFFF4F6F8); // mist-100
  static const textDim = Color(0xFFC7CFD9); // mist-300
  static const textFaint = Color(0xFF8B95A3); // mist-500
  static const textGhost = Color(0xFF5B6472); // mist-700
  // Success
  static const ok = Color(0xFF22C55E);
}

ThemeData arenaTheme() => ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: ColorScheme.fromSeed(
        seedColor: AT.accent,
        brightness: Brightness.dark,
        surface: AT.surface,
      ),
      scaffoldBackgroundColor: AT.bg,
      appBarTheme: const AppBarTheme(
        backgroundColor: AT.bg,
        elevation: 0,
        centerTitle: false,
        systemOverlayStyle: SystemUiOverlayStyle.light,
      ),
      cardTheme: CardThemeData(
          color: AT.card,
          elevation: 0,
          shadowColor: Colors.transparent,
          shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: AT.cardBorder))),
      chipTheme: const ChipThemeData(backgroundColor: AT.card),
      tabBarTheme: const TabBarThemeData(indicatorColor: AT.accent),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: AT.accent),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AT.accent,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AT.textDim,
          side: const BorderSide(color: AT.cardBorder),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AT.surface,
        border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(12),
            borderSide: const BorderSide(color: AT.cardBorder)),
        enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(12),
            borderSide: const BorderSide(color: AT.cardBorder)),
        focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(12),
            borderSide: const BorderSide(color: AT.accent, width: 1.5)),
      ),
      dividerTheme: const DividerThemeData(color: AT.cardBorder, thickness: 1),
      splashFactory: InkRipple.splashFactory,
    );

/// Purple glow decoration used for hero cards / sliders.
BoxDecoration glowCard({double radius = 16}) => BoxDecoration(
      borderRadius: BorderRadius.circular(radius),
      border: Border.all(color: AT.accent.withOpacity(0.25)),
      boxShadow: [
        BoxShadow(color: AT.accentDark.withOpacity(0.25), blurRadius: 24, spreadRadius: -6),
      ],
    );
