import 'package:client/auth/credentials.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('name', () {
    expect(checkName('  '), CredentialError.nameRequired);
    expect(checkName('a' * 101), CredentialError.nameTooLong);
    expect(checkName(' Ada '), isNull);
  });

  test('email', () {
    for (final bad in ['', 'ada', 'ada@', 'ada@example', 'a da@example.com']) {
      expect(checkEmail(bad), CredentialError.emailInvalid, reason: bad);
    }
    expect(checkEmail(' ada@example.com '), isNull);
  });

  test('password to sign in: anything but empty', () {
    expect(checkPassword(''), CredentialError.passwordRequired);
    expect(checkPassword('x'), isNull);
  });

  test("new password: the server's bounds", () {
    expect(checkNewPassword(''), CredentialError.passwordRequired);
    expect(checkNewPassword('1234567'), CredentialError.passwordTooShort);
    expect(checkNewPassword('12345678'), isNull);
    expect(checkNewPassword('x' * 128), isNull);
    expect(checkNewPassword('x' * 129), CredentialError.passwordTooLong);
  });
}
