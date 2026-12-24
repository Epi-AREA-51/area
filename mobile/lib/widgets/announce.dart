import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';

/// Reads [message] out to screen reader users, e.g. an error or a progress.
void announce(BuildContext context, String message) =>
    SemanticsService.sendAnnouncement(
      View.of(context),
      message,
      Directionality.of(context),
    );
