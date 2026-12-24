import 'package:material_ui/material_ui.dart';

import '../l10n/app_localizations.dart';
import '../server/server_address.dart';

/// Shown while the saved session is checked with the server.
class SessionLoadingScreen extends StatelessWidget {
  const SessionLoadingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.appTitle)),
      body: Center(
        child: Semantics(
          liveRegion: true,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            spacing: 16,
            children: [
              const CircularProgressIndicator(),
              Text(l10n.checkingSession),
            ],
          ),
        ),
      ),
    );
  }
}

/// A session is saved, but the server did not confirm it: retry, or change
/// server. The session is kept, since it may still be valid.
class SessionProblemScreen extends StatelessWidget {
  const SessionProblemScreen({
    super.key,
    required this.server,
    required this.message,
    required this.onRetry,
    required this.onChangeServer,
  });

  final ServerAddress server;
  final String message;
  final VoidCallback onRetry;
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
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 16,
                children: [
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      '${l10n.sessionCheckFailed} $message',
                      textAlign: TextAlign.center,
                    ),
                  ),
                  Text(
                    l10n.homeServer(server.toString()),
                    style: Theme.of(context).textTheme.bodySmall,
                    textAlign: TextAlign.center,
                  ),
                  FilledButton(onPressed: onRetry, child: Text(l10n.retry)),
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
