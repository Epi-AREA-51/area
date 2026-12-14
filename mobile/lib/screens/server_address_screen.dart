import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';

import '../l10n/app_localizations.dart';
import '../l10n/server_messages.dart';
import '../server/server_address.dart';
import '../server/server_check.dart';
import '../server/server_settings.dart';

/// Lets the user type the server address, checks it and saves it (ADR 0006).
class ServerAddressScreen extends StatefulWidget {
  const ServerAddressScreen({
    super.key,
    required this.settings,
    required this.checker,
  });

  final ServerSettings settings;
  final ServerChecker checker;

  @override
  State<ServerAddressScreen> createState() => _ServerAddressScreenState();
}

class _ServerAddressScreenState extends State<ServerAddressScreen> {
  late final _address = TextEditingController(
    text: widget.settings.address?.toString(),
  );
  String? _error;
  bool _checking = false;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _connect() async {
    if (_checking) return;
    final l10n = AppLocalizations.of(context);
    switch (ServerAddress.parse(_address.text)) {
      case InvalidServerAddress(:final error):
        _showError(l10n.addressError(error));
      case ValidServerAddress(:final address):
        setState(() {
          _checking = true;
          _error = null;
        });
        _announce(l10n.checkingServer);
        await _check(address, l10n);
    }
  }

  Future<void> _check(ServerAddress address, AppLocalizations l10n) async {
    final result = await widget.checker.check(address);
    if (!mounted) return;
    final message = l10n.checkResult(result, address, widget.checker.timeout);
    if (!result.isAreaServer) {
      setState(() => _checking = false);
      _showError(message);
      return;
    }
    // Saving replaces this screen on first launch, so look these up first.
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    await widget.settings.save(address);
    messenger.showSnackBar(SnackBar(content: Text(message)));
    await navigator.maybePop();
  }

  void _showError(String message) {
    setState(() => _error = message);
    _announce(message);
  }

  void _announce(String message) => SemanticsService.sendAnnouncement(
    View.of(context),
    message,
    Directionality.of(context),
  );

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final unencrypted = switch (ServerAddress.parse(_address.text)) {
      ValidServerAddress(:final address) => !address.isEncrypted,
      InvalidServerAddress() => false,
    };
    return Scaffold(
      appBar: AppBar(title: Text(l10n.serverAddressTitle)),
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
                  Text(l10n.serverAddressIntro),
                  TextField(
                    controller: _address,
                    readOnly: _checking,
                    keyboardType: TextInputType.url,
                    textInputAction: TextInputAction.go,
                    autocorrect: false,
                    enableSuggestions: false,
                    autofillHints: const [AutofillHints.url],
                    onChanged: (_) => setState(() => _error = null),
                    onSubmitted: (_) => _connect(),
                    decoration: InputDecoration(
                      border: const OutlineInputBorder(),
                      labelText: l10n.serverAddressLabel,
                      hintText: l10n.serverAddressHint,
                      helperText: unencrypted
                          ? l10n.serverAddressNotEncrypted
                          : null,
                      helperMaxLines: 4,
                      errorText: _error,
                      errorMaxLines: 4,
                    ),
                  ),
                  Text(
                    l10n.serverAddressEmulatorTip,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  FilledButton(
                    onPressed: _checking ? null : _connect,
                    child: _checking
                        ? _Progress(label: l10n.checkingServer)
                        : Text(l10n.connectButton),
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

class _Progress extends StatelessWidget {
  const _Progress({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: 12,
    children: [
      const SizedBox.square(
        dimension: 16,
        child: CircularProgressIndicator(strokeWidth: 2),
      ),
      Flexible(child: Text(label)),
    ],
  );
}
