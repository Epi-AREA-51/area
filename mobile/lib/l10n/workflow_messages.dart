import '../workflows/workflow_api.dart';
import 'app_localizations.dart';

/// Translated texts for the workflow calls' outcomes.
extension WorkflowMessages on AppLocalizations {
  String apiFailure(ApiFailure failure) => switch (failure) {
    ApiFailure.signedOut => sessionEnded,
    ApiFailure.unreachable => authUnreachable,
    ApiFailure.notFound || ApiFailure.server => authServerError,
  };
}
