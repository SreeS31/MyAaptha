# Email invitation activation

People already added as **MyAaptha accounts** can activate the existing identity at
`/activate-invitation`, linked from web and native sign-in. They enter the email
saved on their invitation, request a six-digit code, and choose their own username
and password. No duplicate person is created. Tree links keep the same user ID.

The code expires after ten minutes, is single use, and is stored only as a salted
hash in the shared expiring state store. Resending invalidates the previous code.
Requests and attempts are limited by address and request IP. Public responses do
not disclose whether an email has an eligible invitation. Codes and credentials
must never be written to logs or the launch board.

## Sender setup (one time for the application owner)

Choose an outgoing mail provider. Store its SMTP configuration in the protected
server environment, not Git or chat:

| Environment key | Value |
| --- | --- |
| `MYAAPTHA_EMAIL_HOST` | Provider SMTP hostname |
| `MYAAPTHA_EMAIL_PORT` | `587` for required STARTTLS, or `465` for TLS |
| `MYAAPTHA_EMAIL_USERNAME` | Provider SMTP username |
| `MYAAPTHA_EMAIL_PASSWORD` | Provider SMTP credential or app password |
| `MYAAPTHA_EMAIL_FROM` | Authorized sender email address |

TLS certificate and hostname verification stay enabled. Ordinary mailbox passwords
should not be used where the provider requires an app password or SMTP credential.
The provider must authorize the sender. Restart the backend with the protected
environment after configuring it. `/api/auth/email-invitation/policy` reports
availability only; no secrets are returned. Confirm actual inbox delivery using
an invitation belonging to a consenting tester. Configuration alone does not
prove deliverability. No bulk invitation emails are sent automatically.

Alternatively, the existing notification webhook can be used when its channel is
`EMAIL`. It receives destination, title and body, and must deliver transactional
email. Its private endpoint/token are configured by the operator.

Record provider/setup status and a **secret reference only** on **Inputs needed →
Email invitation activation**. Do not enter actual credentials there.

## Boundaries

- Active accounts use normal sign-in/recovery; this flow never resets them.
- Managed children, memorial profiles, administrator accounts and guardian-managed
  identities cannot be claimed through this endpoint.
- Email verification does not mark the stored phone number as verified.
- If the deployment enforces mandatory phone verification, email-only activation
  remains disabled. Do not silently weaken that policy.
- People with no saved email need verified SMS or a separately designed identity
  claim process. Knowing a contact's name or phone number is not identity proof.
- Adding an email only to a private relationship override does not change an
  invitation's account email. Such entries need an explicit owner-reviewed
  invitation-email correction workflow; do not silently use another person's
  private notes as account credentials.
