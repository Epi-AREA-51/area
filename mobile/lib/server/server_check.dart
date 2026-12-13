import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import 'server_address.dart';

/// What a server answered on `GET /health`.
sealed class ServerCheckResult {
  const ServerCheckResult();

  /// Whether the address belongs to an AREA server and may be saved.
  bool get isAreaServer => false;
}

/// Every dependency of the server is up.
final class ServerHealthy extends ServerCheckResult {
  const ServerHealthy();

  @override
  bool get isAreaServer => true;
}

/// An AREA server that reports a failing dependency (`503`).
final class ServerDegraded extends ServerCheckResult {
  const ServerDegraded();

  @override
  bool get isAreaServer => true;
}

/// Something answered, but not with the Health object of the API.
final class NotAnAreaServer extends ServerCheckResult {
  const NotAnAreaServer();
}

/// The connection failed: unknown host, refused, no network, TLS error.
final class ServerUnreachable extends ServerCheckResult {
  const ServerUnreachable();
}

/// No answer within [ServerChecker.timeout].
final class ServerTimedOut extends ServerCheckResult {
  const ServerTimedOut();
}

/// Checks that an address is an AREA server, through its `GET /health`.
class ServerChecker {
  ServerChecker(this._client, {this.timeout = const Duration(seconds: 5)});

  final http.Client _client;
  final Duration timeout;

  Future<ServerCheckResult> check(ServerAddress address) async {
    try {
      final response = await _client
          .get(
            address.resolve('health'),
            headers: const {'accept': 'application/json'},
          )
          .timeout(timeout);
      return classify(response.statusCode, response.body);
    } on TimeoutException {
      return const ServerTimedOut();
    } on http.ClientException {
      return const ServerUnreachable();
    } on IOException {
      return const ServerUnreachable();
    }
  }

  /// Sorts an answer of `GET /health`. Only the `status` field is relied on, so
  /// the server may add detail per dependency (SYS-HEALTH) without breaking this.
  static ServerCheckResult classify(int statusCode, String body) {
    if (statusCode != HttpStatus.ok &&
        statusCode != HttpStatus.serviceUnavailable) {
      return const NotAnAreaServer();
    }
    final Object? json;
    try {
      json = jsonDecode(body);
    } on FormatException {
      return const NotAnAreaServer();
    }
    if (json is! Map<String, Object?> || json['status'] is! String) {
      return const NotAnAreaServer();
    }
    return statusCode == HttpStatus.ok
        ? const ServerHealthy()
        : const ServerDegraded();
  }
}
