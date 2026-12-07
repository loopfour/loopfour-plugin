# Transaction reconciliation

How to reconcile bank accounts, credit cards, statements and payment processor payouts against the ERP general ledger, and how the Loopfour templates implement it.

## Sources and what they reconcile to

| Source | Loopfour source | Reconciles to |
|---|---|---|
| Bank account transactions | Plaid (`plaid`), Airwallex (`airwallex`), or a statement file | The ERP bank account register |
| Corporate credit card transactions | Plaid (card accounts), or a statement file forwarded to the inbox | The ERP card liability account |
| Bank or card statement (PDF, CSV) | Email forwarded to the Loopfour inbox, or uploaded to Files | The ending balance and transactions of the ERP account |
| Payment processor payouts | Stripe payouts and balance transactions | Bank deposits, and the processor clearing account in the ERP |
| Billing invoices | Stripe, Zuora or the ERP | ERP accounts receivable |

## Matching rules, in order

Run each rule only on items the earlier rules left unmatched.

1. **Exact reference.** The same external id on both sides, such as a check number, a processor payout id or a bank reference.
2. **Exact amount and date.** Same amount (in cents) and same posting date.
3. **Amount within a date window.** Same amount, dates within N days (default 3; 5 for card transactions, which post late).
4. **Many-to-one.** Several ERP entries sum exactly to one bank line, such as a payout that settles many charges, or one deposit that covers several invoices. Limit the search (for example to 10 candidates within the date window) so it stays fast.
5. **Suggested match.** A fuzzy description match plus an amount within a tolerance. Never auto-accept: send it to review.

Compare amounts in integer cents, never as floating-point numbers. Normalize signs before comparing: banks show money out as negative, while some ERPs store it as a positive credit.

## Exceptions

Every item left unmatched goes to the `recon_exceptions` data table with source, account, date, amount, description, the reason it didn't match, and a suggested action:

- **In the bank, not the ERP:** bank fees, interest and unrecorded payments. The suggested action is a journal entry or a bill.
- **In the ERP, not the bank:** outstanding checks and deposits in transit. This is normal at period end; it should clear next month.
- **Amount differs:** FX, partial payments or processor fees netted out.
- **Duplicate:** the same transaction recorded twice in the ERP.

People resolve exceptions in the table. The workflow never posts a correcting entry without an approval step.

## Payout reconciliation (Stripe and similar)

1. List the payouts for the period and the balance transactions in each payout.
2. Check that each payout's gross charges − refunds − disputes − fees = the net payout amount.
3. Match each net payout to its bank deposit (rule 1 on the payout id, or rule 3).
4. Post or check the ERP entries: gross revenue or AR to the clearing account, fees to the fees expense account, and the net amount to the bank account.
5. The clearing account balance should equal payouts in transit only.

## Statement reconciliation from the inbox

1. Forward the statement email to the statement workflow's own inbox address. The template filters on an allow-list of senders and requires a PDF attachment; Loopfour keeps only PDF attachments.
2. An agent step extracts the period, opening balance, closing balance and transaction lines into a structured shape.
3. A code step checks that opening balance + transactions = closing balance. If not, the extraction is wrong: stop and flag it for review.
4. Compare to the ERP account for the same period, using the matching rules above.

## Credit cards

- Match on amount and merchant within a 5-day window. Card transactions often post one to three days after the purchase.
- Flag charges with no receipt or no expense category, and route them to the cardholder.
- Treat the card statement balance as the liability balance at the statement date, not at month-end; reconcile the timing difference.

## Sign-off

A reconciliation is complete when the difference is zero or fully explained, the exception table has an owner for every open item, and a reviewer other than the preparer has signed it in `close_checklist`.
