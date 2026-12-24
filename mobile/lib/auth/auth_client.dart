import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../server/server_address.dart';

/// The Origin the app sends to the server. Better Auth refuses a request that
/// carries the session cookie without a trusted Origin (CSRF protection), and
/// an app has no web origin: the server trusts this one
/// (`server/src/auth/auth-config.ts`).
const appOrigin = 'area://app';

/// The signed-in user, as the server describes it.
final class AreaUser {
  const AreaUser({required this.name, required this.email});

  final String name;
  final String email;

  static AreaUser? fromJson(Object? json) {
    if (json is! Map<String, Object?>) return null;
    final name = json['name'];
    final email = json['email'];
    if (name is! String || email is! String) return null;
    return AreaUser(name: name, email: email);
  }
}

/// Why signing in or up did not succeed.
enum AuthFailure {
  /// No account with this email and password.
  wrongCredentials,

  /// Another account already uses this email.
  emailTaken,

  /// The server refused the details (an email it does not accept, a password
  /// out of its bounds).
  invalidInput,

  /// The server limits the attempts: try again in a moment.
  tooManyAttempts,

  /// No answer: no network, wrong address, timeout.
  unreachable,

  /// The server answered something this app does not understand.
  server,
}

/// Outcome of [AuthClient.signIn] and [AuthClient.signUp].
sealed class AuthResult {
  const AuthResult();
}

/// Signed in: [cookie] is the session, sent with every later request.
final class Authenticated extends AuthResult {
  const Authenticated(this.cookie, this.user);

  final String cookie;
  final AreaUser user;
}

final class AuthRefused extends AuthResult {
  const AuthRefused(this.failure);

  final AuthFailure failure;
}

/// Outcome of [AuthClient.check].
sealed class SessionCheck {
  const SessionCheck();
}

final class SessionValid extends SessionCheck {
  const SessionValid(this.user);

  final AreaUser user;
}

/// The server no longer knows the session: signed out, expired, or another
/// server secret.
final class SessionExpired extends SessionCheck {
  const SessionExpired();
}

/// The session could not be checked; it may still be valid.
final class SessionUnchecked extends SessionCheck {
  const SessionUnchecked(this.failure);

  final AuthFailure failure;
}

/// Calls the server's account routes (`/auth/*`, served by Better Auth).
///
/// The session is the cookie Better Auth sets on sign-in. The app keeps it
/// and sends it back itself: no cookie jar, so nothing else ever sees it.
class AuthClient {
  AuthClient(this._client, {this.timeout = const Duration(seconds: 10)});

  final http.Client _client;
  final Duration timeout;

  /// Names of the cookie that holds the session; `__Secure-` over https.
  static final _sessionCookie = RegExp(
    r'(?:^|,)\s*((?:__Secure-)?[\w.-]*session_token)=([^;,\s]+)',
  );

  Future<AuthResult> signIn(
    ServerAddress server, {
    required String email,
    required String password,
  }) => _authenticate(server, 'auth/sign-in/email', {
    'email': email,
    'password': password,
  });

  Future<AuthResult> signUp(
    ServerAddress server, {
    required String name,
    required String email,
    required String password,
  }) => _authenticate(server, 'auth/sign-up/email', {
    'name': name,
    'email': email,
    'password': password,
  });

  /// Asks the server who the session belongs to.
  Future<SessionCheck> check(ServerAddress server, String cookie) async {
    final http.Response response;
    try {
      response = await _client
          .get(server.resolve('auth/get-session'), headers: _headers(cookie))
          .timeout(timeout);
    } on Exception catch (error) {
      return SessionUnchecked(_failureOf(error));
    }
    if (response.statusCode == HttpStatus.unauthorized) {
      return const SessionExpired();
    }
    if (response.statusCode != HttpStatus.ok) {
      return const SessionUnchecked(AuthFailure.server);
    }
    final json = _decode(response.body);
    if (json == null) return const SessionExpired();
    if (json is! Map<String, Object?>) {
      return const SessionUnchecked(AuthFailure.server);
    }
    return switch (AreaUser.fromJson(json['user'])) {
      null => const SessionUnchecked(AuthFailure.server),
      final user => SessionValid(user),
    };
  }

  /// Ends the session on the server. Returns whether the server confirmed.
  Future<bool> signOut(ServerAddress server, String cookie) async {
    try {
      final response = await _client
          .post(
            server.resolve('auth/sign-out'),
            headers: _headers(cookie),
            body: '{}',
          )
          .timeout(timeout);
      return response.statusCode == HttpStatus.ok;
    } on Exception {
      return false;
    }
  }

  /// The `name=value` of the session cookie in a `Set-Cookie` header, which
  /// the http package joins with commas when there are several.
  static String? sessionCookieOf(String? setCookie) {
    final match = _sessionCookie.firstMatch(setCookie ?? '');
    return match == null ? null : '${match[1]}=${match[2]}';
  }

  Future<AuthResult> _authenticate(
    ServerAddress server,
    String path,
    Map<String, String> body,
  ) async {
    final http.Response response;
    try {
      response = await _client
          .post(
            server.resolve(path),
            headers: _headers(),
            body: jsonEncode(body),
          )
          .timeout(timeout);
    } on Exception catch (error) {
      return AuthRefused(_failureOf(error));
    }
    final json = _decode(response.body);
    if (response.statusCode != HttpStatus.ok) {
      final code = json is Map<String, Object?> ? json['code'] : null;
      return AuthRefused(_refusal(response.statusCode, code));
    }
    final cookie = sessionCookieOf(response.headers['set-cookie']);
    final user = json is Map<String, Object?>
        ? AreaUser.fromJson(json['user'])
        : null;
    if (cookie == null || user == null) {
      return const AuthRefused(AuthFailure.server);
    }
    return Authenticated(cookie, user);
  }

  static Map<String, String> _headers([String? cookie]) => {
    'accept': 'application/json',
    'content-type': 'application/json',
    'origin': appOrigin,
    'cookie': ?cookie,
  };

  static AuthFailure _refusal(int status, Object? code) =>
      switch ((status, code)) {
        (_, 'INVALID_EMAIL_OR_PASSWORD') ||
        (HttpStatus.unauthorized, _) => AuthFailure.wrongCredentials,
        (_, final String code) when code.startsWith('USER_ALREADY_EXISTS') =>
          AuthFailure.emailTaken,
        (HttpStatus.tooManyRequests, _) => AuthFailure.tooManyAttempts,
        (HttpStatus.badRequest || HttpStatus.unprocessableEntity, _) =>
          AuthFailure.invalidInput,
        _ => AuthFailure.server,
      };

  static AuthFailure _failureOf(Exception error) => switch (error) {
    TimeoutException() ||
    http.ClientException() ||
    IOException() => AuthFailure.unreachable,
    _ => AuthFailure.server,
  };

  static Object? _decode(String body) {
    try {
      return jsonDecode(body);
    } on FormatException {
      return const _NotJson();
    }
  }
}

/// A body that is not JSON: never null, so it is not taken for "no session".
final class _NotJson {
  const _NotJson();
}
