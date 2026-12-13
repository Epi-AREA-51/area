import 'package:client/server/server_address.dart';
import 'package:client/server/server_settings.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

void storePreferences(Map<String, Object> data) =>
    SharedPreferencesAsyncPlatform.instance =
        InMemorySharedPreferencesAsync.withData(data);

void main() {
  test('no address before the first save', () async {
    storePreferences({});
    expect((await ServerSettings.load()).address, isNull);
  });

  test('a saved address survives a restart and notifies listeners', () async {
    storePreferences({});
    final settings = await ServerSettings.load();
    var notified = 0;
    settings.addListener(() => notified++);
    final address = (ServerAddress.parse(
      'http://10.0.2.2:8080',
    ) as ValidServerAddress).address;

    await settings.save(address);

    expect(settings.address, address);
    expect(notified, 1);
    expect((await ServerSettings.load()).address, address);
  });

  test('a stored value that no longer parses is ignored', () async {
    storePreferences({'server_address': 'localhost:8080'});
    expect((await ServerSettings.load()).address, isNull);
  });
}
