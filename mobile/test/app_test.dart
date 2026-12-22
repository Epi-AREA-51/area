import 'dart:async';

import 'dart:convert';

import 'package:client/app.dart';
import 'package:client/auth/auth_client.dart';
import 'package:client/auth/session.dart';
import 'package:client/auth/session_vault.dart';
import 'package:client/server/server_check.dart';
import 'package:client/server/server_settings.dart';
import 'package:client/workflows/workflow_api.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'fake_area_server.dart';

const saved = {'server_address': 'http://10.0.2.2:8080'};

/// The secure storage of a phone signed in to the saved server.
final signedInStorage = {
  'session': jsonEncode({
    'server': 'http://10.0.2.2:8080',
    'cookie': sessionCookie,
  }),
};

/// The session saved in the phone's secure storage, if any.
Future<String?> storedSession() =>
    const FlutterSecureStorage().read(key: 'session');

/// Starts the app as on a phone with [stored] preferences and [secure]
/// storage, talking to [server] (a [FakeAreaServer] by default).
Future<List<Uri>> pumpApp(
  WidgetTester tester, {
  Map<String, Object> stored = const {},
  Map<String, String> secure = const {},
  Future<http.Response> Function(http.Request)? server,
}) async {
  tester.view
    ..physicalSize = const Size(1080, 2340)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final requests = <Uri>[];
  SharedPreferencesAsyncPlatform.instance =
      InMemorySharedPreferencesAsync.withData(stored);
  FlutterSecureStorage.setMockInitialValues({...secure});
  final settings = await ServerSettings.load();
  final answer = server ?? FakeAreaServer().handle;
  final client = MockClient((request) {
    requests.add(request.url);
    return answer(request);
  });
  await tester.pumpWidget(
    AreaApp(
      settings: settings,
      checker: ServerChecker(client),
      session: Session(
        client: AuthClient(client),
        vault: const SecureSessionVault(),
      ),
      workflows: WorkflowApi(client),
    ),
  );
  await tester.pumpAndSettle();
  return requests;
}

/// The button (filled, tonal or text) labelled [label].
Finder button(String label) => find.ancestor(
  of: find.text(label),
  matching: find.byWidgetPredicate((widget) => widget is ButtonStyleButton),
);

/// Scrolls to the button labelled [label] and taps it.
Future<void> tapButton(WidgetTester tester, String label) async {
  final target = button(label);
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  await tester.tap(target);
}

/// Opens the account menu of the workflow list and taps [item].
Future<void> tapAccountMenu(WidgetTester tester, String item) async {
  await tester.tap(find.byTooltip('Account'));
  await tester.pumpAndSettle();
  await tester.tap(find.text(item));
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

  testWidgets('a valid AREA server is saved and asks to sign in', (
    tester,
  ) async {
    final requests = await pumpApp(tester);
    await connect(tester, ' http://10.0.2.2:8080/ ');

    expect(requests, [Uri.parse('http://10.0.2.2:8080/health')]);
    expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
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
    expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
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

  testWidgets('a saved address without a session asks to sign in', (
    tester,
  ) async {
    final requests = await pumpApp(tester, stored: saved);
    expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
    expect(find.text('Server: http://10.0.2.2:8080'), findsOneWidget);
    expect(requests, isEmpty);
  });

  testWidgets('the server can be changed from the sign-in screen', (
    tester,
  ) async {
    await pumpApp(tester, stored: saved);
    await tapButton(tester, 'Change server');
    await tester.pumpAndSettle();

    final field = tester.widget<TextField>(find.byType(TextField));
    expect(field.controller!.text, 'http://10.0.2.2:8080');
    await connect(tester, 'http://192.168.1.10:8080');

    expect(find.text('Server: http://192.168.1.10:8080'), findsOneWidget);
    expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
  });

  group('sign-in', () {
    Future<void> fill(WidgetTester tester, String label, String text) =>
        tester.enterText(find.widgetWithText(TextField, label), text);

    Future<FakeAreaServer> pumpSignedOut(WidgetTester tester) async {
      final server = FakeAreaServer();
      await pumpApp(tester, stored: saved, server: server.handle);
      return server;
    }

    testWidgets('signs in, keeps the session in secure storage', (
      tester,
    ) async {
      final server = await pumpSignedOut(tester);
      await fill(tester, 'Email address', ' ada@example.com ');
      await fill(tester, 'Password', ada.password);
      await tapButton(tester, 'Sign in');
      await tester.pumpAndSettle();

      expect(find.text('PR to Discord'), findsOneWidget);
      expect(server.calls, ['POST /auth/sign-in/email', 'GET /workflows']);
      final signIn = server.requests.first;
      expect(signIn.url.toString(), 'http://10.0.2.2:8080/auth/sign-in/email');
      expect(signIn.headers['origin'], 'area://app');
      expect(jsonDecode(signIn.body), {
        'email': 'ada@example.com',
        'password': ada.password,
      });
      expect(jsonDecode((await storedSession())!), {
        'server': 'http://10.0.2.2:8080',
        'cookie': sessionCookie,
      });
    });

    testWidgets('a wrong password is refused and announced', (tester) async {
      await pumpSignedOut(tester);
      await fill(tester, 'Email address', ada.email);
      await fill(tester, 'Password', 'wrong password');
      await tapButton(tester, 'Sign in');
      await tester.pumpAndSettle();

      expect(find.text('Wrong email address or password.'), findsOneWidget);
      expect(tester.takeAnnouncements().map((a) => a.message), [
        'One moment…',
        'Wrong email address or password.',
      ]);
      expect(await storedSession(), isNull);
    });

    testWidgets('empty fields are refused without calling the server', (
      tester,
    ) async {
      final server = await pumpSignedOut(tester);
      await fill(tester, 'Email address', 'ada');
      await tapButton(tester, 'Sign in');
      await tester.pumpAndSettle();

      expect(find.text('Enter a valid email address.'), findsOneWidget);
      expect(find.text('Enter your password.'), findsOneWidget);
      expect(server.requests, isEmpty);
    });

    testWidgets('creates an account, then shows the home screen', (
      tester,
    ) async {
      final server = await pumpSignedOut(tester);
      await tapButton(tester, 'No account yet? Sign up');
      await tester.pumpAndSettle();
      expect(find.widgetWithText(AppBar, 'Sign up'), findsOneWidget);

      await fill(tester, 'Name', 'Grace');
      await fill(tester, 'Email address', 'grace@example.com');
      await fill(tester, 'Password', 'short');
      await tapButton(tester, 'Create my account');
      await tester.pumpAndSettle();
      expect(
        find.text('The password must have at least 8 characters.'),
        findsOneWidget,
      );
      expect(server.requests, isEmpty);

      await fill(tester, 'Password', 'a long enough password');
      await tapButton(tester, 'Create my account');
      await tester.pumpAndSettle();

      expect(find.text('Workflows'), findsOneWidget);
      expect(find.byType(BackButton), findsNothing);
      expect(server.calls, ['POST /auth/sign-up/email', 'GET /workflows']);
    });

    testWidgets('an email already used is refused', (tester) async {
      await pumpSignedOut(tester);
      await tapButton(tester, 'No account yet? Sign up');
      await tester.pumpAndSettle();
      await fill(tester, 'Name', 'Ada');
      await fill(tester, 'Email address', ada.email);
      await fill(tester, 'Password', 'a long enough password');
      await tapButton(tester, 'Create my account');
      await tester.pumpAndSettle();

      expect(
        find.text('An account already uses this address.'),
        findsOneWidget,
      );
    });

    testWidgets('a saved session opens the workflow list after a check', (
      tester,
    ) async {
      final server = FakeAreaServer()..signInEarlier();
      await pumpApp(
        tester,
        stored: saved,
        secure: signedInStorage,
        server: server.handle,
      );

      expect(find.text('PR to Discord'), findsOneWidget);
      expect(server.calls, ['GET /auth/get-session', 'GET /workflows']);
      expect(server.requests.first.headers['cookie'], sessionCookie);
    });

    testWidgets('an expired session is forgotten and asks to sign in', (
      tester,
    ) async {
      await pumpApp(tester, stored: saved, secure: signedInStorage);

      expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
      expect(await storedSession(), isNull);
    });

    testWidgets('a session saved for another server is not sent to this one', (
      tester,
    ) async {
      final server = FakeAreaServer();
      await pumpApp(
        tester,
        stored: {'server_address': 'http://192.168.1.10:8080'},
        secure: signedInStorage,
        server: server.handle,
      );

      expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
      expect(server.requests, isEmpty);
      expect(await storedSession(), isNull);
    });

    testWidgets('a server that does not answer keeps the session to retry', (
      tester,
    ) async {
      var down = true;
      final server = FakeAreaServer()..signInEarlier();
      await pumpApp(
        tester,
        stored: saved,
        secure: signedInStorage,
        server: (request) => down
            ? throw http.ClientException('Connection refused')
            : server.handle(request),
      );

      expect(
        find.text(
          'Your session could not be checked. The server does not answer. '
          'Check your connection, then try again.',
        ),
        findsOneWidget,
      );
      expect(await storedSession(), isNotNull);

      down = false;
      await tapButton(tester, 'Try again');
      await tester.pumpAndSettle();
      expect(find.text('PR to Discord'), findsOneWidget);
    });

    testWidgets('signs out on the phone and on the server', (tester) async {
      final server = FakeAreaServer()..signInEarlier();
      await pumpApp(
        tester,
        stored: saved,
        secure: signedInStorage,
        server: server.handle,
      );
      await tester.tap(find.byTooltip('Account'));
      await tester.pumpAndSettle();
      expect(find.text('Signed in as Ada'), findsOneWidget);
      expect(find.text('ada@example.com'), findsOneWidget);
      expect(find.text('Server: http://10.0.2.2:8080'), findsOneWidget);
      await tester.tap(find.text('Sign out'));
      await tester.pumpAndSettle();

      expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
      expect(find.text('You are signed out.'), findsOneWidget);
      expect(await storedSession(), isNull);
      final signOut = server.requests.last;
      expect(server.calls.last, 'POST /auth/sign-out');
      expect(signOut.headers['cookie'], sessionCookie);
      expect(signOut.headers['origin'], 'area://app');
    });

    testWidgets('signs out on the phone even when the server is down', (
      tester,
    ) async {
      var down = false;
      final server = FakeAreaServer()..signInEarlier();
      await pumpApp(
        tester,
        stored: saved,
        secure: signedInStorage,
        server: (request) => down
            ? throw http.ClientException('Connection refused')
            : server.handle(request),
      );
      down = true;
      await tapAccountMenu(tester, 'Sign out');
      await tester.pumpAndSettle();

      expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
      expect(await storedSession(), isNull);
    });

    testWidgets('the password can be shown and hidden', (tester) async {
      await pumpSignedOut(tester);
      TextField password() =>
          tester.widget(find.widgetWithText(TextField, 'Password'));

      expect(password().obscureText, isTrue);
      await tester.tap(find.byTooltip('Show the password'));
      await tester.pump();
      expect(password().obscureText, isFalse);
      expect(find.byTooltip('Hide the password'), findsOneWidget);
    });
  });

  group('workflows', () {
    /// Starts signed in to [server], or to a fake server's [answer].
    Future<FakeAreaServer> pumpSignedIn(
      WidgetTester tester, {
      FakeAreaServer? server,
      Future<http.Response> Function(FakeAreaServer, http.Request)? answer,
    }) async {
      final fake = (server ?? FakeAreaServer())..signInEarlier();
      await pumpApp(
        tester,
        stored: saved,
        secure: signedInStorage,
        server: (request) =>
            answer?.call(fake, request) ?? fake.handle(request),
      );
      return fake;
    }

    Finder cardOf(String name) =>
        find.ancestor(of: find.text(name), matching: find.byType(Card));

    Finder switchOf(String name) =>
        find.descendant(of: cardOf(name), matching: find.byType(Switch));

    testWidgets('lists the workflows with their services and state', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final server = await pumpSignedIn(tester);

      final list = server.requests.last;
      expect(list.url.queryParameters, {'limit': '20'});
      expect(list.headers['cookie'], sessionCookie);
      expect(find.text('Workflows'), findsOneWidget);
      expect(find.byType(Card), findsNWidgets(2));
      expect(find.text('2 steps · updated Dec 1, 2026'), findsOneWidget);
      expect(find.text('3 steps · updated Dec 1, 2026'), findsOneWidget);
      expect(
        find.bySemanticsLabel('Services: GitHub, Discord'),
        findsOneWidget,
      );
      expect(find.bySemanticsLabel('Services: Gmail, Discord'), findsOneWidget);
      expect(
        find.descendant(
          of: cardOf('PR to Discord'),
          matching: find.text('Active'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: cardOf('Mail digest'),
          matching: find.text('Inactive'),
        ),
        findsOneWidget,
      );
      expect(tester.widget<Switch>(switchOf('Mail digest')).value, isFalse);
      expect(
        tester.getSemantics(find.bySemanticsLabel('Enable “Mail digest”')),
        isSemantics(
          label: 'Enable “Mail digest”',
          hasToggledState: true,
          isToggled: false,
          isEnabled: true,
          hasEnabledState: true,
          isFocusable: true,
          hasTapAction: true,
          hasFocusAction: true,
        ),
      );
      semantics.dispose();
    });

    testWidgets('a switch turns the workflow on, on the server too', (
      tester,
    ) async {
      final server = await pumpSignedIn(tester);
      await tester.tap(switchOf('Mail digest'));
      await tester.pumpAndSettle();

      expect(tester.widget<Switch>(switchOf('Mail digest')).value, isTrue);
      expect(find.text('Active'), findsNWidgets(2));
      expect(server.calls.last, 'PATCH /workflows/wf-2');
      expect(jsonDecode(server.requests.last.body), {'enabled': true});
      expect(server.workflows[1]['enabled'], isTrue);
    });

    testWidgets('the switch moves at once and waits for the server', (
      tester,
    ) async {
      final saved = Completer<void>();
      final server = await pumpSignedIn(
        tester,
        answer: (fake, request) async {
          if (request.method == 'PATCH') await saved.future;
          return fake.handle(request);
        },
      );
      await tester.tap(switchOf('PR to Discord'));
      await tester.pump();

      final pending = tester.widget<Switch>(switchOf('PR to Discord'));
      expect(pending.value, isFalse);
      expect(pending.onChanged, isNull);

      saved.complete();
      await tester.pumpAndSettle();
      final done = tester.widget<Switch>(switchOf('PR to Discord'));
      expect(done.value, isFalse);
      expect(done.onChanged, isNotNull);
      expect(server.workflows.first['enabled'], isFalse);
    });

    testWidgets('a refused change is undone and said', (tester) async {
      await pumpSignedIn(
        tester,
        answer: (fake, request) async => request.method == 'PATCH'
            ? http.Response('{"statusCode":500}', 500)
            : fake.handle(request),
      );
      await tester.tap(switchOf('Mail digest'));
      await tester.pumpAndSettle();

      expect(tester.widget<Switch>(switchOf('Mail digest')).value, isFalse);
      expect(
        find.text(
          'Could not change the state of “Mail digest”. The server could not '
          'handle the request. Try again later.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('a workflow deleted elsewhere leaves the list', (tester) async {
      final server = await pumpSignedIn(tester);
      server.workflows.removeLast();
      await tester.tap(switchOf('Mail digest'));
      await tester.pumpAndSettle();

      expect(find.byType(Card), findsOneWidget);
      expect(find.text('“Mail digest” no longer exists.'), findsOneWidget);
    });

    testWidgets('shows more, page by page', (tester) async {
      final server = FakeAreaServer();
      server.workflows
        ..clear()
        ..addAll([
          for (var i = 1; i <= 25; i++) workflowJson('wf-$i', 'Flow $i'),
        ]);
      await pumpSignedIn(tester, server: server);

      expect(find.byType(Card), findsNWidgets(20));
      await tapButton(tester, 'Show more');
      await tester.pumpAndSettle();

      expect(find.byType(Card), findsNWidgets(25));
      expect(find.text('Flow 25'), findsOneWidget);
      expect(button('Show more'), findsNothing);
      expect(server.requests.last.url.queryParameters, {
        'limit': '20',
        'cursor': '20',
      });
    });

    testWidgets('pulling down reloads the list', (tester) async {
      final server = await pumpSignedIn(tester);
      server.workflows.insert(0, workflowJson('wf-3', 'Newest'));
      await tester.fling(find.text('Workflows'), const Offset(0, 400), 1000);
      await tester.pumpAndSettle();

      expect(find.text('Newest'), findsOneWidget);
      expect(find.byType(Card), findsNWidgets(3));
    });

    testWidgets('no workflow says where to make one', (tester) async {
      await pumpSignedIn(tester, server: FakeAreaServer()..workflows.clear());

      expect(find.text('No workflow yet'), findsOneWidget);
      expect(
        find.text(
          'Create your workflows on the AREA website: they show up here.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('a list that does not load can be retried', (tester) async {
      var down = true;
      await pumpSignedIn(
        tester,
        answer: (fake, request) async =>
            down && request.url.path == '/workflows'
            ? throw http.ClientException('Connection refused')
            : fake.handle(request),
      );

      expect(
        find.text(
          'Could not load your workflows. The server does not answer. Check '
          'your connection, then try again.',
        ),
        findsOneWidget,
      );
      down = false;
      await tapButton(tester, 'Try again');
      await tester.pumpAndSettle();
      expect(find.text('PR to Discord'), findsOneWidget);
    });

    testWidgets('a session the server refuses asks to sign in again', (
      tester,
    ) async {
      await pumpSignedIn(
        tester,
        answer: (fake, request) async => request.url.path == '/workflows'
            ? http.Response('{"statusCode":401}', 401)
            : fake.handle(request),
      );

      expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);
      expect(
        find.text('Your session has ended. Sign in again.'),
        findsOneWidget,
      );
      expect(await storedSession(), isNull);
    });

    testWidgets('the server can be changed from the account menu', (
      tester,
    ) async {
      await pumpSignedIn(tester);
      await tapAccountMenu(tester, 'Change server');
      await tester.pumpAndSettle();

      expect(find.widgetWithText(AppBar, 'Server address'), findsOneWidget);
    });

    testWidgets('French shows the steps and dates in French', (tester) async {
      tester.platformDispatcher.localesTestValue = [const Locale('fr', 'FR')];
      addTearDown(tester.platformDispatcher.clearLocalesTestValue);
      await pumpSignedIn(tester);

      expect(find.text('2 étapes · modifié le 1 déc. 2026'), findsOneWidget);
      expect(find.text('Inactif'), findsOneWidget);
    });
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

    for (final brightness in Brightness.values) {
      testWidgets('the account screens meet the guidelines, '
          '${brightness.name}', (tester) async {
        tester.platformDispatcher.platformBrightnessTestValue = brightness;
        addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
        final semantics = tester.ensureSemantics();
        final server = FakeAreaServer();
        await pumpApp(tester, stored: saved, server: server.handle);
        await tapButton(tester, 'Sign in');
        await tester.pumpAndSettle();
        await meetsGuidelines(tester);

        await tapButton(tester, 'No account yet? Sign up');
        await tester.pumpAndSettle();
        await meetsGuidelines(tester);

        await tester.enterText(find.widgetWithText(TextField, 'Name'), 'Ada');
        await tester.enterText(
          find.widgetWithText(TextField, 'Email address'),
          'ada@example.net',
        );
        await tester.enterText(
          find.widgetWithText(TextField, 'Password'),
          'a long enough password',
        );
        await tapButton(tester, 'Create my account');
        await tester.pumpAndSettle();
        expect(find.text('PR to Discord'), findsOneWidget);
        await meetsGuidelines(tester);
        semantics.dispose();
      });
    }

    for (final brightness in Brightness.values) {
      testWidgets('the workflow list meets the guidelines, '
          '${brightness.name}', (tester) async {
        tester.platformDispatcher.platformBrightnessTestValue = brightness;
        addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
        final semantics = tester.ensureSemantics();
        final server = FakeAreaServer()..signInEarlier();
        await pumpApp(
          tester,
          stored: saved,
          secure: signedInStorage,
          server: server.handle,
        );
        expect(find.text('PR to Discord'), findsOneWidget);
        await meetsGuidelines(tester);
        semantics.dispose();
      });
    }

    testWidgets('the workflow list fits at 200 % text size', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      final server = FakeAreaServer()..signInEarlier();
      server.workflows.add(
        workflowJson(
          'wf-3',
          'A workflow with a long name that has to wrap on a phone',
        ),
      );
      await pumpApp(
        tester,
        stored: saved,
        secure: signedInStorage,
        server: server.handle,
      );
      expect(find.byType(Card), findsNWidgets(3));
      expect(tester.takeException(), isNull);
    });

    testWidgets('the account screens fit at 200 % text size', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpApp(tester, stored: saved);
      await tapButton(tester, 'Sign in');
      await tester.pumpAndSettle();
      await tapButton(tester, 'No account yet? Sign up');
      await tester.pumpAndSettle();
      await tapButton(tester, 'Create my account');
      await tester.pumpAndSettle();
      expect(find.text('Enter your name.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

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
