import 'package:material_ui/material_ui.dart';

import '../auth/auth_client.dart';
import '../l10n/app_localizations.dart';
import '../l10n/workflow_messages.dart';
import '../server/server_address.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.g.dart';
import '../widgets/progress_label.dart';
import '../workflows/services.dart';
import '../workflows/workflow_api.dart';

/// The signed-in user's workflows, newest first: they can turn each on or
/// off. Building and editing workflows is done on the website.
class WorkflowListScreen extends StatefulWidget {
  const WorkflowListScreen({
    super.key,
    required this.api,
    required this.server,
    required this.cookie,
    required this.user,
    required this.onSessionEnded,
    required this.onSignOut,
    required this.onChangeServer,
  });

  final WorkflowApi api;
  final ServerAddress server;
  final String cookie;
  final AreaUser user;

  /// The server refused the session: the app asks to sign in again.
  final VoidCallback onSessionEnded;
  final VoidCallback onSignOut;
  final VoidCallback onChangeServer;

  @override
  State<WorkflowListScreen> createState() => _WorkflowListScreenState();
}

class _WorkflowListScreenState extends State<WorkflowListScreen> {
  /// Null until the first page arrives.
  List<WorkflowSummary>? _workflows;
  String? _nextCursor;

  /// Why the first page could not be loaded.
  ApiFailure? _loadFailure;
  bool _loadingMore = false;

  /// The workflows whose switch waits for the server.
  final _saving = <String>{};

  /// Counts the reloads, so that a page asked before one is dropped.
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    final generation = ++_generation;
    final result = await widget.api.list(widget.server, widget.cookie);
    if (!mounted || generation != _generation) return;
    switch (result) {
      case ApiSuccess(:final value):
        setState(() {
          _workflows = value.items;
          _nextCursor = value.nextCursor;
          _loadFailure = null;
          _loadingMore = false;
        });
      case ApiError(failure: ApiFailure.signedOut):
        widget.onSessionEnded();
      case ApiError(:final failure):
        if (_workflows == null) {
          setState(() => _loadFailure = failure);
        } else {
          _tell(_loadFailedMessage(failure));
        }
    }
  }

  void _retry() {
    setState(() => _loadFailure = null);
    _reload();
  }

  Future<void> _showMore() async {
    final cursor = _nextCursor;
    if (cursor == null || _loadingMore) return;
    final generation = _generation;
    setState(() => _loadingMore = true);
    final result = await widget.api.list(
      widget.server,
      widget.cookie,
      cursor: cursor,
    );
    if (!mounted || generation != _generation) return;
    setState(() => _loadingMore = false);
    switch (result) {
      case ApiSuccess(:final value):
        setState(() {
          final known = {for (final w in _workflows!) w.id};
          _workflows = [
            ..._workflows!,
            ...value.items.where((w) => !known.contains(w.id)),
          ];
          _nextCursor = value.nextCursor;
        });
      case ApiError(failure: ApiFailure.signedOut):
        widget.onSessionEnded();
      case ApiError(:final failure):
        _tell(_loadFailedMessage(failure));
    }
  }

  /// Turns [workflow] on or off at once, and back if the server refuses.
  Future<void> _setEnabled(WorkflowSummary workflow, bool enabled) async {
    setState(() {
      _saving.add(workflow.id);
      _replace(workflow.copyWith(enabled: enabled));
    });
    final result = await widget.api.setEnabled(
      widget.server,
      widget.cookie,
      workflow.id,
      enabled: enabled,
    );
    if (!mounted) return;
    final l10n = AppLocalizations.of(context);
    setState(() => _saving.remove(workflow.id));
    switch (result) {
      case ApiSuccess(:final value):
        setState(() => _replace(value));
      case ApiError(failure: ApiFailure.signedOut):
        widget.onSessionEnded();
      case ApiError(failure: ApiFailure.notFound):
        setState(() => _workflows?.removeWhere((w) => w.id == workflow.id));
        _tell(l10n.workflowGone(workflow.name));
      case ApiError(:final failure):
        setState(() => _replace(workflow));
        _tell(
          '${l10n.workflowToggleFailed(workflow.name)} '
          '${l10n.apiFailure(failure)}',
        );
    }
  }

  void _replace(WorkflowSummary workflow) {
    final workflows = _workflows;
    if (workflows == null) return;
    final index = workflows.indexWhere((w) => w.id == workflow.id);
    if (index >= 0) workflows[index] = workflow;
  }

  String _loadFailedMessage(ApiFailure failure) {
    final l10n = AppLocalizations.of(context);
    return '${l10n.workflowsLoadFailed} ${l10n.apiFailure(failure)}';
  }

  /// A snack bar: screen readers read it out.
  void _tell(String message) => ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.appTitle),
        actions: [
          _AccountMenu(
            user: widget.user,
            server: widget.server,
            onSignOut: widget.onSignOut,
            onChangeServer: widget.onChangeServer,
          ),
          const SizedBox(width: AreaSpace.s2),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _reload,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(AreaSpace.s6),
            children: [
              Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 600),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: AreaSpace.s4,
                    children: [
                      Semantics(
                        header: true,
                        child: Text(
                          l10n.workflowsTitle,
                          style: theme.textTheme.headlineMedium,
                        ),
                      ),
                      ..._content(l10n),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _content(AppLocalizations l10n) {
    final theme = Theme.of(context);
    final workflows = _workflows;
    if (workflows == null) {
      final failure = _loadFailure;
      if (failure == null) {
        return [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: AreaSpace.s8),
            child: Center(child: ProgressLabel(label: l10n.loadingWorkflows)),
          ),
        ];
      }
      return [
        Text(_loadFailedMessage(failure), style: theme.textTheme.bodyLarge),
        FilledButton(onPressed: _retry, child: Text(l10n.retry)),
      ];
    }
    if (workflows.isEmpty) {
      return [
        const SizedBox(height: AreaSpace.s4),
        Text(l10n.workflowsEmptyTitle, style: theme.textTheme.titleLarge),
        Text(l10n.workflowsEmptyBody, style: theme.textTheme.bodyLarge),
      ];
    }
    return [
      for (final workflow in workflows)
        _WorkflowCard(
          key: ValueKey(workflow.id),
          workflow: workflow,
          saving: _saving.contains(workflow.id),
          onChanged: (enabled) => _setEnabled(workflow, enabled),
        ),
      if (_nextCursor != null)
        OutlinedButton(
          onPressed: _loadingMore ? null : _showMore,
          child: _loadingMore
              ? ProgressLabel(label: l10n.loadingMore)
              : Text(l10n.showMore),
        ),
    ];
  }
}

enum _AccountAction { changeServer, signOut }

/// Who is signed in and where, with the account's actions.
class _AccountMenu extends StatelessWidget {
  const _AccountMenu({
    required this.user,
    required this.server,
    required this.onSignOut,
    required this.onChangeServer,
  });

  final AreaUser user;
  final ServerAddress server;
  final VoidCallback onSignOut;
  final VoidCallback onChangeServer;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final palette = paletteOf(context);
    final name = user.name.trim();
    return PopupMenuButton<_AccountAction>(
      tooltip: l10n.accountMenu,
      icon: CircleAvatar(
        radius: 18,
        backgroundColor: palette.funOrange,
        foregroundColor: funInk,
        child: Text(
          name.isEmpty ? '?' : name.characters.first.toUpperCase(),
          style: AreaType.labelButton.copyWith(color: funInk),
        ),
      ),
      onSelected: (action) => switch (action) {
        _AccountAction.changeServer => onChangeServer(),
        _AccountAction.signOut => onSignOut(),
      },
      itemBuilder: (context) => [
        PopupMenuItem(
          enabled: false,
          child: DefaultTextStyle.merge(
            style: TextStyle(color: theme.colorScheme.onSurface),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: AreaSpace.s1,
              children: [
                Text(l10n.signedInAs(user.name), style: AreaType.label),
                Text(user.email),
                Text(
                  l10n.homeServer(server.toString()),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ),
        const PopupMenuDivider(),
        PopupMenuItem(
          value: _AccountAction.changeServer,
          child: Text(l10n.changeServer),
        ),
        PopupMenuItem(value: _AccountAction.signOut, child: Text(l10n.signOut)),
      ],
    );
  }
}

class _WorkflowCard extends StatelessWidget {
  const _WorkflowCard({
    super.key,
    required this.workflow,
    required this.saving,
    required this.onChanged,
  });

  final WorkflowSummary workflow;

  /// The switch waits for the server: a second tap would race the first.
  final bool saving;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final details = [
      l10n.workflowSteps(workflow.stepCount),
      l10n.workflowUpdated(workflow.updatedAt.toLocal()),
    ].join(' · ');
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AreaSpace.s4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AreaSpace.s3,
          children: [
            Row(
              spacing: AreaSpace.s2,
              children: [
                Expanded(child: _ServiceBadges(services: workflow.services)),
                _StatusChip(enabled: workflow.enabled),
              ],
            ),
            Row(
              spacing: AreaSpace.s2,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: AreaSpace.s1,
                    children: [
                      Text(workflow.name, style: theme.textTheme.titleLarge),
                      Text(
                        details,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                Semantics(
                  container: true,
                  label: l10n.workflowToggle(workflow.name),
                  child: Switch(
                    value: workflow.enabled,
                    onChanged: saving ? null : onChanged,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// A coloured disc per service, with its initial; read out as a list.
class _ServiceBadges extends StatelessWidget {
  const _ServiceBadges({required this.services});

  final List<String> services;

  @override
  Widget build(BuildContext context) {
    if (services.isEmpty) return const SizedBox.shrink();
    final l10n = AppLocalizations.of(context);
    final palette = paletteOf(context);
    return Semantics(
      container: true,
      label: l10n.workflowServices(services.map(serviceName).join(', ')),
      child: ExcludeSemantics(
        child: Wrap(
          spacing: AreaSpace.s1,
          runSpacing: AreaSpace.s1,
          children: [
            for (final service in services)
              Container(
                width: 32,
                height: 32,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: serviceColor(palette, service),
                  shape: BoxShape.circle,
                ),
                child: Text(
                  serviceName(service).characters.first,
                  style: AreaType.labelButton.copyWith(color: funInk),
                  textScaler: TextScaler.noScaling,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// "Active" or "Inactive", as on the website's cards. The switch says the
/// same to screen readers, so the chip is not read out.
class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.enabled});

  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = paletteOf(context);
    return ExcludeSemantics(
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: enabled ? palette.funGreen : palette.secondary,
          borderRadius: BorderRadius.circular(AreaRadius.full),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AreaSpace.s3,
            vertical: AreaSpace.s1,
          ),
          child: Text(
            enabled ? l10n.workflowActive : l10n.workflowInactive,
            style: AreaType.label.copyWith(
              color: enabled ? funInk : palette.secondaryForeground,
            ),
          ),
        ),
      ),
    );
  }
}
