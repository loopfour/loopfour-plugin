"""Render ERP variants of the QuickBooks templates by swapping the erp_* edge steps.

Run: python3 -I render.py <templates dir> <variants out dir>
"""
import copy
import json
import os
import sys

S = '{{steps.settings.result.%s}}'


def act(step, action, cfg, name=None):
    return {'id': step['id'], 'type': 'action', 'name': name or step['name'], 'action': action, 'config': cfg}


# Each adapter takes the QuickBooks step and returns a list of replacement steps, or None (unsupported).
XERO = {
    'erp_list_open_invoices': lambda st: [act(st, 'xero.listInvoices', {'statuses': ['AUTHORISED'], 'where': 'Type=="ACCREC"'})],
    'erp_list_customer_invoices': lambda st: [act(st, 'xero.listInvoices', {'contactIds': ['{{steps.route_request.result.customer_id}}'], 'where': 'Type=="ACCREC"'})],
    'erp_find_customer': lambda st: [act(st, 'xero.findContactByEmail', {'email': '{{input.inboundEmail.from}}'}, 'Find the sender among Xero contacts')],
    'erp_record_payment': lambda st: [act(st, 'xero.createPayment', {
        'invoiceId': '{{variables.item.invoice_id}}', 'accountId': S % 'deposit_account_id', 'amount': '{{variables.item.amount_paid}}',
        'date': '{{variables.item.received_at}}', 'reference': '{{variables.item.erp_ref}}'})],
    'erp_create_journal_entry': lambda st: [act(st, 'xero.createManualJournals', {
        'manualJournals': '{{steps.build_entry.result.xero_journal}}', 'idempotencyKey': '{{steps.build_entry.result.ref}}'})],
    'erp_profit_and_loss': lambda st: [act(st, 'xero.getProfitAndLoss', {'fromDate': '{{steps.period.result.start}}', 'toDate': '{{steps.period.result.end}}'})],
    'erp_profit_and_loss_prior': lambda st: [act(st, 'xero.getProfitAndLoss', {'fromDate': '{{steps.period.result.prior_start}}', 'toDate': '{{steps.period.result.prior_end}}'})],
    'erp_balance_sheet': lambda st: [act(st, 'xero.getBalanceSheet', {'date': '{{steps.period.result.end}}'})],
    'erp_cash_flow': lambda st: [],  # Xero has no cash flow report action: the pack ships without it.
    'erp_send_invoice': lambda st: [
        act(st, 'xero.getOnlineInvoice', {'invoiceId': '{{variables.item.id}}'}, 'Get the online invoice link from Xero'),
        {'id': 'email_invoice_link', 'type': 'email', 'name': 'Email the invoice link to the verified contact',
         'config': {'action': 'send', 'to': '{{input.inboundEmail.from}}', 'subject': 'Invoice {{variables.item.number}}',
                    'body': {'text': 'Hello,\n\nHere is invoice {{variables.item.number}}: {{steps.erp_send_invoice.OnlineInvoices.0.OnlineInvoiceUrl}}\n\nAccounts Receivable'}}}],
    'erp_list_gl_transactions': None,  # No palette action lists Xero account transactions.
}
XERO_SETTINGS = {'erp': 'xero', 'drop': ['erp_company_id'],
                 'notes': {'deposit_account_id': '<XERO_BANK_ACCOUNT_ID (AccountID GUID)>',
                           'deferred_revenue_account_id': '<XERO_DEFERRED_REVENUE_ACCOUNT_CODE>'}}

ERPS = {'xero': (XERO, XERO_SETTINGS)}


def render(wf, adapters, settings_change):
    wf = copy.deepcopy(wf)
    out, removed = [], set()
    for st in wf['steps']:
        if st['id'].startswith('erp_'):
            fn = adapters.get(st['id'], 'missing')
            if fn == 'missing':
                raise SystemExit('no adapter for ' + st['id'])
            if fn is None:
                return None
            new = fn(st)
            if not new:
                removed.add(st['id'])
            out.extend(new)
        else:
            out.append(st)
    wf['steps'] = out
    added = {s['id'] for s in out}
    for st in out:
        c = st['config']
        if st['id'] == 'settings':
            c['input']['erp'] = settings_change['erp']
            for k in settings_change['drop']:
                c['input'].pop(k, None)
            for k, v in settings_change['notes'].items():
                if k in c['input']:
                    c['input'][k] = v
        if st['type'] == 'loop' and 'erp_send_invoice' in c['steps'] and 'email_invoice_link' in added:
            c['steps'] = ['erp_send_invoice', 'email_invoice_link']
        if st['type'] == 'code':
            for k, v in list(c['input'].items()):
                if isinstance(v, str) and any(('{{steps.%s}}' % r) == v for r in removed):
                    c['input'][k] = None
    for stg in wf['settings']['stages']:
        stg['blockIds'] = [b for b in stg['blockIds'] if b not in removed]
    wf['settings']['stages'] = [s for s in wf['settings']['stages'] if s['blockIds']]
    wf['name'] += ' (%s)' % settings_change['erp'].capitalize()
    return wf


if __name__ == '__main__':
    src, dst = sys.argv[1:3]
    for erp, (adapters, sc) in ERPS.items():
        os.makedirs(os.path.join(dst, erp), exist_ok=True)
        for f in sorted(os.listdir(src)):
            if not f.endswith('.json'):
                continue
            wf = json.load(open(os.path.join(src, f)))
            if not any(s['id'].startswith('erp_') for s in wf['steps']):
                continue
            v = render(wf, adapters, sc)
            if v is None:
                print('skip', erp, f, '(an ERP operation has no %s action)' % erp)
                continue
            json.dump(v, open(os.path.join(dst, erp, f), 'w'), indent=2)
            print('wrote', erp, f)
