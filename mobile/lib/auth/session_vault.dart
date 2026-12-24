import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// The session cookie saved on the phone, with the server it belongs to.
final class StoredSession {
  const StoredSession({required this.server, required this.cookie});

  /// The server address, as `ServerAddress.toString()` writes it.
  final String server;
  final String cookie;
}

/// Where the session is kept between launches.
abstract interface class SessionVault {
  Future<StoredSession?> read();
  Future<void> write(StoredSession session);
  Future<void> delete();
}

/// Keeps the session in the Android Keystore through flutter_secure_storage:
/// the cookie is enough to act as the user, so it never goes in the plain
/// preferences, which Android copies into the phone's backups.
final class SecureSessionVault implements SessionVault {
  const SecureSessionVault([this._storage = const FlutterSecureStorage()]);

  static const _key = 'session';

  final FlutterSecureStorage _storage;

  /// A value that cannot be read (a backup restored on another phone, whose
  /// Keystore lacks the key) counts as no session: the user signs in again.
  @override
  Future<StoredSession?> read() async {
    final String? text;
    try {
      text = await _storage.read(key: _key);
    } on PlatformException {
      await delete();
      return null;
    }
    if (text == null) return null;
    try {
      final json = jsonDecode(text);
      if (json case {
        'server': final String server,
        'cookie': final String cookie,
      }) {
        return StoredSession(server: server, cookie: cookie);
      }
    } on FormatException {
      // Ignored below, like any other shape.
    }
    await delete();
    return null;
  }

  @override
  Future<void> write(StoredSession session) => _storage.write(
    key: _key,
    value: jsonEncode({'server': session.server, 'cookie': session.cookie}),
  );

  @override
  Future<void> delete() async {
    try {
      await _storage.delete(key: _key);
    } on PlatformException {
      // Nothing readable is left anyway.
    }
  }
}
