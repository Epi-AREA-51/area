import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:client/server/server_address.dart';
import 'package:client/server/server_check.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

final address = switch (ServerAddress.parse('http://area.test/api')) {
  ValidServerAddress(:final address) => address,
  InvalidServerAddress() => throw StateError('test address refused'),
};

Future<ServerCheckResult> checkAnswer(int status, String body) =>
    ServerChecker(MockClient((_) async => http.Response(body, status)))
        .check(address);

void main() {
  test('calls GET <address>/health and asks for JSON', () async {
    late http.Request sent;
    await ServerChecker(
      MockClient((request) async {
        sent = request;
        return http.Response('{"status":"ok"}', 200);
      }),
    ).check(address);
    expect(sent.method, 'GET');
    expect(sent.url.toString(), 'http://area.test/api/health');
    expect(sent.headers['accept'], 'application/json');
  });

  group('sorts the answer', () {
    for (final (status, body, expected) in [
      (200, '{"status":"ok"}', isA<ServerHealthy>()),
      (200, '{"status":"ok","checks":{"db":"up"}}', isA<ServerHealthy>()),
      (503, '{"status":"error"}', isA<ServerDegraded>()),
      (200, '<!doctype html><title>Router</title>', isA<NotAnAreaServer>()),
      (200, '{"name":"something else"}', isA<NotAnAreaServer>()),
      (200, '{"status":1}', isA<NotAnAreaServer>()),
      (200, '["ok"]', isA<NotAnAreaServer>()),
      (404, '{"status":"ok"}', isA<NotAnAreaServer>()),
      (500, '{"statusCode":500}', isA<NotAnAreaServer>()),
    ]) {
      test('$status $body', () async {
        expect(await checkAnswer(status, body), expected);
      });
    }
  });

  test('only healthy and degraded servers may be saved', () {
    expect(const ServerHealthy().isAreaServer, isTrue);
    expect(const ServerDegraded().isAreaServer, isTrue);
    expect(const NotAnAreaServer().isAreaServer, isFalse);
    expect(const ServerUnreachable().isAreaServer, isFalse);
    expect(const ServerTimedOut().isAreaServer, isFalse);
  });

  test('a failed connection is unreachable', () async {
    for (final error in [
      http.ClientException('Connection refused'),
      const SocketException('Failed host lookup'),
      const HandshakeException('bad certificate'),
    ]) {
      final checker = ServerChecker(MockClient((_) => throw error));
      expect(await checker.check(address), isA<ServerUnreachable>());
    }
  });

  test('no answer within the timeout', () async {
    final checker = ServerChecker(
      MockClient((_) => Completer<http.Response>().future),
      timeout: const Duration(milliseconds: 10),
    );
    expect(await checker.check(address), isA<ServerTimedOut>());
  });

  test('accepts the Health object described in server/openapi.json', () {
    final openapi = jsonDecode(
      File('../server/openapi.json').readAsStringSync(),
    ) as Map<String, dynamic>;
    final health = openapi['components']['schemas']['Health'];
    expect(health['required'], contains('status'));
    final body = jsonEncode({
      'status': (health['properties']['status']['enum'] as List).first,
    });
    expect(ServerChecker.classify(200, body), isA<ServerHealthy>());
  });
}
