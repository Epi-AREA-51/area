import 'package:material_ui/material_ui.dart';

void main() => runApp(const AreaApp());

class AreaApp extends StatelessWidget {
  const AreaApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'AREA',
      home: Scaffold(
        body: Center(
          child: Semantics(
            header: true,
            child: Text(
              'AREA',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
          ),
        ),
      ),
    );
  }
}
