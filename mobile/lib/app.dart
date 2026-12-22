import 'package:material_ui/material_ui.dart';

import 'auth/session.dart';
import 'l10n/app_localizations.dart';
import 'l10n/auth_messages.dart';
import 'screens/auth_screen.dart';
import 'screens/server_address_screen.dart';
import 'screens/session_screens.dart';
import 'screens/workflow_list_screen.dart';
import 'server/server_address.dart';
import 'server/server_check.dart';
import 'server/server_settings.dart';
import 'theme/app_theme.dart';
import 'workflows/workflow_api.dart';

/// French first: it is the language used when the phone's is not supported.
const supportedLocales = [Locale('fr'), Locale('en')];

/// The app: a server address first, then a session on that server, then the
/// signed-in screens. Changing the address checks the session again.
class AreaApp extends StatefulWidget {
  const AreaApp({
    super.key,
    required this.settings,
    required this.checker,
    required this.session,
    required this.workflows,
  });

  final ServerSettings settings;
  final ServerChecker checker;
  final Session session;
  final WorkflowApi workflows;

  @override
  State<AreaApp> createState() => _AreaAppState();
}

class _AreaAppState extends State<AreaApp> {
  final _messenger = GlobalKey<ScaffoldMessengerState>();
  ServerAddress? _server;

  @override
  void initState() {
    super.initState();
    widget.settings.addListener(_serverChanged);
    _serverChanged();
  }

  @override
  void dispose() {
    widget.settings.removeListener(_serverChanged);
    super.dispose();
  }

  void _serverChanged() {
    final address = widget.settings.address;
    if (address == null || address == _server) return;
    _server = address;
    widget.session.restore(address);
  }

  Future<void> _signOut(BuildContext context) async {
    final message = AppLocalizations.of(context).signedOut;
    await widget.session.signOut();
    _tell(message);
  }

  Future<void> _sessionEnded(BuildContext context) async {
    final message = AppLocalizations.of(context).sessionEnded;
    await widget.session.expire();
    _tell(message);
  }

  void _tell(String message) => _messenger.currentState
    ?..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      scaffoldMessengerKey: _messenger,
      onGenerateTitle: (context) => AppLocalizations.of(context).appTitle,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: supportedLocales,
      theme: areaTheme(Brightness.light),
      darkTheme: areaTheme(Brightness.dark),
      home: ListenableBuilder(
        listenable: Listenable.merge([widget.settings, widget.session]),
        builder: (context, _) {
          final address = widget.settings.address;
          if (address == null) return _addressScreen();
          void changeServer() => Navigator.of(context)
              .push(MaterialPageRoute<void>(builder: (_) => _addressScreen()));
          return switch (widget.session.state) {
            SessionLoading() => const SessionLoadingScreen(),
            SessionCheckFailed(:final failure) => SessionProblemScreen(
              server: address,
              message: AppLocalizations.of(context).authFailure(failure),
              onRetry: () => widget.session.restore(address),
              onChangeServer: changeServer,
            ),
            SignedOut() => AuthScreen(
              mode: AuthMode.signIn,
              session: widget.session,
              server: address,
              onChangeServer: changeServer,
            ),
            SignedIn(:final user) => WorkflowListScreen(
              // A new session starts from a fresh list.
              key: ValueKey(widget.session.cookie),
              api: widget.workflows,
              server: address,
              cookie: widget.session.cookie!,
              user: user,
              onSessionEnded: () => _sessionEnded(context),
              onSignOut: () => _signOut(context),
              onChangeServer: changeServer,
            ),
          };
        },
      ),
    );
  }

  Widget _addressScreen() =>
      ServerAddressScreen(settings: widget.settings, checker: widget.checker);
}
