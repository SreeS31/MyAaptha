import 'package:flutter/material.dart';
import '../data/auth_api.dart';

class EmailInvitationScreen extends StatefulWidget {
  const EmailInvitationScreen({super.key, required this.api});
  final AuthApi api;
  @override
  State<EmailInvitationScreen> createState() => _EmailInvitationState();
}

class _EmailInvitationState extends State<EmailInvitationScreen> {
  final form = GlobalKey<FormState>();
  final email = TextEditingController(),
      code = TextEditingController(),
      username = TextEditingController(),
      password = TextEditingController();
  bool busy = false, sent = false, done = false;
  bool? configured;
  String message = '';
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final value = await widget.api.emailInvitationConfigured();
      if (mounted) {
        setState(() {
          configured = value;
          message = value
              ? ''
              : 'Email activation is awaiting email service setup. Your tree entry is safe.';
        });
      }
    } catch (_) {
      if (mounted) {
        setState(
            () => message = 'Could not check email activation. Please retry.');
      }
    }
  }

  @override
  void dispose() {
    for (final controller in [email, code, username, password]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    setState(() => busy = true);
    try {
      if (sent) {
        await widget.api.claimEmailInvitation(
            email.text, code.text, username.text, password.text);
        if (!mounted) return;
        setState(() {
          done = true;
          password.clear();
          code.clear();
          message =
              'Your account is ready. Sign in with your email or username and your chosen password.';
        });
      } else {
        await widget.api.startEmailInvitation(email.text);
        if (!mounted) return;
        setState(() {
          sent = true;
          message =
              'If this email has an eligible invitation, a code has been sent. Check your inbox and spam folder.';
        });
      }
    } catch (error) {
      if (mounted) setState(() => message = error.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Activate invitation')),
      body: Center(
          child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: ListView(padding: const EdgeInsets.all(20), children: [
                const Text(
                    'Use the email saved when you were added to MyAaptha. Your existing tree entry will be kept.'),
                const SizedBox(height: 16),
                if (!done)
                  Form(
                      key: form,
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            TextFormField(
                                controller: email,
                                enabled: !busy && !sent,
                                keyboardType: TextInputType.emailAddress,
                                autofillHints: const [AutofillHints.email],
                                maxLength: 254,
                                decoration: const InputDecoration(
                                    labelText: 'Email address'),
                                validator: (v) => v == null ||
                                        !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
                                            .hasMatch(v.trim())
                                    ? 'Enter your email address'
                                    : null),
                            if (sent) ...[
                              TextFormField(
                                  controller: code,
                                  enabled: !busy,
                                  keyboardType: TextInputType.number,
                                  autofillHints: const [
                                    AutofillHints.oneTimeCode
                                  ],
                                  maxLength: 6,
                                  decoration: const InputDecoration(
                                      labelText: 'Email code'),
                                  validator: (v) => v == null ||
                                          !RegExp(r'^\d{6}$').hasMatch(v.trim())
                                      ? 'Enter the six-digit code'
                                      : null),
                              TextFormField(
                                  controller: username,
                                  enabled: !busy,
                                  autofillHints: const [AutofillHints.username],
                                  maxLength: 40,
                                  decoration: const InputDecoration(
                                      labelText: 'Choose a username',
                                      helperText:
                                          '3–40 letters, numbers or underscores'),
                                  validator: (v) => v == null ||
                                          !RegExp(r'^[A-Za-z0-9_]{3,40}$')
                                              .hasMatch(v.trim())
                                      ? 'Choose a valid username'
                                      : null),
                              TextFormField(
                                  controller: password,
                                  enabled: !busy,
                                  obscureText: true,
                                  autofillHints: const [
                                    AutofillHints.newPassword
                                  ],
                                  maxLength: 128,
                                  decoration: const InputDecoration(
                                      labelText: 'Choose a password'),
                                  validator: (v) => v == null ||
                                          v.length < 8 ||
                                          !RegExp('[A-Za-z]').hasMatch(v) ||
                                          !RegExp('[0-9]').hasMatch(v)
                                      ? 'Use at least 8 characters with letters and numbers'
                                      : null),
                              TextButton(
                                  onPressed: busy
                                      ? null
                                      : () => setState(() {
                                            sent = false;
                                            code.clear();
                                            password.clear();
                                          }),
                                  child: const Text(
                                      'Change email or request a new code')),
                            ],
                            FilledButton(
                                onPressed:
                                    busy || configured != true ? null : submit,
                                child: Text(busy
                                    ? 'Please wait…'
                                    : sent
                                        ? 'Activate account'
                                        : 'Send email code')),
                          ])),
                const SizedBox(height: 12),
                Semantics(liveRegion: true, child: Text(message)),
                if (configured != true)
                  TextButton(
                      onPressed: load,
                      child: const Text('Check availability again')),
                if (done)
                  FilledButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Return to sign in')),
              ]))));
}
