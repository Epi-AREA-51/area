import 'dart:async';
import 'dart:io';

import 'package:client/auth/auth_client.dart';
import 'package:client/server/server_address.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

final server = switch (ServerAddress.parse('https://area.test/api')) {
  ValidServerAddress(:final address) => address,
  InvalidServerAddress() => throw StateError('test address refused'),
};

AuthClient answering(int status, String body) => AuthClient(
  MockClient((_) async => http.Response(body, status)),
  timeout: const Duration(milliseconds: 50),
);

Future<AuthResult> signInWith(AuthClient client) =>
    client.signIn(server, email: 'ada@example.com', password: 'secret');

void main() {
  group('session cookie', () {
    test('found among several cookies, attributes dropped', () {
      expect(
        AuthClient.sessionCookieOf(
          'better-auth.dont_remember=; Max-Age=0; Path=/,'
          'better-auth.session_token=abc.def%2B; Max-Age=604800; HttpOnly',
        ),
        'better-auth.session_token=abc.def%2B',
      );
    });

    test('keeps the __Secure- prefix of an https server', () {
      expect(
        AuthClient.sessionCookieOf(
          '__Secure-better-auth.session_token=abc.def; Path=/; Secure',
        ),
        '__Secure-better-auth.session_token=abc.def',
      );
    });

    test('absent', () {
      expect(AuthClient.sessionCookieOf(null), isNull);
      expect(AuthClient.sessionCookieOf('theme=dark; Path=/'), isNull);
    });
  });

  test('sends JSON to the server path with the app origin', () async {
    late http.Request sent;
    await AuthClient(
      MockClient((request) async {
        sent = request;
        return http.Response('{}', 500);
      }),
    ).signIn(server, email: 'ada@example.com', password: 'secret');

    expect(sent.method, 'POST');
    expect(sent.url.toString(), 'https://area.test/api/auth/sign-in/email');
    expect(sent.headers['origin'], appOrigin);
    expect(sent.headers['content-type'], startsWith('application/json'));
    expect(sent.headers.containsKey('cookie'), isFalse);
  });

  group('sorts the refusals', () {
    for (final (status, body, failure) in [
      (
        401,
        '{"code":"INVALID_EMAIL_OR_PASSWORD"}',
        AuthFailure.wrongCredentials,
      ),
      (401, 'Unauthorized', AuthFailure.wrongCredentials),
      (
        422,
        '{"code":"USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"}',
        AuthFailure.emailTaken,
      ),
      (429, '{}', AuthFailure.tooManyAttempts),
      (400, '{"code":"PASSWORD_TOO_SHORT"}', AuthFailure.invalidInput),
      (500, 'Internal Server Error', AuthFailure.server),
      (200, '<html></html>', AuthFailure.server),
      (200, '{"user":{"name":"Ada","email":"a@b.c"}}', AuthFailure.server),
    ]) {
      test('$status $body', () async {
        final result = await signInWith(answering(status, body));
        expect(result, isA<AuthRefused>());
        expect((result as AuthRefused).failure, failure);
      });
    }

    test('no network', () async {
      final client = AuthClient(
        MockClient((_) => throw const SocketException('No route to host')),
      );
      expect(
        ((await signInWith(client)) as AuthRefused).failure,
        AuthFailure.unreachable,
      );
    });

    test('no answer in time', () async {
      final client = AuthClient(
        MockClient((_) => Completer<http.Response>().future),
        timeout: const Duration(milliseconds: 10),
      );
      expect(
        ((await signInWith(client)) as AuthRefused).failure,
        AuthFailure.unreachable,
      );
    });
  });

  group('checks a session', () {
    Future<SessionCheck> check(int status, String body) =>
        answering(status, body).check(server, 'better-auth.session_token=x');

    test('valid', () async {
      final result = await check(
        200,
        '{"session":{},"user":{"name":"Ada","email":"ada@example.com"}}',
      );
      expect((result as SessionValid).user.name, 'Ada');
    });

    test('unknown to the server', () async {
      expect(await check(200, 'null'), isA<SessionExpired>());
      expect(await check(401, '{}'), isA<SessionExpired>());
    });

    test('not confirmed', () async {
      expect(await check(502, 'Bad Gateway'), isA<SessionUnchecked>());
      expect(await check(200, '<html></html>'), isA<SessionUnchecked>());
    });

    test('sends the cookie', () async {
      late http.Request sent;
      await AuthClient(
        MockClient((request) async {
          sent = request;
          return http.Response('null', 200);
        }),
      ).check(server, 'better-auth.session_token=x');
      expect(sent.url.path, '/api/auth/get-session');
      expect(sent.headers['cookie'], 'better-auth.session_token=x');
    });
  });
}
