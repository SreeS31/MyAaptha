# Verified registration, sign-in and recovery

`/verify-access` offers registration, passwordless member sign-in and password
recovery using SMS or email. The same APIs serve Flutter. Web sign-in uses the
existing HttpOnly cookie session; native sign-in uses secure token storage.

## Account rules

- Registration verifies one contact. Email registration does not require a phone.
- An existing ACCOUNT invitation is claimed in place, retaining the same ID and
  tree links. Use the contact actually saved on the invitation; private tree
  notes are not account credentials. Names and private records are preserved.
- Active accounts cannot be claimed through registration. Managed, memorial,
  guardian-owned and administrator identities cannot use public OTP sign-in or
  recovery. Administrator password/authenticator protections remain unchanged.
- Sign-in and recovery require a previously verified account contact. Existing
  members with unverified contacts first use password sign-in, then **Settings →
  Verify email / mobile**. This sends to their current account contact only.
- The email-verification migration trusts only existing `EMAIL_VERIFIED` claims;
  it does not mark every historical email or phone as verified.
- Changing a saved email/phone through profile editing or user administration clears that contact's
  verification flag and revokes existing sessions. Sign in with the current password before verifying the changed contact. In-flight requests must still have an active session before a new contact code can be issued. Verification does not prove ownership of another contact.
- Password reset revokes all existing refresh sessions (and therefore their
  associated access sessions). A changed password/contact invalidates old codes.

## Code protections

Each code is bound to a random challenge, one recipient, one purpose and the
account snapshot. Only the newest challenge for a recipient is valid. Codes are
single-use, checked with a constant-time digest comparison and never returned to
clients. Challenge payloads use the existing encrypted expiring state store.
SMS codes expire after **5 minutes**, matching the approved messages. Email codes
expire after **10 minutes**. Limits apply to requests, failed attempts and the
deployment's SMS daily budget (default 100). HTTP 200 provider errors and
redirects are not successful delivery.

## MSG91 Flow configuration

Use the Flow API, not SendOTP/VerifyOTP: MyAaptha generates and checks the code.
The fixed HTTPS endpoint is `https://control.msg91.com/api/v5/flow/`. Authentication
uses the private `authkey` header. Template IDs and variable names must match the
approved Flow messages. Provider acceptance is not proof of handset delivery.

| Setting | Meaning |
| --- | --- |
| `MYAAPTHA_VERIFIED_ACCESS_ENABLED` | Enable verified access after validation |
| `MSG91_AUTHKEY` | Private server-side Authkey; never Git/chat |
| `MSG91_SENDER_ID` | Approved sender, if required by the Flow |
| `MSG91_REGISTRATION_TEMPLATE_ID` | Registration Flow template |
| `MSG91_RESETPASSWORD_TEMPLATE_ID` | Password-reset Flow template |
| `MSG91_LOGIN_TEMPLATE_ID` | Login Flow template, or approved generic verification template |
| `MSG91_VERIFY_TEMPLATE_ID` | Existing-contact verification template |
| `MSG91_CODE_VARIABLE` | Common exact, case-sensitive OTP variable name |
| `MSG91_REGISTRATION_CODE_VARIABLE` | Optional per-purpose override |
| `MSG91_RESETPASSWORD_CODE_VARIABLE` | Optional per-purpose override |
| `MSG91_LOGIN_CODE_VARIABLE` | Optional per-purpose override |
| `MSG91_VERIFY_CODE_VARIABLE` | Optional per-purpose override |
| `MSG91_CONNECT_TIMEOUT` | Connect timeout in milliseconds; default 5000 |
| `MSG91_READ_TIMEOUT` | Read timeout in milliseconds; default 10000 |
| `MYAAPTHA_SMS_DAILY_LIMIT` | Global SMS send allowance per rolling state window |

An empty per-purpose variable falls back to the common variable. An absent
template disables SMS for that action; a registration message is not silently
reused for sign-in. Email remains separately available using the configured SMTP
sender. Existing email-invitation activation continues to work.

For the supplied registration/reset Flow templates, metadata was read through
MSG91's API to verify the exact variable `otp` and sender `PADSGM`. No Authkey is
included in this document. Login/contact-verification templates still need
approved wording and matching IDs before those SMS actions can be enabled.

When enabling verified access, legacy unverified `/api/users` registration is
blocked. Existing password sign-in remains available. Publish the compatible
native build together with the feature flag to avoid directing old registration
clients to an endpoint that no longer accepts unverified registrations.

References: [MSG91 Flow SMS](https://docs.msg91.com/sms/send-sms),
[template metadata](https://docs.msg91.com/en/sms/get-template-versions).
