import 'package:flutter/foundation.dart';

import '../server/server_address.dart';
import 'auth_client.dart';
import 'session_vault.dart';

/// Where the user stands with the saved server.
sealed class SessionState {
  const SessionState();
}

/// The saved session is being checked with the server.
final class SessionLoading extends SessionState {
  const SessionLoading();
}

final class SignedOut extends SessionState {
  const SignedOut();
}

final class SignedIn extends SessionState {
  const SignedIn(this.user);

  final AreaUser user;
}

/// A session is saved but the server could not confirm it: the user may
/// retry, or change server.
final class SessionCheckFailed extends SessionState {
  const SessionCheckFailed(this.failure);

  final AuthFailure failure;
}

/// The user's session with the saved server. Listeners hear when it changes.
///
/// A session belongs to one server: changing server signs the user out of
/// this app, and they sign in on the new one.
class Session extends ChangeNotifier {
  Session({required this._client, required this._vault});

  final AuthClient _client;
  final SessionVault _vault;

  SessionState _state = const SessionLoading();
  ServerAddress? _server;
  String? _cookie;

  SessionState get state => _state;

  /// The cookie to send with the requests of a signed-in user.
  String? get cookie => _cookie;

  /// Reads the session saved for [server] and checks it with the server.
  Future<void> restore(ServerAddress server) async {
    _server = server;
    _cookie = null;
    _set(const SessionLoading());
    final stored = await _vault.read();
    if (_server != server) return;
    if (stored == null || stored.server != server.toString()) {
      if (stored != null) await _vault.delete();
      _set(const SignedOut());
      return;
    }
    final check = await _client.check(server, stored.cookie);
    if (_server != server) return;
    switch (check) {
      case SessionValid(:final user):
        _cookie = stored.cookie;
        _set(SignedIn(user));
      case SessionExpired():
        await _vault.delete();
        _set(const SignedOut());
      case SessionUnchecked(:final failure):
        _set(SessionCheckFailed(failure));
    }
  }

  /// Signs in on the current server; returns why it failed, or null.
  Future<AuthFailure?> signIn({
    required String email,
    required String password,
  }) => _authenticate(
    (server) => _client.signIn(server, email: email, password: password),
  );

  /// Creates an account on the current server and signs in with it.
  Future<AuthFailure?> signUp({
    required String name,
    required String email,
    required String password,
  }) => _authenticate(
    (server) =>
        _client.signUp(server, name: name, email: email, password: password),
  );

  /// Signs out on the phone at once, then on the server if it answers: the
  /// user is never kept signed in because the network is down.
  Future<void> signOut() async {
    final server = _server;
    final cookie = _cookie;
    _cookie = null;
    await _vault.delete();
    _set(const SignedOut());
    if (server != null && cookie != null) {
      await _client.signOut(server, cookie);
    }
  }

  /// The server refused the session (expired, or signed out from another
  /// device): forget it and ask to sign in again.
  Future<void> expire() async {
    if (_cookie == null) return;
    _cookie = null;
    await _vault.delete();
    _set(const SignedOut());
  }

  Future<AuthFailure?> _authenticate(
    Future<AuthResult> Function(ServerAddress server) call,
  ) async {
    final server = _server;
    if (server == null) return AuthFailure.unreachable;
    final result = await call(server);
    if (_server != server) return AuthFailure.unreachable;
    switch (result) {
      case Authenticated(:final cookie, :final user):
        await _vault.write(
          StoredSession(server: server.toString(), cookie: cookie),
        );
        _cookie = cookie;
        _set(SignedIn(user));
        return null;
      case AuthRefused(:final failure):
        return failure;
    }
  }

  void _set(SessionState state) {
    _state = state;
    notifyListeners();
  }
}
