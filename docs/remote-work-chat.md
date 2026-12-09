# Owner Work chat

The owner can submit text requests at `/work-chat` from another device. The page saves requests in PostgreSQL and a paired connector on the development computer queues them in one existing Codex session. The application server never runs submitted commands. Requests wait when the computer is offline. Keep the computer awake, connected, and signed in to Codex; do not disable its sandbox or approval settings.

## Connect this Windows development computer

1. Sign in to MyAaptha as the enrolled owner using the existing administrator/MFA login. Open **Owner / Super Admin > Work chat > Connect computer**.
2. Generate a one-time pairing code. In this project's local terminal run `python infrastructure/remote_work_connector.py pair`. Paste the code into the hidden prompt. Do not put passwords, codes, tokens or signing keys into task messages.
3. Run `powershell -File infrastructure/start-work-connector.ps1`. It starts the connector in a hidden window and uses the existing local Codex daemon. The website shows its heartbeat. This process must be restarted after a computer reboot; it does not install a startup service.

This computer uses the official packaged Codex CLI pinned to the VS Code version, `0.169.0-alpha.11.1`, under ignored `.tools/codex-work-cli`. The extension-only executable cannot manage a standalone daemon. The packaged daemon, existing sign-in and exact stored thread were checked without starting an agent turn. The global PATH and VS Code installation were not upgraded.

The local ignored `.tools/private/work-chat-context.json` selects the workspace, installed Codex executable and exact thread UUID. This installation's context can be prepared from the current development session. For another installation, pass `--thread <UUID> --codex <absolute-path-to-codex>` to `pair`. The website cannot select arbitrary local paths, commands or threads. Pairing a new connector revokes the previous active connector. Codes expire after ten minutes; connector credentials expire after 90 days and can be revoked from the page at any time.

## Delivery and replies

The connector uses the documented `codex queue --thread ... --message ... --resume` command. It preserves that thread's model and permissions. This queues a follow-up; it does not interrupt an active task. `--resume` requires a working local daemon and may warn even if queueing succeeded. Such warnings are shown as **Check connection**, never as task success. Verify the local Codex sign-in and thread before submitting again. Native OpenAI Remote is another option for working across signed-in devices: [Remote connections](https://learn.chatgpt.com/docs/remote-connections), [Codex queue documentation](https://learn.chatgpt.com/docs/developer-commands).

Statuses distinguish **Waiting for computer**, **Sending to Codex**, **Queued in Codex**, **Check connection**, **Reply received** and **Cancelled**. A receipt is not task completion or a deployment certificate. The connector includes instructions for the agent to write its result to a UTF-8 file under this checkout and post it with:

```
python infrastructure/remote_work_connector.py reply --id <request-UUID> --file .tools/work-reply.txt
```

The reply command only writes an atomic local outbox file; it needs no access to the connector credential or Windows encryption profile. The already-paired background connector uploads it on its next loop and retains it for retry if the network is unavailable. A local queue notice is not yet a server receipt.

Replies should describe changes, verification and blockers accurately. They do not silently mark launch-board tasks Done. Existing private conversation history is not exported to the website. Only new requests and explicitly posted replies appear there. Cancel applies only to unclaimed requests; use Codex to stop already delivered work or respond to approval prompts. The first delivery into the actual IDE thread still requires owner pairing and a live connectivity check; mocked transport tests cannot establish it.

## Security and recovery

Only the operator-authorized, active owner account with administrator MFA enrollment can read or submit work. Ordinary administrators cannot use this page's APIs. Existing administrator sign-in/MFA policies remain in force. A narrow `X-Work-Connector` credential authenticates only pairing/poll/receipt/reply operations; it grants no application administrator role or access to arbitrary APIs. High-entropy pairing codes and credentials are hashed in the database. The local credential is Windows user-bound DPAPI ciphertext in ignored `.tools/private/work-connector.dpapi`. Requests and replies use the production field-encryption service. Sensitive responses have `Cache-Control: no-store`.

The connector opens no inbound port, uses validated HTTPS without redirects, passes task text as a subprocess argument with `shell=False`, and fixes the checkout/thread locally. A durable local journal records attempted delivery before invoking Codex. Interrupted claims move to **Check connection** after five minutes instead of automatically executing again. Network receipt retries do not repeat the Codex command. An uncertain Codex delivery pauses the connector for review. The composer stays disabled until the owner connection finishes loading, so early mobile typing cannot be lost during hydration. Submission IDs reject different text under the same ID and deduplicate a retry. The page keeps its draft after a failed save. Revoking ownership or the connector invalidates future polls and replies. Logs omit credentials, request contents, raw subprocess output and response bodies.

Schema 92 adds `work_connectors` and `work_chat_messages`. Existing family, finance, account and launch-board records are not rewritten. API paths are `/api/admin/work-chat` and its message/connector operations, plus narrowly scoped POST endpoints under `/api/work-connector`. Production-profile smoke checks deny members and unpaired clients. Local tests exercise owner-only access, encryption, pairing expiry, revocation, isolated claims/replies, UTC heartbeat timestamps, duplicate submission, interrupted delivery, safe subprocess invocation and Windows credential protection.
