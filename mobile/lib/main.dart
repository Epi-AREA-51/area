import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'auth/auth_client.dart';
import 'auth/session.dart';
import 'auth/session_vault.dart';
import 'server/server_check.dart';
import 'server/server_settings.dart';
import 'workflows/workflow_api.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final client = http.Client();
  runApp(
    AreaApp(
      settings: await ServerSettings.load(),
      checker: ServerChecker(client),
      session: Session(
        client: AuthClient(client),
        vault: const SecureSessionVault(),
      ),
      workflows: WorkflowApi(client),
    ),
  );
}
