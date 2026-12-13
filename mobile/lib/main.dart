import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'server/server_check.dart';
import 'server/server_settings.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    AreaApp(
      settings: await ServerSettings.load(),
      checker: ServerChecker(http.Client()),
    ),
  );
}
