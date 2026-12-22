/// Checks of the sign-in and sign-up fields, before anything is sent. The
/// bounds are the server's (`server/src/auth/create-better-auth.ts`) and the
/// web client's (`web/src/features/auth/schemas.ts`).
library;

const passwordMinLength = 8;
const passwordMaxLength = 128;
const nameMaxLength = 100;

/// Why a field is refused.
enum CredentialError {
  nameRequired,
  nameTooLong,
  emailInvalid,
  passwordRequired,
  passwordTooShort,
  passwordTooLong,
}

final _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

CredentialError? checkName(String name) => switch (name.trim().length) {
  0 => CredentialError.nameRequired,
  > nameMaxLength => CredentialError.nameTooLong,
  _ => null,
};

CredentialError? checkEmail(String email) =>
    _email.hasMatch(email.trim()) ? null : CredentialError.emailInvalid;

/// To sign in, any password is sent: the server says whether it is right.
CredentialError? checkPassword(String password) =>
    password.isEmpty ? CredentialError.passwordRequired : null;

/// A new account's password must fit the server's bounds.
CredentialError? checkNewPassword(String password) => switch (password.length) {
  0 => CredentialError.passwordRequired,
  < passwordMinLength => CredentialError.passwordTooShort,
  > passwordMaxLength => CredentialError.passwordTooLong,
  _ => null,
};
