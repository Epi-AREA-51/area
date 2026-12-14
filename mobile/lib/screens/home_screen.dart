import 'package:material_ui/material_ui.dart';

import '../l10n/app_localizations.dart';
import '../server/server_address.dart';

/// First screen once a server is saved. Sign-in (#12) and the workflow list
/// come here; for now it shows the server and lets the user change it.
class HomeScreen extends StatelessWidget {
  const HomeScreen({
    super.key,
    required this.address,
    required this.onChangeServer,
  });

  final ServerAddress address;
  final VoidCallback onChangeServer;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.appTitle)),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Center(
            child: Column(
              spacing: 16,
              children: [
                Text(
                  l10n.homeServer(address.toString()),
                  textAlign: TextAlign.center,
                ),
                FilledButton.tonal(
                  onPressed: onChangeServer,
                  child: Text(l10n.changeServer),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
