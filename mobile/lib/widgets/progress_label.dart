import 'package:material_ui/material_ui.dart';

/// A small spinner and its text, shown in a button while it works.
class ProgressLabel extends StatelessWidget {
  const ProgressLabel({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: 12,
    children: [
      const SizedBox.square(
        dimension: 16,
        child: CircularProgressIndicator(strokeWidth: 2),
      ),
      Flexible(child: Text(label)),
    ],
  );
}
