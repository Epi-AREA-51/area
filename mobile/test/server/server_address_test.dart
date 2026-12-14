import 'package:client/server/server_address.dart';
import 'package:flutter_test/flutter_test.dart';

ServerAddress valid(String input) => switch (ServerAddress.parse(input)) {
  ValidServerAddress(:final address) => address,
  InvalidServerAddress(:final error) => fail('$input refused: $error'),
};

ServerAddressError? errorOf(String input) =>
    switch (ServerAddress.parse(input)) {
      ValidServerAddress() => null,
      InvalidServerAddress(:final error) => error,
    };

void main() {
  group('accepts and normalizes', () {
    for (final (input, expected) in [
      ('http://192.168.1.10:8080', 'http://192.168.1.10:8080'),
      ('  http://10.0.2.2:8080  ', 'http://10.0.2.2:8080'),
      ('https://area.example.com/api/', 'https://area.example.com/api'),
      ('HTTPS://Area.Example.com//', 'https://area.example.com'),
      ('http://[::1]:8080', 'http://[::1]:8080'),
    ]) {
      test(input, () => expect(valid(input).toString(), expected));
    }
  });

  group('refuses', () {
    for (final (input, error) in [
      ('', ServerAddressError.empty),
      ('   ', ServerAddressError.empty),
      ('192.168.1.10:8080', ServerAddressError.missingScheme),
      ('localhost:8080', ServerAddressError.missingScheme),
      ('http://host:99999', ServerAddressError.malformed),
      ('ftp://192.168.1.10', ServerAddressError.unsupportedScheme),
      ('http://', ServerAddressError.missingHost),
      ('http://user:secret@host', ServerAddressError.hasCredentials),
      ('http://host?debug=1', ServerAddressError.hasQueryOrFragment),
      ('http://host#top', ServerAddressError.hasQueryOrFragment),
    ]) {
      test('"$input" with $error', () => expect(errorOf(input), error));
    }
  });

  test('resolve keeps the path prefix', () {
    expect(
      valid('http://host:8081/api').resolve('health').toString(),
      'http://host:8081/api/health',
    );
    expect(
      valid('http://host:8080').resolve('health').toString(),
      'http://host:8080/health',
    );
  });

  test('only https is encrypted', () {
    expect(valid('https://host').isEncrypted, isTrue);
    expect(valid('http://host').isEncrypted, isFalse);
  });

  test('equal when the normalized address is the same', () {
    expect(valid('http://host/'), valid('http://HOST'));
    expect(valid('http://host/').hashCode, valid('http://HOST').hashCode);
  });
}
