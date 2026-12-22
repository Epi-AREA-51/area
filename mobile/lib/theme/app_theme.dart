import 'package:material_ui/material_ui.dart';

import 'tokens.g.dart';

/// The design tokens' colours for [brightness].
AreaPalette areaPalette(Brightness brightness) =>
    brightness == Brightness.light ? AreaPalette.light : AreaPalette.dark;

/// The colours of the current theme, for what Material has no role for (the
/// fun colours of the service badges…).
AreaPalette paletteOf(BuildContext context) =>
    areaPalette(Theme.of(context).brightness);

/// The app's Material theme, built from the design tokens in tokens.g.dart.
ThemeData areaTheme(Brightness brightness) {
  final p = areaPalette(brightness);

  // Light primary is a darker blue with white text: it is also a text colour.
  final scheme = ColorScheme(
    brightness: brightness,
    primary: p.primary,
    onPrimary: p.primaryForeground,
    secondary: p.secondary,
    onSecondary: p.secondaryForeground,
    secondaryContainer: p.secondary,
    onSecondaryContainer: p.secondaryForeground,
    tertiary: p.funPink,
    onTertiary: p.primaryForeground,
    error: p.destructive,
    onError: p.background,
    surface: p.background,
    onSurface: p.foreground,
    onSurfaceVariant: p.mutedForeground,
    surfaceContainerLowest: p.background,
    surfaceContainerLow: p.card,
    surfaceContainer: p.card,
    surfaceContainerHigh: p.card,
    surfaceContainerHighest: p.secondary,
    outline: p.input,
    outlineVariant: p.border,
  );

  // Coiny only from 22 px up: below that its letters clog. Smaller titles
  // (list tiles, dialogs) stay in the body font.
  const textTheme = TextTheme(
    displayLarge: AreaType.display,
    displayMedium: AreaType.h1,
    headlineLarge: AreaType.h1,
    headlineMedium: AreaType.h2,
    headlineSmall: AreaType.h3,
    titleLarge: AreaType.h3,
    titleMedium: AreaType.label,
    titleSmall: AreaType.label,
    bodyLarge: AreaType.body,
    bodyMedium: AreaType.bodySmall,
    bodySmall: AreaType.bodySmall,
    labelLarge: AreaType.labelButton,
    labelMedium: AreaType.label,
    labelSmall: AreaType.label,
  );

  const buttonSize = Size(64, 48);
  const buttonPadding = EdgeInsets.symmetric(horizontal: AreaSpace.s6);

  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: p.background,
    fontFamily: AreaFont.body,
    textTheme: textTheme.apply(
      bodyColor: p.foreground,
      displayColor: p.foreground,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        shape: const StadiumBorder(),
        minimumSize: buttonSize,
        padding: buttonPadding,
        textStyle: AreaType.labelButton,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        shape: const StadiumBorder(),
        minimumSize: buttonSize,
        padding: buttonPadding,
        textStyle: AreaType.labelButton,
        side: BorderSide(color: p.input, width: 1.5),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        shape: const StadiumBorder(),
        minimumSize: buttonSize,
        textStyle: AreaType.labelButton,
      ),
    ),
    cardTheme: CardThemeData(
      color: p.card,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AreaRadius.lg),
      ),
    ),
    // Pill fields suit single-line inputs. A multi-line field should
    // override the border with AreaRadius.md.
    inputDecorationTheme: InputDecorationThemeData(
      contentPadding: const EdgeInsets.symmetric(
        horizontal: AreaSpace.s6,
        vertical: AreaSpace.s3,
      ),
      border: _pill(p.input, 1.5),
      enabledBorder: _pill(p.input, 1.5),
      focusedBorder: _pill(p.ring, 2.5),
      errorBorder: _pill(p.destructive, 2.5),
      focusedErrorBorder: _pill(p.destructive, 2.5),
    ),
  );
}

OutlineInputBorder _pill(Color color, double width) => OutlineInputBorder(
  borderRadius: BorderRadius.circular(AreaRadius.full),
  borderSide: BorderSide(color: color, width: width),
);
