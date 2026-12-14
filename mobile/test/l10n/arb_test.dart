import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Message keys of an ARB file, without its `@` metadata.
Set<String> messageKeys(String locale) {
  final arb = jsonDecode(
    File('lib/l10n/app_$locale.arb').readAsStringSync(),
  ) as Map<String, dynamic>;
  return arb.keys.where((key) => !key.startsWith('@')).toSet();
}

void main() {
  test('French and English have the same texts', () {
    expect(messageKeys('fr'), messageKeys('en'));
  });
}
