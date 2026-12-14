import 'package:material_ui/material_ui.dart';

import 'l10n/app_localizations.dart';
import 'screens/home_screen.dart';
import 'screens/server_address_screen.dart';
import 'server/server_check.dart';
import 'server/server_settings.dart';

/// French first: it is the language used when the phone's is not supported.
const supportedLocales = [Locale('fr'), Locale('en')];

class AreaApp extends StatelessWidget {
  const AreaApp({super.key, required this.settings, required this.checker});

  final ServerSettings settings;
  final ServerChecker checker;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      onGenerateTitle: (context) => AppLocalizations.of(context).appTitle,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: supportedLocales,
      theme: _theme(Brightness.light),
      darkTheme: _theme(Brightness.dark),
      home: ListenableBuilder(
        listenable: settings,
        builder: (context, _) => switch (settings.address) {
          null => _addressScreen(),
          final address => HomeScreen(
            address: address,
            onChangeServer: () => Navigator.of(
              context,
            ).push(MaterialPageRoute<void>(builder: (_) => _addressScreen())),
          ),
        },
      ),
    );
  }

  Widget _addressScreen() =>
      ServerAddressScreen(settings: settings, checker: checker);

  static ThemeData _theme(Brightness brightness) => ThemeData(
    colorScheme: ColorScheme.fromSeed(
      seedColor: const Color(0xFF3949AB),
      brightness: brightness,
    ),
  );
}
