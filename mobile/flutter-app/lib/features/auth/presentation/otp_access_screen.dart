import 'package:flutter/material.dart';
import '../../../core/models/mother_tongues.dart';
import '../data/auth_api.dart';
import '../models/auth_models.dart';

class OtpAccessScreen extends StatefulWidget {
  const OtpAccessScreen(
      {super.key,
      required this.api,
      this.own = false,
      this.initialPurpose = 'LOGIN'});
  final AuthApi api;
  final bool own;
  final String initialPurpose;
  @override
  State<OtpAccessScreen> createState() => _OtpAccessState();
}

class _OtpAccessState extends State<OtpAccessScreen> {
  String? motherTongue;
  final form = GlobalKey<FormState>();
  final destination = TextEditingController(),
      code = TextEditingController(),
      username = TextEditingController(),
      password = TextEditingController(),
      name = TextEditingController();
  late String purpose;
  String channel = 'EMAIL', challenge = '', message = '', setupTicket = '';
  bool busy = false, done = false;
  Map<String, dynamic>? policy;
  @override
  void initState() {
    super.initState();
    purpose = widget.own ? 'VERIFY' : widget.initialPurpose;
    load();
  }

  Future<void> load() async {
    try {
      final value = await widget.api.otpPolicy();
      if (mounted) {
        setState(() {
          policy = value;
          if (value['email'] != true && value['sms'] == true) {
            channel = 'SMS';
          }
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() =>
            message = 'Could not load verification options. Please retry.');
      }
    }
  }

  void reset() {
    challenge = '';
    setupTicket = '';
    code.clear();
    password.clear();
    done = false;
    message = '';
  }

  bool get available {
    if (policy == null || policy!['enabled'] != true) {
      return false;
    }
    if (channel == 'EMAIL') {
      return policy!['email'] == true;
    }
    return policy!['sms'] == true &&
        (policy!['smsPurposes'] as List? ?? []).contains(purpose);
  }

  @override
  void dispose() {
    for (final c in [destination, code, username, password, name]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> submit() async {
    if (!form.currentState!.validate()) {
      return;
    }
    setState(() => busy = true);
    try {
      if (challenge.isEmpty) {
        final value =
            await widget.api.startOtp(channel, purpose, destination.text);
        if (!mounted) {
          return;
        }
        setState(() {
          challenge = value;
          message =
              'If this contact is eligible, a code has been sent. Use the latest code within ${channel == 'SMS' ? 5 : 10} minutes.';
        });
      } else if(purpose=='REGISTER'&&setupTicket.isEmpty){
        final route=await widget.api.resolveRegistration(challenge,code.text);
        if(!mounted)return;
        setState(() {code.clear();if(route['action']=='SIGN_IN'){done=true;message='Welcome back. Your account is ready. Return to sign in, or choose Forgot password.';}else{setupTicket=route['setupTicket'] as String;message=route['savedConnection']==true?'Your contact was saved in a relationship. You have not joined yet. Choose your own login.':'Contact verified. Choose your login.';}});
      } else {
        if(purpose=='REGISTER'){
          await widget.api.completeRegistration(setupTicket,username.text,password.text,name.text,motherTongue:motherTongue);
          if(!mounted)return;
          setState(() {done=true;password.clear();message='Account ready. Your relationship links are preserved. Return to sign in.';});return;
        }
        final AuthTokenBundle? session = await widget.api.finishOtp(purpose, {
          'challengeId': challenge,
          'code': code.text,
          if (purpose == 'REGISTER') 'username': username.text,
          if (purpose == 'REGISTER') 'name': name.text,
          if (purpose == 'REGISTER' && setupTicket.isNotEmpty || purpose == 'RECOVER')
            'password': password.text
        });
        if (!mounted) {
          return;
        }
        password.clear();
        code.clear();
        if (session != null) {
          Navigator.pop(context, session);
        } else {
          setState(() {
            done = true;
            message = purpose == 'VERIFY'
                ? 'Contact verified. You can use it for sign-in and recovery.'
                : purpose == 'REGISTER'
                    ? 'Account ready. Your invitation node is preserved. Return to sign in.'
                    : 'Password updated. Return to sign in.';
          });
        }
      }
    } catch (error) {
      if (mounted) {
        setState(() => message = error.toString());
      }
    } finally {
      if (mounted) {
        setState(() => busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(
          title: Text(widget.own ? 'Verify contact' : 'SMS / email access')),
      body: Center(
          child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 540),
              child: ListView(padding: const EdgeInsets.all(20), children: [
                if (!widget.own)
                  DropdownButtonFormField<String>(
                      isExpanded: true,
                      initialValue: purpose,
                      decoration: const InputDecoration(labelText: 'Action'),
                      items: const [
                        DropdownMenuItem(
                            value: 'LOGIN', child: Text('Sign in')),
                        DropdownMenuItem(
                            value: 'REGISTER',
                            child: Text('Get started',
                                overflow: TextOverflow.ellipsis)),
                        DropdownMenuItem(
                            value: 'RECOVER', child: Text('Forgot password'))
                      ],
                      onChanged: busy || challenge.isNotEmpty
                          ? null
                          : (value) => setState(() {
                                purpose = value!;
                                reset();
                              })),
                const SizedBox(height: 16),
                if (!done)
                  Form(
                      key: form,
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            DropdownButtonFormField<String>(
                                isExpanded: true,
                                initialValue: channel,
                                key: ValueKey(channel),
                                decoration: const InputDecoration(
                                    labelText: 'Send code by'),
                                items: const [
                                  DropdownMenuItem(
                                      value: 'EMAIL', child: Text('Email')),
                                  DropdownMenuItem(
                                      value: 'SMS', child: Text('SMS'))
                                ],
                                onChanged: busy || challenge.isNotEmpty
                                    ? null
                                    : (value) => setState(() {
                                          channel = value!;
                                          destination.clear();
                                          reset();
                                        })),
                            if (!widget.own)
                              TextFormField(
                                  controller: destination,
                                  enabled: !busy && challenge.isEmpty,
                                  keyboardType: channel == 'EMAIL'
                                      ? TextInputType.emailAddress
                                      : TextInputType.phone,
                                  decoration: InputDecoration(
                                      labelText: channel == 'EMAIL'
                                          ? 'Email address'
                                          : 'Mobile number with country code'),
                                  validator: (v) =>
                                      v == null || v.trim().isEmpty
                                          ? 'Enter your contact'
                                          : null),
                            if (widget.own)
                              const Text(
                                  'The code goes to the contact already saved on your account.'),
                            if (challenge.isNotEmpty) ...[
                              if(setupTicket.isEmpty)TextFormField(
                                  controller: code,
                                  enabled: !busy,
                                  keyboardType: TextInputType.number,
                                  autofillHints: const [
                                    AutofillHints.oneTimeCode
                                  ],
                                  maxLength: 6,
                                  decoration: const InputDecoration(
                                      labelText: 'Verification code'),
                                  validator: (v) => v == null ||
                                          !RegExp(r'^\d{6}$').hasMatch(v)
                                      ? 'Enter the six-digit code'
                                      : null),
                              if (purpose == 'REGISTER' && setupTicket.isNotEmpty) ...[
                                TextFormField(
                                    controller: username,
                                    enabled: !busy,
                                    maxLength: 64,
                                    autofillHints: const [
                                      AutofillHints.username
                                    ],
                                    decoration: const InputDecoration(
                                        labelText: 'Username'),
                                    validator: (v) => v == null ||
                                            !RegExp(r'^[A-Za-z0-9._-]{3,64}$')
                                                .hasMatch(v)
                                        ? 'Use 3–64 letters, numbers, dots, underscores or hyphens'
                                        : null),
                                TextFormField(
                                    controller: name,
                                    enabled: !busy,
                                    maxLength: 100,
                                    decoration: const InputDecoration(
                                        labelText: 'Name (optional)')),
                                DropdownButtonFormField<String>(
                  initialValue: motherTongue,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Mother tongue (optional)'),
                  items: motherTongues.entries.map((language) => DropdownMenuItem(
                    value: language.key, child: Text(language.value),
                  )).toList(),
                  onChanged: (value) => setState(() => motherTongue = value),
                ),
                              ],
                              if (purpose == 'REGISTER' && setupTicket.isNotEmpty || purpose == 'RECOVER')
                                TextFormField(
                                    controller: password,
                                    enabled: !busy,
                                    obscureText: true,
                                    maxLength: 128,
                                    autofillHints: const [
                                      AutofillHints.newPassword
                                    ],
                                    decoration: const InputDecoration(
                                        labelText: 'New password'),
                                    validator: (v) => v == null ||
                                            v.length < 8 ||
                                            !RegExp('[A-Za-z]').hasMatch(v) ||
                                            !RegExp('[0-9]').hasMatch(v)
                                        ? 'Use at least 8 characters with letters and numbers'
                                        : null),
                              TextButton(
                                  onPressed:
                                      busy ? null : () => setState(reset),
                                  child: const Text(
                                      'Change details or request a fresh code')),
                            ],
                            const SizedBox(height: 16),
                            FilledButton(
                                onPressed: busy || !available ? null : submit,
                                child: Text(busy
                                    ? 'Please wait…'
                                    : challenge.isEmpty
                                        ? 'Send verification code'
                                        : 'Verify and continue')),
                          ])),
                const SizedBox(height: 12),
                Semantics(liveRegion: true, child: Text(message)),
                if (policy != null && !available)
                  const Text(
                      'This verification channel is not configured for this action. Try another channel.'),
                if (policy == null)
                  TextButton(
                      onPressed: load,
                      child: const Text('Retry verification options')),
                if (!widget.own)
                  const Text(
                      'Sign-in and recovery require a previously verified contact. Existing members can sign in with their password and verify contacts in Settings. Administrators use password and authenticator sign-in.'),
                if (done)
                  FilledButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Return')),
              ]))));
}
