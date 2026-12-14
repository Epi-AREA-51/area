import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'server_address.dart';

/// The server address saved on the phone. Listeners hear when it changes.
class ServerSettings extends ChangeNotifier {
  ServerSettings(this._preferences) : _address = _read(_preferences);

  static const _key = 'server_address';

  final SharedPreferencesWithCache _preferences;
  ServerAddress? _address;

  /// Opens the phone's preferences and reads the saved address.
  static Future<ServerSettings> load() async => ServerSettings(
    await SharedPreferencesWithCache.create(
      cacheOptions: const SharedPreferencesWithCacheOptions(allowList: {_key}),
    ),
  );

  /// The saved address, or null when none is saved yet.
  ServerAddress? get address => _address;

  Future<void> save(ServerAddress address) async {
    await _preferences.setString(_key, address.toString());
    _address = address;
    notifyListeners();
  }

  /// A saved value that no longer parses is ignored: the user types it again.
  static ServerAddress? _read(SharedPreferencesWithCache preferences) =>
      switch (ServerAddress.parse(preferences.getString(_key) ?? '')) {
        ValidServerAddress(:final address) => address,
        InvalidServerAddress() => null,
      };
}
