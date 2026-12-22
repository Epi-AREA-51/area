import 'package:flutter/painting.dart';

import '../theme/tokens.g.dart';

/// How a service is written, from the prefix of its step types
/// (`github.pr_opened` → `github`): the plugins in plugins/.
String serviceName(String service) => switch (service) {
  'github' => 'GitHub',
  'discord' => 'Discord',
  'gmail' => 'Gmail',
  '' => service,
  _ => service[0].toUpperCase() + service.substring(1),
};

/// The badge colour of a service: one fun colour each, green for the others.
Color serviceColor(AreaPalette palette, String service) => switch (service) {
  'github' => palette.funBlue,
  'discord' => palette.funPink,
  'gmail' => palette.funOrange,
  _ => palette.funGreen,
};

/// The text on a fun colour: the light theme's ink in both themes, the fun
/// colours being as bright in both.
const funInk = Color(0xFF0B0B0C);
