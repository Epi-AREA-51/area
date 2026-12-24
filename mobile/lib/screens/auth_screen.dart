import 'package:material_ui/material_ui.dart';

import '../auth/credentials.dart';
import '../auth/session.dart';
import '../l10n/app_localizations.dart';
import '../l10n/auth_messages.dart';
import '../server/server_address.dart';
import '../widgets/announce.dart';
import '../widgets/progress_label.dart';

enum AuthMode { signIn, signUp }

/// Signs in, or creates an account, on the saved server (#12). Shown when no
/// session is saved; the sign-up form is pushed from the sign-in one.
class AuthScreen extends StatefulWidget {
  const AuthScreen({
    super.key,
    required this.mode,
    required this.session,
    required this.server,
    required this.onChangeServer,
  });

  final AuthMode mode;
  final Session session;
  final ServerAddress server;
  final VoidCallback onChangeServer;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  CredentialError? _nameError;
  CredentialError? _emailError;
  CredentialError? _passwordError;
  String? _failure;
  bool _submitting = false;
  bool _showPassword = false;

  bool get _signUp => widget.mode == AuthMode.signUp;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) return;
    final l10n = AppLocalizations.of(context);
    setState(() {
      _nameError = _signUp ? checkName(_name.text) : null;
      _emailError = checkEmail(_email.text);
      _passwordError = _signUp
          ? checkNewPassword(_password.text)
          : checkPassword(_password.text);
      _failure = null;
    });
    final firstError = _nameError ?? _emailError ?? _passwordError;
    if (firstError != null) {
      announce(context, l10n.credentialError(firstError));
      return;
    }
    setState(() => _submitting = true);
    announce(context, l10n.authSubmitting);
    final email = _email.text.trim();
    final failure = _signUp
        ? await widget.session.signUp(
            name: _name.text.trim(),
            email: email,
            password: _password.text,
          )
        : await widget.session.signIn(email: email, password: _password.text);
    if (!mounted) return;
    if (failure == null) {
      // Signed in: the app now shows the home screen under the forms.
      Navigator.of(context).popUntil((route) => route.isFirst);
      return;
    }
    final message = l10n.authFailure(failure);
    setState(() {
      _submitting = false;
      _failure = message;
    });
    announce(context, message);
  }

  void _switchMode() {
    if (_signUp) {
      Navigator.of(context).maybePop();
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => AuthScreen(
          mode: AuthMode.signUp,
          session: widget.session,
          server: widget.server,
          onChangeServer: widget.onChangeServer,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    String? errorText(CredentialError? error) =>
        error == null ? null : l10n.credentialError(error);
    return Scaffold(
      appBar: AppBar(
        title: Text(_signUp ? l10n.signUpTitle : l10n.signInTitle),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: AutofillGroup(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 16,
                  children: [
                    Text(_signUp ? l10n.signUpIntro : l10n.signInIntro),
                    if (_signUp)
                      TextField(
                        controller: _name,
                        readOnly: _submitting,
                        textCapitalization: TextCapitalization.words,
                        textInputAction: TextInputAction.next,
                        autofillHints: const [AutofillHints.name],
                        onChanged: (_) => setState(() => _nameError = null),
                        decoration: InputDecoration(
                          border: const OutlineInputBorder(),
                          labelText: l10n.nameLabel,
                          errorText: errorText(_nameError),
                          errorMaxLines: 3,
                        ),
                      ),
                    TextField(
                      controller: _email,
                      readOnly: _submitting,
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      autocorrect: false,
                      enableSuggestions: false,
                      autofillHints: const [AutofillHints.email],
                      onChanged: (_) => setState(() => _emailError = null),
                      decoration: InputDecoration(
                        border: const OutlineInputBorder(),
                        labelText: l10n.emailLabel,
                        errorText: errorText(_emailError),
                        errorMaxLines: 3,
                      ),
                    ),
                    TextField(
                      controller: _password,
                      readOnly: _submitting,
                      obscureText: !_showPassword,
                      keyboardType: TextInputType.visiblePassword,
                      textInputAction: TextInputAction.done,
                      autocorrect: false,
                      enableSuggestions: false,
                      autofillHints: [
                        _signUp
                            ? AutofillHints.newPassword
                            : AutofillHints.password,
                      ],
                      onChanged: (_) => setState(() => _passwordError = null),
                      onSubmitted: (_) => _submit(),
                      decoration: InputDecoration(
                        border: const OutlineInputBorder(),
                        labelText: l10n.passwordLabel,
                        helperText: _signUp
                            ? l10n.newPasswordHelper(passwordMinLength)
                            : null,
                        errorText: errorText(_passwordError),
                        errorMaxLines: 3,
                        suffixIcon: IconButton(
                          tooltip: _showPassword
                              ? l10n.hidePassword
                              : l10n.showPassword,
                          onPressed: () =>
                              setState(() => _showPassword = !_showPassword),
                          icon: Icon(
                            _showPassword
                                ? Icons.visibility_off
                                : Icons.visibility,
                          ),
                        ),
                      ),
                    ),
                    if (_failure case final failure?)
                      Text(
                        failure,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.error,
                        ),
                      ),
                    FilledButton(
                      onPressed: _submitting ? null : _submit,
                      child: _submitting
                          ? ProgressLabel(label: l10n.authSubmitting)
                          : Text(
                              _signUp ? l10n.signUpButton : l10n.signInButton,
                            ),
                    ),
                    TextButton(
                      onPressed: _submitting ? null : _switchMode,
                      child: Text(
                        _signUp ? l10n.goToSignIn : l10n.goToSignUp,
                        textAlign: TextAlign.center,
                      ),
                    ),
                    const Divider(),
                    Text(
                      l10n.homeServer(widget.server.toString()),
                      style: theme.textTheme.bodySmall,
                      textAlign: TextAlign.center,
                    ),
                    TextButton(
                      onPressed: _submitting ? null : widget.onChangeServer,
                      child: Text(l10n.changeServer),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
