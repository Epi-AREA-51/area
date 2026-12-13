import '../server/server_address.dart';
import '../server/server_check.dart';
import 'app_localizations.dart';

/// Translated texts for the outcomes of the server address flow.
extension ServerMessages on AppLocalizations {
  String addressError(ServerAddressError error) => switch (error) {
    ServerAddressError.empty => addressEmpty,
    ServerAddressError.malformed => addressMalformed,
    ServerAddressError.missingScheme => addressMissingScheme,
    ServerAddressError.unsupportedScheme => addressUnsupportedScheme,
    ServerAddressError.missingHost => addressMissingHost,
    ServerAddressError.hasCredentials => addressHasCredentials,
    ServerAddressError.hasQueryOrFragment => addressHasQueryOrFragment,
  };

  String checkResult(
    ServerCheckResult result,
    ServerAddress address,
    Duration timeout,
  ) {
    final text = address.toString();
    return switch (result) {
      ServerHealthy() => serverConnected(text),
      ServerDegraded() => serverDegraded(text),
      NotAnAreaServer() => serverNotArea(text),
      ServerUnreachable() => serverUnreachable(text),
      ServerTimedOut() => serverTimedOut(text, timeout.inSeconds),
    };
  }
}
