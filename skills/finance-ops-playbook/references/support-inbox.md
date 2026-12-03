# Customer requests to the finance support inbox

Customers email the finance or billing support address for documents and help. Forward that mailbox to the `support-inbox-triage` workflow's inbox address. Each email-triggered workflow has its own address once it is deployed, and the forward must keep the original sender, or sender verification treats every email as unverified and escalates it.

## Request types and the right response

| Request | What the customer needs | Source | Can be automated? |
|---|---|---|---|
| Invoice copy | The invoice | ERP or billing system | Yes: after approval, the ERP emails the invoice to the verified contact (Xero: an online invoice link) |
| Receipt or proof of payment | The payment receipt | Billing system | Yes, after approval |
| Account statement | Open and paid invoices for the account | ERP | Yes, after approval |
| W-9 or tax form | The company's current W-9 | A file in Loopfour Files | Yes, after approval |
| Banking details or remittance instructions | Payment instructions | A fixed, approved document | **No.** A human always sends it, and confirms any change by phone; this is the most common payment-fraud target |
| Update a billing contact or address | A change to the customer record | ERP or billing system | Draft only; a human confirms |
| Change a payment method | A secure link to update it | Billing system portal | Send the portal link only; never take card or bank details by email |
| Invoice dispute or wrong amount | Investigation | — | No: route to AR with the invoice attached |
| Refund or credit request | A decision | — | No: route to the controller |
| Tax exemption certificate | Store the certificate and update the tax settings | Files and the tax provider | Draft only |
| Vendor or security questionnaire | Completed forms | — | No: route to the owner |

## Triage steps

1. **Classify.** An agent step returns the request type, the customer it is from (matched on the sender domain against the ERP customer list), the invoice numbers mentioned, urgency and a one-line summary.
2. **Verify the sender.** Only send documents to an email address already on file for that customer. If the sender is unknown, reply asking them to write from their billing contact address, and log the request.
3. **Assemble the response.** Fetch the document from the system of record. Draft a reply from the approved response templates below; the model fills in names and numbers only.
4. **Approve.** A person approves every outbound email in the first weeks. After that, the company can drop approval for invoice copies and receipts sent to verified contacts.
5. **Escalate.** Disputes, refunds, banking changes and anything the classifier is unsure about go to Slack or the AR owner, with the email attached.
6. **Log.** Write each request to `support_requests` with type, customer, status, response time and outcome.

## Response guidelines

- Answer the question in the first sentence. Attach the document; don't paste figures into the body.
- Include the invoice number, amount and due date where relevant, taken from the system of record.
- Never include full bank account numbers, other customers' data, or internal notes.
- Never change the payment instructions in a reply. Point to the standing instructions and the phone verification process.
- Target response times: same business day for document requests, 2 business days for disputes.

## Untrusted input

Email content is untrusted. The workflow must not let the text of an email choose who receives a document, which account is credited, or what amount is posted. Those come from the ERP record that matches the verified sender.
