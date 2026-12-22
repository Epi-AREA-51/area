import 'dart:convert';

import 'package:http/http.dart' as http;

/// The account the fake server knows.
const ada = (name: 'Ada', email: 'ada@example.com', password: 'correct horse');

const sessionCookie = 'better-auth.session_token=ada-token.signature';

/// A workflow as `GET /workflows` gives it: [types] are its steps' types, in
/// a chain from the trigger.
Map<String, Object?> workflowJson(
  String id,
  String name, {
  bool enabled = true,
  List<String> types = const ['github.pr_opened', 'discord.send_message'],
  String updatedAt = '2026-12-01T10:00:00.000Z',
}) => {
  'id': id,
  'name': name,
  'enabled': enabled,
  'nodes': [
    for (final (index, type) in types.indexed)
      {'name': 'step_$index', 'type': type, 'params': <String, String>{}},
  ],
  'links': [
    for (var index = 1; index < types.length; index++)
      {'from': 'step_${index - 1}', 'to': 'step_$index'},
  ],
  'createdAt': '2026-11-01T10:00:00.000Z',
  'updatedAt': updatedAt,
};

/// An AREA server for the tests: `GET /health`, Better Auth's account
/// routes for [ada], answered like the real server
/// (`server/src/auth/auth.test.ts`), and her [workflows]. Records every
/// request.
class FakeAreaServer {
  final requests = <http.Request>[];
  final _sessions = <String>{};

  /// Ada's workflows, newest first.
  final workflows = [
    workflowJson('wf-1', 'PR to Discord'),
    workflowJson(
      'wf-2',
      'Mail digest',
      enabled: false,
      types: ['gmail.email_received', 'logic.if', 'discord.send_message'],
    ),
  ];

  /// Starts with a valid session, as after an earlier sign-in.
  void signInEarlier() => _sessions.add(sessionCookie);

  /// The paths of the recorded requests, e.g. `POST /auth/sign-in/email`.
  List<String> get calls =>
      requests.map((r) => '${r.method} ${r.url.path}').toList();

  Future<http.Response> handle(http.Request request) async {
    requests.add(request);
    final cookie = request.headers['cookie'];
    final signedIn = cookie != null && _sessions.contains(cookie);
    return switch ('${request.method} ${request.url.path}') {
      'GET /health' => _json({'status': 'ok'}),
      'POST /auth/sign-in/email' => _signIn(request),
      'POST /auth/sign-up/email' => _signUp(request),
      'GET /auth/get-session' =>
        signedIn
            ? _json({'session': {}, 'user': _user(ada.name, ada.email)})
            : _json(null),
      'POST /auth/sign-out' => _signOut(cookie),
      _ when request.url.path.startsWith('/workflows') && !signedIn => _error(
        401,
        'Unauthorized',
      ),
      'GET /workflows' => _listWorkflows(request.url),
      final route when route.startsWith('PATCH /workflows/') => _setEnabled(
        request.url.pathSegments.last,
        request,
      ),
      _ => http.Response('Not found', 404),
    };
  }

  /// One page of [workflows]; the cursor is the index of the next item.
  http.Response _listWorkflows(Uri url) {
    final start = int.parse(url.queryParameters['cursor'] ?? '0');
    final limit = int.parse(url.queryParameters['limit'] ?? '20');
    final end = (start + limit).clamp(0, workflows.length);
    return _json({
      'items': workflows.sublist(start, end),
      'nextCursor': end < workflows.length ? '$end' : null,
    });
  }

  http.Response _setEnabled(String id, http.Request request) {
    final index = workflows.indexWhere((w) => w['id'] == id);
    if (index < 0) return _error(404, 'Workflow not found');
    final body = jsonDecode(request.body) as Map<String, Object?>;
    workflows[index] = {
      ...workflows[index],
      'enabled': body['enabled'],
      'updatedAt': '2026-12-02T10:00:00.000Z',
    };
    return _json(workflows[index]);
  }

  static http.Response _error(int status, String message) => _json({
    'statusCode': status,
    'error': status == 401 ? 'Unauthorized' : 'Not Found',
    'message': message,
  }, status);

  http.Response _signIn(http.Request request) {
    final body = jsonDecode(request.body) as Map<String, Object?>;
    if (body['email'] != ada.email || body['password'] != ada.password) {
      return _json({
        'code': 'INVALID_EMAIL_OR_PASSWORD',
        'message': 'Invalid email or password',
      }, 401);
    }
    return _session(ada.name, ada.email);
  }

  http.Response _signUp(http.Request request) {
    final body = jsonDecode(request.body) as Map<String, Object?>;
    if (body['email'] == ada.email) {
      return _json({
        'code': 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
        'message': 'User already exists. Use another email.',
      }, 422);
    }
    return _session(body['name']! as String, body['email']! as String);
  }

  http.Response _signOut(String? cookie) {
    _sessions.remove(cookie);
    return _json({'success': true});
  }

  http.Response _session(String name, String email) {
    _sessions.add(sessionCookie);
    return _json(
      {'token': 'ada-token', 'user': _user(name, email)},
      200,
      {
        // Two cookies joined by a comma, as the http package gives them.
        'set-cookie':
            '$sessionCookie; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax,'
            'better-auth.dont_remember=; Max-Age=0; Path=/',
      },
    );
  }

  static Map<String, Object?> _user(String name, String email) => {
    'id': 'user-1',
    'name': name,
    'email': email,
  };

  static http.Response _json(
    Object? body, [
    int status = 200,
    Map<String, String> headers = const {},
  ]) => http.Response(
    jsonEncode(body),
    status,
    headers: {'content-type': 'application/json', ...headers},
  );
}
