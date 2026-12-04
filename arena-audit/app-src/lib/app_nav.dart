import 'package:flutter/material.dart';

/// Global navigator key — single source for stack resets from anywhere
/// (main's MaterialApp wires it). Avoids touching dead contexts.
final GlobalKey<NavigatorState> appNavKey = GlobalKey<NavigatorState>();
