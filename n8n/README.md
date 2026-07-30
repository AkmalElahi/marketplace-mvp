# n8n — "new project submitted" webhook

```
Webhook (POST, Header Auth)
      │
      ▼
Code: Validate Payload
      │
      ▼
If: Is Valid? ──false──────────────▶ Respond 400  { error, errors[] }
      │true
      ▼
Supabase: Insert Project ──error──┐
      │success                    │
      ▼                           │
If: Insert Succeeded? ──false─────┤
      │true                       ▼
      │              Code: Log Insert Failure ──▶ Respond 502
      ▼
Code: Send Notification
      │
      ▼
Respond 201 { id, status }
```

The Supabase node uses the secret key, which bypasses row-level security, so the
validation step is the only authorization boundary on this path — hence it runs before
the insert, and the webhook itself sits behind a Header Auth credential.

## Setup

Needs Node 22. Run `npx n8n`, then open http://localhost:5678.

**1. Import.** *Workflows → ⋯ → Import from File* → `new-project-submitted.json`.

**2. Create the two credentials** (n8n never includes them in an export):

| credential | type | fields |
|---|---|---|
| `Marketplace Webhook Secret` | Header Auth | Name: `x-webhook-secret` · Value: a secret you choose |
| `Marketplace Supabase` | Supabase API | Host: `https://<ref>.supabase.co` · Service Role Secret: your `sb_secret_…` key |

Select the Header Auth credential on the **Webhook** node and the Supabase credential
on **Insert Project**.

**3. Activate** the workflow.

## Try it

Replace `SECRET` with your header value. Use the `webhook-test/` prefix from the editor,
`webhook/` once activated.

```bash
U=http://localhost:5678/webhook/new-project-submitted

# 201 + a new row
curl -i -X POST $U -H 'Content-Type: application/json' -H 'x-webhook-secret: SECRET' \
  -d '{"company_id":"<a company user uuid>","title":"Delta — logistics pilot"}'

# 400, no row written
curl -i -X POST $U -H 'Content-Type: application/json' -H 'x-webhook-secret: SECRET' \
  -d '{"company_id":"<uuid>"}'

# 403 from n8n, before any node runs
curl -i -X POST $U -H 'Content-Type: application/json' -d '{}'
```

To see the failure branch, point Insert Project at a table that does not exist and send
a valid payload: expect **502** `{"error":"insert_failed"}` rather than a hang. The node
uses `onError: continueErrorOutput` so a failed insert routes to a second output instead
of aborting the run, which is what lets the webhook still answer.

## Notes

- Validation checks `company_id` is a UUID, `title` is non-empty and at most 200 chars
  (matching the `CHECK` constraint in `db/001_schema.sql`), and `status`, if present, is
  one of the enum values. `status` defaults to `submitted`.
- The notification is a `console.log` in a Code node. Code nodes run in n8n's JS Task
  Runner, so that output appears on the node's output panel in the editor rather than in
  the terminal — the node also returns the message on the item so it shows in the
  execution data.
