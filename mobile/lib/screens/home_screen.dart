import 'package:material_ui/material_ui.dart';

import '../auth/auth_client.dart';
import '../l10n/app_localizations.dart';
import '../server/server_address.dart';

/// First screen of a signed-in user. The workflow list (#30) comes here; for
/// now it shows who is signed in and on which server.
class HomeScreen extends StatelessWidget {
  const HomeScreen({
    super.key,
    required this.address,
    required this.user,
    required this.onSignOut,
    required this.onChangeServer,
  });

  final ServerAddress address;
  final AreaUser user;
  final VoidCallback onSignOut;
  final VoidCallback onChangeServer;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.appTitle)),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 16,
                children: [
                  Text(
                    l10n.signedInAs(user.name),
                    style: theme.textTheme.titleLarge,
                    textAlign: TextAlign.center,
                  ),
                  Text(user.email, textAlign: TextAlign.center),
                  Text(
                    l10n.homeServer(address.toString()),
                    style: theme.textTheme.bodySmall,
                    textAlign: TextAlign.center,
                  ),
                  FilledButton.tonal(
                    onPressed: onSignOut,
                    child: Text(l10n.signOut),
                  ),
                  TextButton(
                    onPressed: onChangeServer,
                    child: Text(l10n.changeServer),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
