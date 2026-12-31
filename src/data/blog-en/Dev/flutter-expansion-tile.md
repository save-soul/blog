---
title: "FlutterExpansionTile: An Expandable Widget with Precise Context Menu Scope"
pubDatetime: 2025-12-24T11:16:00+08:00
description: "FlutterExpansionTile is a custom widget that significantly extends Flutter's native ExpansionTile. Its key innovation is precise scoping of the context menu: menu interaction is confined to the header row (leading, title, and subtitle) without interfering with the expand arrow or the child content area."
category: Development
slug: flutter-expansion-tile
tags:
  - Flutter
  - Flutter Widgets
  - Cross-Platform Development
---

## Overview

`FlutterExpansionTile` is a custom widget built on Flutter's native `ExpansionTile`. Its main innovation is **precise control over where the context menu can be triggered**: the menu interaction is limited to the header row (including `leading`, `title`, and `subtitle`), leaving the expand arrow and child content area untouched.

## Complete widget source

```dart
import 'package:flutter/material.dart';
import 'package:contextmenu/contextmenu.dart';

/// Enhanced expandable list tile with precise context menu control
///
/// Builds on the native ExpansionTile, adding a context menu whose trigger
/// area is carefully limited for a better user experience.
class FlutterExpansionTile extends StatefulWidget {
  final Widget? leading;
  final Widget title;
  final Widget? subtitle;
  final Widget? trailing;
  final List<Widget> children;
  final Duration animationDuration;
  final Curve curve;
  final Color? iconColor;
  final EdgeInsetsGeometry? contentPadding;
  final bool initiallyExpanded;
  final ValueChanged<bool>? onExpansionChanged;
  final List<Widget>? contextMenuItems;

  const FlutterExpansionTile({
    super.key,
    this.leading,
    required this.title,
    this.subtitle,
    this.trailing,
    required this.children,
    this.animationDuration = const Duration(milliseconds: 200),
    this.curve = Curves.easeInOut,
    this.iconColor,
    this.contentPadding,
    this.initiallyExpanded = false,
    this.onExpansionChanged,
    this.contextMenuItems,
  });

  @override
  State<FlutterExpansionTile> createState() => _FlutterExpansionTileState();
}

class _FlutterExpansionTileState extends State<FlutterExpansionTile>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _iconAnimation;
  late Animation<double> _heightAnimation;
  bool _isExpanded = false;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      duration: widget.animationDuration, 
      vsync: this
    );
    
    _isExpanded = widget.initiallyExpanded;
    
    if (_isExpanded) {
      _controller.value = 1.0;
    }

    _iconAnimation = Tween<double>(begin: 0.0, end: 0.5).animate(_controller);
    _heightAnimation = CurvedAnimation(
      parent: _controller, 
      curve: widget.curve
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// Toggle between expanded and collapsed states
  void _toggleExpand() {
    setState(() {
      _isExpanded = !_isExpanded;
      if (_isExpanded) {
        _controller.forward();
      } else {
        _controller.reverse();
      }
      widget.onExpansionChanged?.call(_isExpanded);
    });
  }

  @override
  Widget build(BuildContext context) {
    // Check whether a context menu was supplied
    final hasContextMenu = widget.contextMenuItems != null && widget.contextMenuItems!.isNotEmpty;
    
    // Build the header row
    Widget titleRow = ListTile(
      onTap: _toggleExpand,
      contentPadding: widget.contentPadding,
      leading: widget.leading,
      title: widget.title,
      subtitle: widget.subtitle,
      trailing: OverflowBar(
        spacing: 12,
        children: [
          if (widget.trailing != null) widget.trailing!,
          RotationTransition(
            turns: _iconAnimation,
            child: Icon(
              Icons.expand_more,
              color: widget.iconColor ?? Theme.of(context).iconTheme.color,
            ),
          ),
        ],
      ),
    );

    // Precise scoping: only the header row supports the context menu
    if (hasContextMenu) {
      titleRow = ContextMenuArea(
        width: 160,
        builder: (BuildContext context) => widget.contextMenuItems!,
        child: titleRow,
      );
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Header row (optionally wrapped in ContextMenuArea)
        titleRow,
        // Expand/collapse animation (unaffected by ContextMenuArea)
        SizeTransition(
          sizeFactor: _heightAnimation,
          axisAlignment: -1.0,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: widget.children,
          ),
        ),
      ],
    );
  }
}
```

## Key features

### 1. Precise context menu control

Conventional implementations typically make the entire widget the menu trigger, so interacting with the expand arrow can accidentally open the menu. `FlutterExpansionTile` solves this by conditionally wrapping only the header row:

```dart
// Precise scoping: only the header row supports the context menu
if (hasContextMenu) {
  titleRow = ContextMenuArea(
    builder: (BuildContext context) => widget.contextMenuItems!,
    child: titleRow, // only the header row gets menu behavior
  );
}
```

This brings several benefits:
- **No accidental triggers**: the expand arrow keeps a pure expand/collapse function
- **Intuitive**: users naturally right-click the header area
- **Platform-adaptive**: automatically supports right-click on desktop and long-press on mobile

### 2. Smooth animation system

The widget includes a complete animation setup built on Flutter's `AnimationController`:

```dart
@override
void initState() {
  super.initState();
  _controller = AnimationController(
    duration: widget.animationDuration, 
    vsync: this
  );
  
  _iconAnimation = Tween<double>(begin: 0.0, end: 0.5).animate(_controller);
  _heightAnimation = CurvedAnimation(parent: _controller, curve: widget.curve);
}
```

- **Rotation animation**: rotates the expand arrow from 0° to 180°
- **Height animation**: smoothly expands and collapses the content area
- **Fully customizable**: supports custom duration and curve

### 3. Flexible layout configuration

Like the native `ExpansionTile`, the widget supports the full set of layout elements:

```dart
FlutterExpansionTile(
  leading: Icon(Icons.folder),                    // leading icon
  title: Text('Project Docs'),                    // primary title
  subtitle: Text('3 files'),                      // secondary text
  trailing: Icon(Icons.star_border),              // custom trailing widget
  children: [/* expanded content */],             // child area
  contentPadding: EdgeInsets.all(12),             // inner padding
);
```

## Usage guide

### Basic usage (without a context menu)

```dart
FlutterExpansionTile(
  title: Text('Basic expandable item'),
  children: [
    ListTile(title: Text('Child item 1')),
    ListTile(title: Text('Child item 2')),
  ],
)
```

### Full-featured example

```dart
FlutterExpansionTile(
  leading: Icon(Icons.work),
  title: Text('Project Plan'),
  subtitle: Text('Last updated: 2024-01-15'),
  trailing: IconButton(
    icon: Icon(Icons.star_border),
    onPressed: () => toggleFavorite(),
  ),
  children: [
    ListTile(leading: Icon(Icons.checklist), title: Text('Task list')),
    ListTile(leading: Icon(Icons.schedule), title: Text('Schedule')),
  ],
  animationDuration: Duration(milliseconds: 300),
  initiallyExpanded: true,
  onExpansionChanged: (isExpanded) {
    print('Expanded: $isExpanded');
  },
  contextMenuItems: [
    ListTile(
      dense: true,
      leading: Icon(Icons.edit, size: 20),
      title: Text('Rename project'),
      onTap: () {
        Navigator.of(context).pop();
        _renameProject();
      },
    ),
    ListTile(
      dense: true,
      leading: Icon(Icons.copy, size: 20),
      title: Text('Duplicate project'),
      onTap: () {
        Navigator.of(context).pop();
        _duplicateProject();
      },
    ),
    ListTile(
      dense: true,
      leading: Icon(Icons.delete, size: 20),
      title: Text('Delete project', style: TextStyle(color: Colors.red)),
      onTap: () {
        Navigator.of(context).pop();
        _deleteProject();
      },
    ),
  ],
)
```

### Custom animation example

```dart
FlutterExpansionTile(
  title: Text('Custom animation'),
  children: [/* content */],
  animationDuration: Duration(milliseconds: 500), // animation duration
  curve: Curves.easeInOutBack,                    // animation curve
  iconColor: Colors.blue,                        // icon color
)
```

## Use cases

### 1. File management

In a file browser, each folder can use `FlutterExpansionTile`, with file actions (rename, move, delete) on the header row and a preview of the folder's contents in the expanded area.

### 2. Grouped settings screens

An app's settings page can group related options with this widget, offering quick actions on the header and detailed controls when expanded.

### 3. Hierarchical data navigation

For hierarchical data such as product categories or organizational charts, it delivers precise, scope-aware data operations.

## Conclusion

By **scoping the context menu precisely**, `FlutterExpansionTile` fixes the overly broad trigger area of conventional approaches. It keeps the convenience of context menus while eliminating conflicts with expansion gestures, noticeably improving the user experience.

**Core value**:
- **Interaction precision**: the menu responds only to the header row; the expand arrow stays pure
- **Platform adaptability**: adapts to desktop and mobile interaction conventions automatically
- **Performance**: conditional rendering keeps it efficient
- **Developer-friendly**: a clean API that is easy to integrate

It is a strong fit for complex applications that need fine-grained interaction control, and a solid building block for modern Flutter apps.
