import 'package:flutter/material.dart';

void main() {
  if (Uri.base.queryParameters.containsKey('semantics')) {
    WidgetsFlutterBinding.ensureInitialized().ensureSemantics();
  }
  runApp(const MaterialApp(title: 'AREA', home: Login()));
}

class Login extends StatefulWidget {
  const Login({super.key});

  @override
  State<Login> createState() => _LoginState();
}

class _LoginState extends State<Login> {
  final email = TextEditingController();
  String user = '';

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('AREA')),
        body: user.isNotEmpty
            ? Text('Signed in as $user')
            : Column(children: [
                TextField(
                    controller: email,
                    decoration: const InputDecoration(labelText: 'Email')),
                const TextField(
                    obscureText: true,
                    decoration: InputDecoration(labelText: 'Password')),
                FilledButton(
                    onPressed: () => setState(() => user = email.text),
                    child: const Text('Sign in')),
              ]),
      );
}
