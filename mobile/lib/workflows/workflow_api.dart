import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../server/server_address.dart';

/// What the list shows of a workflow (`Workflow` in `server/openapi.json`).
/// Building and editing workflows is web only (subject p.5).
final class WorkflowSummary {
  const WorkflowSummary({
    required this.id,
    required this.name,
    required this.enabled,
    required this.services,
    required this.stepCount,
    required this.updatedAt,
  });

  final String id;
  final String name;
  final bool enabled;

  /// The services the workflow uses, trigger first, each once: `github`,
  /// `discord`… The `logic` steps (conditions) are not a service.
  final List<String> services;
  final int stepCount;
  final DateTime updatedAt;

  WorkflowSummary copyWith({required bool enabled}) => WorkflowSummary(
    id: id,
    name: name,
    enabled: enabled,
    services: services,
    stepCount: stepCount,
    updatedAt: updatedAt,
  );

  static WorkflowSummary? fromJson(Object? json) {
    if (json case {
      'id': final String id,
      'name': final String name,
      'enabled': final bool enabled,
      'nodes': final List<Object?> nodes,
      'links': final List<Object?> links,
      'updatedAt': final String updatedAt,
    }) {
      final types = <String, String>{
        for (final node in nodes)
          if (node case {'name': final String name, 'type': final String type})
            name: type,
      };
      final updated = DateTime.tryParse(updatedAt);
      if (types.length != nodes.length || updated == null) return null;
      return WorkflowSummary(
        id: id,
        name: name,
        enabled: enabled,
        services: _services(types, links),
        stepCount: nodes.length,
        updatedAt: updated,
      );
    }
    return null;
  }

  /// The service of each step (`github.pr_opened` → `github`), the trigger's
  /// first: the trigger is the step no link leads to.
  static List<String> _services(
    Map<String, String> types,
    List<Object?> links,
  ) {
    final targets = {
      for (final link in links)
        if (link case {'to': final String to}) to,
    };
    final ordered = [
      ...types.entries.where((entry) => !targets.contains(entry.key)),
      ...types.entries.where((entry) => targets.contains(entry.key)),
    ];
    return {for (final entry in ordered) entry.value.split('.').first}
        .where((service) => service != 'logic')
        .toList();
  }
}

/// One page of `GET /workflows`, newest first.
final class WorkflowPage {
  const WorkflowPage(this.items, this.nextCursor);

  final List<WorkflowSummary> items;

  /// Asks for the next page; null on the last one.
  final String? nextCursor;
}

/// Why a call failed.
enum ApiFailure {
  /// The session is no longer valid: sign in again.
  signedOut,

  /// The workflow no longer exists, deleted from another device.
  notFound,
  unreachable,
  server,
}

sealed class ApiResult<T> {
  const ApiResult();
}

final class ApiSuccess<T> extends ApiResult<T> {
  const ApiSuccess(this.value);

  final T value;
}

final class ApiError<T> extends ApiResult<T> {
  const ApiError(this.failure);

  final ApiFailure failure;
}

/// The workflow routes of the server, for a signed-in user (their cookie).
class WorkflowApi {
  WorkflowApi(this._client, {this.timeout = const Duration(seconds: 10)});

  final http.Client _client;
  final Duration timeout;

  static const pageSize = 20;

  Future<ApiResult<WorkflowPage>> list(
    ServerAddress server,
    String cookie, {
    String? cursor,
  }) async {
    final url = server
        .resolve('workflows')
        .replace(queryParameters: {'limit': '$pageSize', 'cursor': ?cursor});
    return _call(() => _client.get(url, headers: _headers(cookie)), (json) {
      if (json case {'items': final List<Object?> items}) {
        final workflows = items.map(WorkflowSummary.fromJson).toList();
        final next = json['nextCursor'];
        if (workflows.contains(null) || (next != null && next is! String)) {
          return null;
        }
        return WorkflowPage(workflows.cast(), next as String?);
      }
      return null;
    });
  }

  /// Turns the workflow on or off; returns it as the server saved it.
  Future<ApiResult<WorkflowSummary>> setEnabled(
    ServerAddress server,
    String cookie,
    String id, {
    required bool enabled,
  }) => _call(
    () => _client.patch(
      _workflowUrl(server, id),
      headers: _headers(cookie),
      body: jsonEncode({'enabled': enabled}),
    ),
    WorkflowSummary.fromJson,
  );

  Future<ApiResult<T>> _call<T>(
    Future<http.Response> Function() send,
    T? Function(Object? json) read,
  ) async {
    final http.Response response;
    try {
      response = await send().timeout(timeout);
    } on TimeoutException {
      return const ApiError(ApiFailure.unreachable);
    } on http.ClientException {
      return const ApiError(ApiFailure.unreachable);
    } on IOException {
      return const ApiError(ApiFailure.unreachable);
    }
    switch (response.statusCode) {
      case HttpStatus.ok:
        break;
      case HttpStatus.unauthorized:
        return const ApiError(ApiFailure.signedOut);
      case HttpStatus.notFound:
        return const ApiError(ApiFailure.notFound);
      default:
        return const ApiError(ApiFailure.server);
    }
    final Object? json;
    try {
      json = jsonDecode(response.body);
    } on FormatException {
      return const ApiError(ApiFailure.server);
    }
    return switch (read(json)) {
      null => const ApiError(ApiFailure.server),
      final value => ApiSuccess(value),
    };
  }

  /// `workflows/{id}`, the id kept in one path segment whatever it holds.
  static Uri _workflowUrl(ServerAddress server, String id) {
    final list = server.resolve('workflows');
    return list.replace(pathSegments: [...list.pathSegments, id]);
  }

  static Map<String, String> _headers(String cookie) => {
    'accept': 'application/json',
    'content-type': 'application/json',
    'cookie': cookie,
  };
}
