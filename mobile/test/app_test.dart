import 'dart:async';

import 'package:client/app.dart';
import 'package:client/server/server_check.dart';
import 'package:client/server/server_settings.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

const saved = {'server_address': 'http://10.0.2.2:8080'};

Future<http.Response> areaServer(http.Request _) async =>
    http.Response('{"status":"ok"}', 200);

/// Starts the app as on a phone with [stored] preferences, talking to [server].
Future<List<Uri>> pumpApp(
  WidgetTester tester, {
  Map<String, Object> stored = const {},
  Future<http.Response> Function(http.Request) server = areaServer,
}) async {
  tester.view
    ..physicalSize = const Size(1080, 2340)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final requests = <Uri>[];
  SharedPreferencesAsyncPlatform.instance =
      InMemorySharedPreferencesAsync.withData(stored);
  final settings = await ServerSettings.load();
  final client = MockClient((request) {
    requests.add(request.url);
    return server(request);
  });
  await tester.pumpWidget(
    AreaApp(settings: settings, checker: ServerChecker(client)),
  );
  await tester.pumpAndSettle();
  return requests;
}

/// Scrolls to the button labelled [label] and taps it.
Future<void> tapButton(WidgetTester tester, String label) async {
  final button = find.widgetWithText(FilledButton, label);
  await tester.ensureVisible(button);
  await tester.pumpAndSettle();
  await tester.tap(button);
}

Future<void> connect(WidgetTester tester, String address) async {
  await tester.enterText(find.byType(TextField), address);
  await tapButton(tester, 'Connect');
  await tester.pumpAndSettle();
}

void main() {
  // A tap that misses its widget fails the test instead of passing silently.
  WidgetController.hitTestWarningShouldBeFatal = true;

  testWidgets('first launch asks for the server address', (tester) async {
    await pumpApp(tester);
    expect(find.widgetWithText(AppBar, 'Server address'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'Server address'), findsOneWidget);
  });

  testWidgets('a valid AREA server is saved and opens the home screen', (
    tester,
  ) async {
    final requests = await pumpApp(tester);
    await connect(tester, ' http://10.0.2.2:8080/ ');

    expect(requests, [Uri.parse('http://10.0.2.2:8080/health')]);
    expect(find.text('Server: http://10.0.2.2:8080'), findsOneWidget);
    expect(find.text('Connected to http://10.0.2.2:8080.'), findsOneWidget);
    final reloaded = await ServerSettings.load();
    expect(reloaded.address.toString(), 'http://10.0.2.2:8080');
  });

  testWidgets('a malformed address is refused without calling the network', (
    tester,
  ) async {
    final requests = await pumpApp(tester);
    await connect(tester, '192.168.1.10:8080');

    expect(requests, isEmpty);
    expect(
      find.text('Start the address with http:// or https://.'),
      findsOneWidget,
    );
  });

  testWidgets('another server is refused and nothing is saved', (tester) async {
    await pumpApp(
      tester,
      server: (_) async => http.Response('<html>Router</html>', 200),
    );
    await connect(tester, 'http://192.168.1.1');

    expect(
      find.text('http://192.168.1.1 answered, but it is not an AREA server.'),
      findsOneWidget,
    );
    expect(find.byType(TextField), findsOneWidget);
    expect((await ServerSettings.load()).address, isNull);
  });

  testWidgets('an unreachable server says so', (tester) async {
    await pumpApp(
      tester,
      server: (_) => throw http.ClientException('Connection refused'),
    );
    await connect(tester, 'http://192.168.1.50:8080');

    expect(
      find.textContaining('Cannot reach http://192.168.1.50:8080.'),
      findsOneWidget,
    );
  });

  testWidgets('the button shows progress and blocks a second check', (
    tester,
  ) async {
    final answer = Completer<http.Response>();
    final requests = await pumpApp(tester, server: (_) => answer.future);
    await tester.enterText(find.byType(TextField), 'http://10.0.2.2:8080');
    await tapButton(tester, 'Connect');
    await tester.pump();

    expect(find.text('Checking the server…'), findsOneWidget);
    final button = tester.widget<FilledButton>(find.byType(FilledButton));
    expect(button.onPressed, isNull);
    await tester.testTextInput.receiveAction(TextInputAction.go);
    expect(requests, hasLength(1));

    answer.complete(http.Response('{"status":"ok"}', 200));
    await tester.pumpAndSettle();
    expect(find.text('Server: http://10.0.2.2:8080'), findsOneWidget);
  });

  testWidgets('a plain http address is flagged as not encrypted', (
    tester,
  ) async {
    await pumpApp(tester);
    const warning =
        'Not encrypted: people on the same network can read what the app sends.';

    await tester.enterText(find.byType(TextField), 'http://10.0.2.2:8080');
    await tester.pump();
    expect(find.text(warning), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'https://area.example.com');
    await tester.pump();
    expect(find.text(warning), findsNothing);
  });

  testWidgets('a saved address opens the home screen', (tester) async {
    final requests = await pumpApp(tester, stored: saved);
    expect(find.text('Server: http://10.0.2.2:8080'), findsOneWidget);
    expect(requests, isEmpty);
  });

  testWidgets('the server can be changed from the home screen', (tester) async {
    await pumpApp(tester, stored: saved);
    await tapButton(tester, 'Change server');
    await tester.pumpAndSettle();

    final field = tester.widget<TextField>(find.byType(TextField));
    expect(field.controller!.text, 'http://10.0.2.2:8080');
    await connect(tester, 'http://192.168.1.10:8080');

    expect(find.text('Server: http://192.168.1.10:8080'), findsOneWidget);
    expect(find.byType(TextField), findsNothing);
  });

  group('languages', () {
    for (final (locale, title) in [
      (const Locale('fr', 'FR'), 'Adresse du serveur'),
      (const Locale('en', 'GB'), 'Server address'),
      (const Locale('de', 'DE'), 'Adresse du serveur'),
    ]) {
      testWidgets('$locale shows "$title"', (tester) async {
        tester.platformDispatcher.localesTestValue = [locale];
        addTearDown(tester.platformDispatcher.clearLocalesTestValue);
        await pumpApp(tester);
        expect(find.widgetWithText(AppBar, title), findsOneWidget);
      });
    }
  });

  group('accessibility', () {
    testWidgets('errors and the check are announced to screen readers', (
      tester,
    ) async {
      await pumpApp(tester, server: (_) async => http.Response('nope', 404));
      await connect(tester, 'localhost:8080');
      await connect(tester, 'http://192.168.1.1');

      expect(tester.takeAnnouncements().map((a) => a.message), [
        'Start the address with http:// or https://.',
        'Checking the server…',
        'http://192.168.1.1 answered, but it is not an AREA server.',
      ]);
    });

    Future<void> meetsGuidelines(WidgetTester tester) async {
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      await expectLater(tester, meetsGuideline(textContrastGuideline));
    }

    for (final brightness in Brightness.values) {
      testWidgets('both screens meet the guidelines, ${brightness.name}', (
        tester,
      ) async {
        tester.platformDispatcher.platformBrightnessTestValue = brightness;
        addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
        final semantics = tester.ensureSemantics();
        await pumpApp(tester);
        await connect(tester, 'localhost:8080');
        await meetsGuidelines(tester);

        await connect(tester, 'http://10.0.2.2:8080');
        await meetsGuidelines(tester);
        semantics.dispose();
      });
    }

    testWidgets('both screens fit at 200 % text size', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpApp(tester);
      await connect(tester, 'localhost:8080');
      await tester.enterText(find.byType(TextField), 'http://10.0.2.2:8080');
      await tester.pump();
      await connect(tester, 'http://10.0.2.2:8080');
      expect(find.text('Server: http://10.0.2.2:8080'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}
