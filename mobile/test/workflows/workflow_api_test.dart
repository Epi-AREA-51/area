import 'dart:async';
import 'dart:convert';

import 'package:client/server/server_address.dart';
import 'package:client/workflows/workflow_api.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import '../fake_area_server.dart';

final server = switch (ServerAddress.parse('https://area.test/api')) {
  ValidServerAddress(:final address) => address,
  InvalidServerAddress() => throw StateError('test address refused'),
};

const cookie = 'better-auth.session_token=abc.def';

WorkflowApi answering(int status, String body) => WorkflowApi(
  MockClient((_) async => http.Response(body, status)),
  timeout: const Duration(milliseconds: 50),
);

ApiFailure? failureOf(ApiResult<Object?> result) => switch (result) {
  ApiError(:final failure) => failure,
  ApiSuccess() => null,
};

void main() {
  group('a workflow', () {
    test('is read from the server’s JSON', () {
      final workflow = WorkflowSummary.fromJson(workflowJson('wf-1', 'PR'))!;
      expect(workflow.id, 'wf-1');
      expect(workflow.name, 'PR');
      expect(workflow.enabled, isTrue);
      expect(workflow.services, ['github', 'discord']);
      expect(workflow.stepCount, 2);
      expect(workflow.updatedAt, DateTime.utc(2026, 12, 1, 10));
    });

    test('lists its services trigger first, once each, without logic', () {
      final json = workflowJson(
        'wf-1',
        'Mail',
        types: ['gmail.email_received', 'logic.if', 'discord.send_message'],
      );
      // The nodes as saved by the builder, in any order.
      json['nodes'] = (json['nodes']! as List).reversed.toList()
        ..add({'name': 'again', 'type': 'discord.send_message', 'params': {}});
      json['links'] = [
        ...json['links']! as List,
        {'from': 'step_1', 'to': 'again'},
      ];

      final workflow = WorkflowSummary.fromJson(json)!;
      expect(workflow.services, ['gmail', 'discord']);
      expect(workflow.stepCount, 4);
    });

    test('is refused when a field is missing or wrong', () {
      expect(WorkflowSummary.fromJson({'id': 'wf-1'}), isNull);
      expect(
        WorkflowSummary.fromJson({
          ...workflowJson('wf-1', 'PR'),
          'updatedAt': 'yesterday',
        }),
        isNull,
      );
      expect(
        WorkflowSummary.fromJson({
          ...workflowJson('wf-1', 'PR'),
          'nodes': [
            {'name': 'step_0'},
          ],
        }),
        isNull,
      );
    });
  });

  group('list', () {
    test('asks for a page with the session cookie', () async {
      late http.Request sent;
      final api = WorkflowApi(
        MockClient((request) async {
          sent = request;
          return http.Response(
            jsonEncode({
              'items': [workflowJson('wf-1', 'PR')],
              'nextCursor': 'next-page',
            }),
            200,
          );
        }),
      );

      final result = await api.list(server, cookie, cursor: 'abc=');
      expect(sent.method, 'GET');
      expect(
        sent.url.toString(),
        'https://area.test/api/workflows?limit=20&cursor=abc%3D',
      );
      expect(sent.headers['cookie'], cookie);
      final page = (result as ApiSuccess<WorkflowPage>).value;
      expect(page.items.single.name, 'PR');
      expect(page.nextCursor, 'next-page');
    });

    test('the last page has no cursor', () async {
      final result = await answering(
        200,
        '{"items":[],"nextCursor":null}',
      ).list(server, cookie);
      final page = (result as ApiSuccess<WorkflowPage>).value;
      expect(page.items, isEmpty);
      expect(page.nextCursor, isNull);
    });

    for (final (status, body, failure) in [
      (401, '{"statusCode":401}', ApiFailure.signedOut),
      (500, '{"statusCode":500}', ApiFailure.server),
      (200, '<html>', ApiFailure.server),
      (200, '{"items":[{"id":"wf-1"}],"nextCursor":null}', ApiFailure.server),
      (200, '{"items":[],"nextCursor":3}', ApiFailure.server),
    ]) {
      test('$status $body is $failure', () async {
        final result = await answering(status, body).list(server, cookie);
        expect(failureOf(result), failure);
      });
    }

    test('a refused connection is unreachable', () async {
      final api = WorkflowApi(
        MockClient((_) => throw http.ClientException('Connection refused')),
      );
      expect(failureOf(await api.list(server, cookie)), ApiFailure.unreachable);
    });

    test('a server that does not answer is unreachable', () async {
      final api = WorkflowApi(
        MockClient((_) => Completer<http.Response>().future),
        timeout: const Duration(milliseconds: 10),
      );
      expect(failureOf(await api.list(server, cookie)), ApiFailure.unreachable);
    });
  });

  group('setEnabled', () {
    test('patches the workflow and returns it as saved', () async {
      late http.Request sent;
      final api = WorkflowApi(
        MockClient((request) async {
          sent = request;
          return http.Response(
            jsonEncode(workflowJson('wf/1', 'PR', enabled: false)),
            200,
          );
        }),
      );

      final result = await api.setEnabled(
        server,
        cookie,
        'wf/1',
        enabled: false,
      );
      expect(sent.method, 'PATCH');
      expect(sent.url.toString(), 'https://area.test/api/workflows/wf%2F1');
      expect(sent.headers['cookie'], cookie);
      expect(jsonDecode(sent.body), {'enabled': false});
      expect((result as ApiSuccess<WorkflowSummary>).value.enabled, isFalse);
    });

    test('a deleted workflow is not found', () async {
      final result = await answering(
        404,
        '{"statusCode":404}',
      ).setEnabled(server, cookie, 'wf-1', enabled: true);
      expect(failureOf(result), ApiFailure.notFound);
    });
  });
}
