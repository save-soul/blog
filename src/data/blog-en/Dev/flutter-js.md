---
title: "Running JavaScript in Flutter: A Complete Guide to flutter_js"
pubDatetime: 2025-12-27T18:30:00+08:00
description: flutter_js is a Flutter plugin that executes JavaScript inside Flutter apps. Through a cross-platform JavaScript runtime, it offers a lightweight solution without relying on a WebView, supporting iOS, Android, Web, Windows, macOS, and Linux. Compared with traditional approaches, it delivers better performance, a smaller footprint, and a more complete two-way communication mechanism — ideal for integrating JS computation, reusing existing JS libraries, or building dynamic scripting features in Flutter.
category: Development
slug: flutter-js
tags:
  - Flutter
  - JavaScript
  - Cross-Platform Development
  - flutter_js
---

## What is flutter_js?

`flutter_js` is a powerful Flutter plugin that lets you execute JavaScript inside a Flutter app. It provides a cross-platform JavaScript runtime, allowing JS code to run seamlessly on mobile, web, and desktop.

## Key features

1. **Cross-platform**: supports iOS, Android, Web, Windows, macOS, and Linux
2. **Multiple engines**: uses the most suitable JavaScript engine on each platform
3. **Simple API**: an intuitive interface makes JS execution straightforward
4. **Async support**: handles asynchronous JavaScript cleanly
5. **Two-way communication**: supports calls in both directions between Dart and JavaScript

## Installation

Add the dependency to `pubspec.yaml`:

```yaml
dependencies:
  flutter_js: ^0.8.5
```

Then run:
```bash
flutter pub get
```

## Advantages over other libraries

- Runs JavaScript without a WebView widget
- Lighter and faster
- Supports multiple JavaScript engines
- Offers finer-grained control

## Basic usage

### 1. Initialize the JavaScript runtime

```dart
import 'package:flutter_js/flutter_js.dart';

void main() async {
  // Create the JavaScript runtime
  final jsRuntime = getJavascriptRuntime();
  
  // Execute simple JavaScript
  final result = jsRuntime.evaluate('1 + 2');
  print('Result: ${result.rawResult}'); // 3
  print('String result: ${result.stringResult}'); // 3
  
  // Remember to release resources
  jsRuntime.dispose();
}
```

### 2. Execute more complex JavaScript

```dart
void executeComplexJavaScript() {
  final jsRuntime = getJavascriptRuntime();
  
  // Define JavaScript functions
  const jsCode = '''
    function greet(name) {
      return 'Hello, ' + name + '!';
    }
    
    function calculateCircleArea(radius) {
      return Math.PI * radius * radius;
    }
    
    // Call the functions
    const greeting = greet('World');
    const area = calculateCircleArea(5);
    
    // Return an object
    ({ greeting, area, timestamp: Date.now() });
  ''';
  
  final result = jsRuntime.evaluate(jsCode);
  
  if (!result.isError) {
    // Parse the returned JSON
    final jsonResult = result.rawResult as Map<String, dynamic>;
    print('Greeting: ${jsonResult['greeting']}');
    print('Area: ${jsonResult['area']}');
    print('Timestamp: ${jsonResult['timestamp']}');
  } else {
    print('Error: ${result.stringResult}');
  }
  
  jsRuntime.dispose();
}
```

## Advanced features

### 3. Dart–JavaScript interoperability

```dart
void dartJsInterop() {
  final jsRuntime = getJavascriptRuntime();
  
  // Define JavaScript functions and objects from Dart
  jsRuntime.evaluate('''
    window.multiply = function(a, b) {
      return a * b;
    };
    
    window.user = {
      name: 'Alice',
      age: 30,
      greet: function() {
        return 'I am ' + this.name;
      }
    };
  ''');
  
  // Call a JavaScript function
  final multiplyResult = jsRuntime.evaluate('multiply(6, 7)');
  print('6 * 7 = ${multiplyResult.rawResult}'); // 42
  
  // Access a JavaScript object
  final userName = jsRuntime.evaluate('user.name');
  print('User name: ${userName.stringResult}'); // Alice
  
  final greetResult = jsRuntime.evaluate('user.greet()');
  print('Greet: ${greetResult.stringResult}'); // I am Alice
  
  // Mutate a JavaScript object
  jsRuntime.evaluate('user.age = 31');
  final updatedAge = jsRuntime.evaluate('user.age');
  print('Updated age: ${updatedAge.rawResult}'); // 31
  
  jsRuntime.dispose();
}
```

### 4. Calling Dart functions from JavaScript

```dart
void callDartFromJs() {
  final jsRuntime = getJavascriptRuntime();
  
  // Register a Dart callback with JavaScript
  jsRuntime.onMessage('dartFunction', (args) {
    print('Called from JavaScript with args: $args');
    return 'Hello from Dart!';
  });
  
  // Register an async Dart function
  jsRuntime.onMessage('fetchData', (args) async {
    // Simulate an asynchronous operation
    await Future.delayed(Duration(seconds: 1));
    return {'status': 'success', 'data': [1, 2, 3, 4, 5]};
  });
  
  // Call the Dart functions from JavaScript
  jsRuntime.evaluate('''
    // Call the synchronous Dart function
    const dartResponse = callDartFunction('dartFunction', ['param1', 123]);
    console.log('Dart response:', dartResponse);
    
    // Call the asynchronous Dart function
    callDartFunction('fetchData', []).then(response => {
      console.log('Async response:', response);
    }).catch(error => {
      console.error('Error:', error);
    });
  ''');
  
  // Note: adjust the API to the flutter_js version you use
  jsRuntime.dispose();
}
```

### 5. Handling JavaScript Promises and async code

```dart
Future<void> handleAsyncJavaScript() async {
  final jsRuntime = getJavascriptRuntime();
  
  const asyncJsCode = '''
    async function fetchData() {
      // Simulate an async operation
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            data: [1, 2, 3],
            message: 'Data fetched successfully'
          });
        }, 1000);
      });
    }
    
    // Invoke the async function
    fetchData();
  ''';
  
  try {
    final result = await jsRuntime.evaluateAsync(asyncJsCode);
    
    if (!result.isError) {
      print('Async result: ${result.rawResult}');
    } else {
      print('Error: ${result.stringResult}');
    }
  } catch (e) {
    print('Exception: $e');
  }
  
  jsRuntime.dispose();
}
```

### 6. A complete Flutter app example

```dart
import 'package:flutter/material.dart';
import 'package:flutter_js/flutter_js.dart';

void main() => runApp(FlutterJSApp());

class FlutterJSApp extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Flutter JS Demo',
      theme: ThemeData(primarySwatch: Colors.blue),
      home: JSDemoScreen(),
    );
  }
}

class JSDemoScreen extends StatefulWidget {
  @override
  _JSDemoScreenState createState() => _JSDemoScreenState();
}

class _JSDemoScreenState extends State<JSDemoScreen> {
  late JavascriptRuntime jsRuntime;
  String output = '';
  TextEditingController codeController = TextEditingController(
    text: '''
// Enter your JavaScript code
function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

// Compute the Fibonacci sequence
const result = fibonacci(10);
`10th Fibonacci number: \${result}`;
    ''',
  );

  @override
  void initState() {
    super.initState();
    jsRuntime = getJavascriptRuntime();
  }

  @override
  void dispose() {
    jsRuntime.dispose();
    super.dispose();
  }

  void executeCode() {
    try {
      final result = jsRuntime.evaluate(codeController.text);
      
      setState(() {
        if (!result.isError) {
          output = '✅ Succeeded:\n${result.stringResult}';
        } else {
          output = '❌ Error:\n${result.stringResult}';
        }
      });
    } catch (e) {
      setState(() {
        output = '🚨 Exception:\n$e';
      });
    }
  }

  void runExample(String exampleName) {
    Map<String, String> examples = {
      'Math': '''
// Math example
const radius = 5;
const area = Math.PI * Math.pow(radius, 2);
const circumference = 2 * Math.PI * radius;

`Circle with radius \${radius}:
Area: \${area.toFixed(2)}
Circumference: \${circumference.toFixed(2)}`;
      ''',
      'Arrays': '''
// Array operations example
const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const evens = numbers.filter(n => n % 2 === 0);
const sum = numbers.reduce((acc, n) => acc + n, 0);
const average = sum / numbers.length;

`Original: [\${numbers.join(', ')}]
Evens: [\${evens.join(', ')}]
Sum: \${sum}
Average: \${average}`;
      ''',
      'Dates': '''
// Date handling example
const now = new Date();
const formattedDate = now.toLocaleDateString();
const formattedTime = now.toLocaleTimeString();
const dayOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()];

`Current time: 
Date: \${formattedDate}
Time: \${formattedTime}
Day: \${dayOfWeek}`;
      ''',
    };

    codeController.text = examples[exampleName] ?? '';
    executeCode();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('Flutter JS Demo'),
        actions: [
          PopupMenuButton<String>(
            onSelected: runExample,
            itemBuilder: (context) => [
              PopupMenuItem(value: 'Math', child: Text('Math')),
              PopupMenuItem(value: 'Arrays', child: Text('Arrays')),
              PopupMenuItem(value: 'Dates', child: Text('Dates')),
            ],
            icon: Icon(Icons.menu),
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(8.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'JavaScript Code',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 16,
                        ),
                      ),
                      SizedBox(height: 8),
                      Expanded(
                        child: TextField(
                          controller: codeController,
                          maxLines: null,
                          expands: true,
                          decoration: InputDecoration(
                            border: OutlineInputBorder(),
                            contentPadding: EdgeInsets.all(12),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            SizedBox(height: 16),
            ElevatedButton(
              onPressed: executeCode,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Text(
                  'Run JavaScript',
                  style: TextStyle(fontSize: 16),
                ),
              ),
            ),
            SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12.0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Output',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 16,
                      ),
                    ),
                    SizedBox(height: 8),
                    Container(
                      width: double.infinity,
                      padding: EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: Colors.grey[100],
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: SelectableText(
                        output.isEmpty ? 'Results will appear here...' : output,
                        style: TextStyle(fontFamily: 'monospace'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
```

## Best practices

### 1. Resource management

```dart
class JSExecutor {
  late JavascriptRuntime _runtime;
  
  JSExecutor() {
    _runtime = getJavascriptRuntime();
  }
  
  // Singleton pattern ensures a single runtime
  static final JSExecutor _instance = JSExecutor._internal();
  factory JSExecutor() => _instance;
  JSExecutor._internal();
  
  Future<dynamic> evaluate(String code) async {
    try {
      return _runtime.evaluate(code);
    } catch (e) {
      print('JS Execution Error: $e');
      rethrow;
    }
  }
  
  void dispose() {
    _runtime.dispose();
  }
}
```

### 2. Error handling

```dart
void safeJSEvaluation() {
  final jsRuntime = getJavascriptRuntime();
  
  try {
    final result = jsRuntime.evaluate('''
      // Code that may fail
      undefinedVariable.someMethod();
    ''');
    
    if (result.isError) {
      print('JavaScript error: ${result.stringResult}');
      // Handle the error
    } else {
      print('Result: ${result.rawResult}');
    }
  } catch (e) {
    print('Dart-side exception: $e');
  } finally {
    jsRuntime.dispose();
  }
}
```

### 3. Performance optimization

```dart
void optimizedJSUsage() {
  final jsRuntime = getJavascriptRuntime();
  
  // Pre-compile frequently used functions
  jsRuntime.evaluate('''
    // Pre-compile an expensive computation
    window.calculations = {
      // Use memoization to optimize recursion
      fibonacci: (function() {
        const cache = {};
        return function fib(n) {
          if (n in cache) return cache[n];
          if (n <= 1) return n;
          cache[n] = fib(n - 1) + fib(n - 2);
          return cache[n];
        };
      })(),
      
      // Other pre-compiled functions...
    };
  ''');
  
  // Reuse the pre-compiled function
  for (var i = 0; i < 10; i++) {
    final result = jsRuntime.evaluate('calculations.fibonacci($i)');
    print('fib($i) = ${result.rawResult}');
  }
  
  jsRuntime.dispose();
}
```

## Common pitfalls

### 1. Memory leaks

```dart
// ❌ Bad: creates a new runtime on every call
void badPractice() {
  final jsRuntime = getJavascriptRuntime(); // new instance each time
  jsRuntime.evaluate('someCode()');
  // Forgetting dispose() leaks memory
}

// ✅ Good: reuse a runtime and manage its lifecycle
class GoodPractice {
  late JavascriptRuntime _jsRuntime;
  bool _isDisposed = false;
  
  GoodPractice() {
    _jsRuntime = getJavascriptRuntime();
  }
  
  void evaluateCode(String code) {
    if (_isDisposed) throw Exception('Runtime already disposed');
    _jsRuntime.evaluate(code);
  }
  
  void dispose() {
    if (!_isDisposed) {
      _jsRuntime.dispose();
      _isDisposed = true;
    }
  }
}
```

### 2. Cross-platform differences

```dart
void handlePlatformDifferences() {
  final jsRuntime = getJavascriptRuntime();
  
  // Use feature detection
  jsRuntime.evaluate('''
    // Detect available APIs
    const features = {
      hasBigInt: typeof BigInt !== 'undefined',
      hasPromise: typeof Promise !== 'undefined',
      hasFetch: typeof fetch !== 'undefined',
      hasLocalStorage: typeof localStorage !== 'undefined',
    };
    
    // Adapt code to available features
    if (features.hasPromise) {
      // Use Promise
    } else {
      // Fallback
    }
  ''');
}
```

## Conclusion

`flutter_js` is a powerful and flexible library that makes running JavaScript in Flutter straightforward. Compared with other solutions, it offers better performance, a smaller package, and more flexible integration.

**Good fit for**:
- Running JavaScript computations inside the app
- Integrating JS libraries into a Flutter app
- Building a plugin system that loads JS code dynamically
- Reusing web business logic on mobile
- Creating a cross-platform scripting environment

**Things to keep in mind**:
1. Always manage `JavascriptRuntime`'s lifecycle properly
2. Be aware of differences between JS environments across platforms
3. Consider the performance cost of heavy computation
4. Handle asynchronous operations carefully

Used thoughtfully, `flutter_js` lets you draw on the rich JavaScript ecosystem while keeping your Flutter app fast and responsive.
