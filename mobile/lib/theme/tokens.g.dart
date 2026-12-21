// GENERATED FILE, do not edit. Change design/tokens.json, then run
// `node design/build-tokens.mjs` from the repository root.

import 'package:flutter/painting.dart';

/// Semantic colours, one set per brightness. Names follow the web's CSS
/// variables in web/src/tokens.css.
final class AreaPalette {
  const AreaPalette({
    required this.background,
    required this.foreground,
    required this.card,
    required this.cardForeground,
    required this.primary,
    required this.primaryForeground,
    required this.secondary,
    required this.secondaryForeground,
    required this.mutedForeground,
    required this.border,
    required this.input,
    required this.ring,
    required this.destructive,
    required this.kindTrigger,
    required this.kindCondition,
    required this.kindReaction,
    required this.funPink,
    required this.funOrange,
    required this.funGreen,
    required this.funBlue,
  });

  final Color background;
  final Color foreground;
  final Color card;
  final Color cardForeground;
  final Color primary;
  final Color primaryForeground;
  final Color secondary;
  final Color secondaryForeground;
  final Color mutedForeground;
  final Color border;
  final Color input;
  final Color ring;
  final Color destructive;
  final Color kindTrigger;
  final Color kindCondition;
  final Color kindReaction;
  final Color funPink;
  final Color funOrange;
  final Color funGreen;
  final Color funBlue;

  static const light = AreaPalette(
    background: Color(0xFFFFFFFF),
    foreground: Color(0xFF0B0B0C),
    card: Color(0xFFF6F6F4),
    cardForeground: Color(0xFF0B0B0C),
    primary: Color(0xFF1F5BE0),
    primaryForeground: Color(0xFFFFFFFF),
    secondary: Color(0xFFEDEDEA),
    secondaryForeground: Color(0xFF0B0B0C),
    mutedForeground: Color(0xFF6B6B70),
    border: Color(0xFFDDDDD8),
    input: Color(0xFF8E8E94),
    ring: Color(0xFF3D7BFF),
    destructive: Color(0xFFB42318),
    kindTrigger: Color(0xFF3D7BFF),
    kindCondition: Color(0xFFFF9F1C),
    kindReaction: Color(0xFF2BC48A),
    funPink: Color(0xFFFF5C8A),
    funOrange: Color(0xFFFF9F1C),
    funGreen: Color(0xFF2BC48A),
    funBlue: Color(0xFF3D7BFF),
  );

  static const dark = AreaPalette(
    background: Color(0xFF0B0B0C),
    foreground: Color(0xFFF6F6F4),
    card: Color(0xFF161618),
    cardForeground: Color(0xFFF6F6F4),
    primary: Color(0xFF3D7BFF),
    primaryForeground: Color(0xFF0B0B0C),
    secondary: Color(0xFF232326),
    secondaryForeground: Color(0xFFF6F6F4),
    mutedForeground: Color(0xFFA6A6AD),
    border: Color(0xFF232326),
    input: Color(0xFF6B6B70),
    ring: Color(0xFF3D7BFF),
    destructive: Color(0xFFFF6B5E),
    kindTrigger: Color(0xFF3D7BFF),
    kindCondition: Color(0xFFFF9F1C),
    kindReaction: Color(0xFF2BC48A),
    funPink: Color(0xFFFF5C8A),
    funOrange: Color(0xFFFF9F1C),
    funGreen: Color(0xFF2BC48A),
    funBlue: Color(0xFF3D7BFF),
  );
}

/// Spacing, in logical pixels.
abstract final class AreaSpace {
  static const double s1 = 4;
  static const double s2 = 8;
  static const double s3 = 12;
  static const double s4 = 16;
  static const double s6 = 24;
  static const double s8 = 32;
  static const double s12 = 48;
}

/// Corner radii, in logical pixels. `full` makes a pill.
abstract final class AreaRadius {
  static const double sm = 12;
  static const double md = 16;
  static const double lg = 24;
  static const double xl = 32;
  static const double full = 9999;
}

/// Font families, declared under `flutter: fonts:` in pubspec.yaml.
abstract final class AreaFont {
  static const title = 'Coiny';
  static const body = 'Fredoka';
}

/// Text styles, without colour: the theme adds it. Fredoka is a variable
/// font: Flutter needs the weight as a font variation too.
abstract final class AreaType {
  static const display = TextStyle(
    fontFamily: AreaFont.title,
    fontWeight: FontWeight.w400,
    fontVariations: [FontVariation('wght', 400)],
    fontSize: 56,
    height: 60 / 56,
  );

  static const h1 = TextStyle(
    fontFamily: AreaFont.title,
    fontWeight: FontWeight.w400,
    fontVariations: [FontVariation('wght', 400)],
    fontSize: 40,
    height: 44 / 40,
  );

  static const h2 = TextStyle(
    fontFamily: AreaFont.title,
    fontWeight: FontWeight.w400,
    fontVariations: [FontVariation('wght', 400)],
    fontSize: 28,
    height: 32 / 28,
  );

  static const h3 = TextStyle(
    fontFamily: AreaFont.title,
    fontWeight: FontWeight.w400,
    fontVariations: [FontVariation('wght', 400)],
    fontSize: 22,
    height: 26 / 22,
  );

  static const bodyLarge = TextStyle(
    fontFamily: AreaFont.body,
    fontWeight: FontWeight.w400,
    fontVariations: [FontVariation('wght', 400)],
    fontSize: 18,
    height: 26 / 18,
  );

  static const body = TextStyle(
    fontFamily: AreaFont.body,
    fontWeight: FontWeight.w400,
    fontVariations: [FontVariation('wght', 400)],
    fontSize: 16,
    height: 24 / 16,
  );

  static const bodySmall = TextStyle(
    fontFamily: AreaFont.body,
    fontWeight: FontWeight.w400,
    fontVariations: [FontVariation('wght', 400)],
    fontSize: 14,
    height: 20 / 14,
  );

  static const labelButton = TextStyle(
    fontFamily: AreaFont.body,
    fontWeight: FontWeight.w600,
    fontVariations: [FontVariation('wght', 600)],
    fontSize: 16,
    height: 20 / 16,
  );

  static const label = TextStyle(
    fontFamily: AreaFont.body,
    fontWeight: FontWeight.w500,
    fontVariations: [FontVariation('wght', 500)],
    fontSize: 14,
    height: 20 / 14,
  );
}
