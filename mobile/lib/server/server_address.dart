/// Why a typed server address was refused.
enum ServerAddressError {
  empty,
  malformed,
  missingScheme,
  unsupportedScheme,
  missingHost,
  hasCredentials,
  hasQueryOrFragment,
}

/// Outcome of [ServerAddress.parse].
sealed class ParsedServerAddress {
  const ParsedServerAddress();
}

final class ValidServerAddress extends ParsedServerAddress {
  const ValidServerAddress(this.address);

  final ServerAddress address;
}

final class InvalidServerAddress extends ParsedServerAddress {
  const InvalidServerAddress(this.error);

  final ServerAddressError error;
}

/// Base URL of an AREA application server, such as `http://192.168.1.10:8080`.
///
/// API paths are appended to it, so a path prefix such as `/api` is kept.
final class ServerAddress {
  const ServerAddress._(this.uri);

  final Uri uri;

  static const _schemes = {'http', 'https'};
  static const _maxPort = 65535;
  static final _trailingSlashes = RegExp(r'/+$');

  /// Validates [input] and normalizes it: no surrounding spaces, no final `/`.
  static ParsedServerAddress parse(String input) {
    final text = input.trim();
    if (text.isEmpty) {
      return const InvalidServerAddress(ServerAddressError.empty);
    }
    if (!text.contains('://')) {
      return const InvalidServerAddress(ServerAddressError.missingScheme);
    }
    final uri = Uri.tryParse(text);
    final error = switch (uri) {
      null => ServerAddressError.malformed,
      Uri(:final port) when port > _maxPort => ServerAddressError.malformed,
      Uri(:final scheme) when !_schemes.contains(scheme) =>
        ServerAddressError.unsupportedScheme,
      Uri(:final host) when host.isEmpty => ServerAddressError.missingHost,
      Uri(:final userInfo) when userInfo.isNotEmpty =>
        ServerAddressError.hasCredentials,
      Uri(:final hasQuery, :final hasFragment) when hasQuery || hasFragment =>
        ServerAddressError.hasQueryOrFragment,
      _ => null,
    };
    if (error != null) return InvalidServerAddress(error);
    final path = uri!.path.replaceFirst(_trailingSlashes, '');
    return ValidServerAddress(ServerAddress._(uri.replace(path: path)));
  }

  /// Whether requests to this server are encrypted (TLS).
  bool get isEncrypted => uri.scheme == 'https';

  /// The URL of [path] on this server, e.g. `resolve('health')`.
  Uri resolve(String path) =>
      uri.replace(pathSegments: [...uri.pathSegments, ...path.split('/')]);

  @override
  bool operator ==(Object other) => other is ServerAddress && other.uri == uri;

  @override
  int get hashCode => uri.hashCode;

  @override
  String toString() => uri.toString();
}
