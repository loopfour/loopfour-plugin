# Invoice collections and cash application

## Remittance inbox (cash application)

### How the Loopfour inbox works

- Each email-triggered workflow gets its **own** address (`wf_…@inbound.loopfour.ai`) when it is deployed; a draft has none. Create and activate the workflow, then copy its address and set up forwarding.
- Only PDF attachments are kept (up to 25 MB each). Ask for CSV or Excel remittances to be sent as PDF, or upload them to Files.
- With a sender allow-list set, emails that fail SPF or DKIM checks are also dropped.
- The workflow sees the `From` address of the message it receives. Use a forwarding method that keeps the original sender (a server-side redirect or an auto-forward rule, not a manual "Forward"). Otherwise every email appears to come from your own mailbox and sender checks fail safe: nothing is posted or sent automatically. Send a test email after setting it up and check the sender in the run.


Customers and banks send remittance advice: emails, PDF or CSV attachments listing the invoices a payment covers. Route them all to one place.

1. **Set up forwarding.** Forward the AR mailbox (or a rule that matches remittance emails) to the remittance workflow's inbox address. Use the template's sender allow-list for known banks and customer domains, and require an attachment where the customers always send one.
2. **Extract.** An agent step reads the email body and attachment and returns a structured remittance: payer name, payer email domain, payment date, payment method, total amount, and lines of {invoice number, amount paid}. The model is told to copy values exactly and to return `null` for anything it cannot read, never to guess.
3. **Validate.** A code step checks that the lines sum to the total, in cents. Duplicate invoice numbers, nonpositive amounts and unknown or mismatched currencies stop the run for review; missing customer evidence leaves a line unapplied. If the totals do not agree, nothing is posted.
4. **Match to open invoices.** Look up each invoice number in the ERP or billing system:
   - **Exact:** the invoice exists, is open, belongs to the payer's customer, and the amount paid equals the balance due. Ready to post.
   - **Partial:** the amount paid is less than the balance. Post it as a partial payment, and the invoice stays open.
   - **Overpayment or unknown invoice:** don't post. Send it to review as unapplied cash.
   - **Customer mismatch:** the invoice belongs to a different customer than the payer. Don't post; send it to review. This is a common fraud and error pattern.
5. **Confirm the cash arrived.** Before marking anything paid, the approver checks that the remittance total reached the bank (the bank reconciliation in `reconciliation.md` shows deposits). Remittance advice alone is a promise, not cash.
6. **Approve and post.** An approval step shows the reviewer every proposed application. On approval, the workflow records the payment in the ERP against each invoice, then marks the line posted in a separate log step, keyed by remittance id and invoice number. Later matching skips logged postings. If the ERP call or log step fails, check the ERP before retrying or entering the payment manually; posting and logging are not atomic. Avoid concurrent runs for the same remittance.
7. **Log.** Write every remittance and its outcome (posted, partial, unapplied, rejected) to the `cash_applications` table.

## Collections (dunning)

A default cadence by days past due (DPD). Adjust it to the company's terms and customer segments.

| Stage | When | Action | Tone |
|---|---|---|---|
| Pre-due | 3 days before due | Friendly reminder with the invoice PDF and payment link | Helpful |
| 1 | 1 DPD | Reminder with the payment link | Polite |
| 2 | 7 DPD | Second reminder; copy the account owner | Firm |
| 3 | 15 DPD | Escalate to the customer's finance contact; internal Slack alert | Firm |
| 4 | 30 DPD | Final notice that service terms may apply; **requires approval** | Formal |
| 5 | 45+ DPD | Hand off to the account owner or controller; no automated emails | — |

Rules:

- Never email a customer who has an open dispute, a payment plan, or a payment in transit (a remittance logged but not yet applied).
- Send each stage once per invoice: log the stage sent in `collections_log` and check it before sending.
- Put the invoice number, amount, due date and payment link in every email. Take them from the ERP or billing record, never from free text.
- Pause automation for strategic accounts on a do-not-dun list.
- Report weekly: DSO, the percentage of AR past due, and collections by stage.

## Marking invoices paid

- Mark an invoice paid only after the cash is confirmed in the bank.
- Prefer recording a payment against the invoice over changing its status directly, so the ERP keeps the audit trail and the bank deposit links to it.
- Where the billing system and the ERP are both used, mark it in the system of record first, then sync the other. Don't update both independently.
