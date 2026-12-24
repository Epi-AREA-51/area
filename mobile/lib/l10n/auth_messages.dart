import '../auth/auth_client.dart';
import '../auth/credentials.dart';
import 'app_localizations.dart';

/// Translated texts for the sign-in and sign-up outcomes.
extension AuthMessages on AppLocalizations {
  String credentialError(CredentialError error) => switch (error) {
    CredentialError.nameRequired => nameRequired,
    CredentialError.nameTooLong => nameTooLong(nameMaxLength),
    CredentialError.emailInvalid => emailInvalid,
    CredentialError.passwordRequired => passwordRequired,
    CredentialError.passwordTooShort => passwordTooShort(passwordMinLength),
    CredentialError.passwordTooLong => passwordTooLong(passwordMaxLength),
  };

  String authFailure(AuthFailure failure) => switch (failure) {
    AuthFailure.wrongCredentials => wrongCredentials,
    AuthFailure.emailTaken => emailTaken,
    AuthFailure.invalidInput => authInvalidInput,
    AuthFailure.tooManyAttempts => tooManyAttempts,
    AuthFailure.unreachable => authUnreachable,
    AuthFailure.server => authServerError,
  };
}
