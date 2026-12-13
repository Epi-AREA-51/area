import 'package:client/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('shows the AREA heading', (tester) async {
    await tester.pumpWidget(const AreaApp());
    expect(find.text('AREA'), findsOneWidget);
  });
}
