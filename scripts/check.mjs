// Static and behavioural checks for the generated templates. Usage: node check.mjs <templates dir> <repo root>
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const [dir, repo] = process.argv.slice(2);
const tables = JSON.parse(fs.readFileSync(new URL('./tables.json', import.meta.url)));
const refDir = path.join(repo, 'scripts/workflow-json/reference');
let failures = 0;
const fail = (msg) => { failures++; console.log('  ✗ ' + msg); };

// Reference fields for an action: the field table under its ### heading.
const refFields = (action) => {
  const [mod] = action.split('.');
  const md = fs.readFileSync(path.join(refDir, mod + '.md'), 'utf8');
  const i = md.indexOf('### `' + action + '`');
  if (i < 0) return null;
  const sec = md.slice(i, md.indexOf('\n---', i));
  return new Set([...sec.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]));
};
// Fields the executor reads that the palette table leaves out (from the ERP matrix research).
// Xero: read by packages/modules/src/integrations/xero/actions/index.ts (listInvoices, createPayment).
const EXTRA = { 'plaid.listTransactions': ['connection', 'operation'],
  'xero.listInvoices': ['statuses', 'where', 'contactIds', 'page', 'order'],
  'xero.createPayment': ['invoiceId', 'accountId', 'date', 'reference'] };

// At run time a whole-value reference to a number or boolean arrives as a string; simulate that for every top-level input.
const asRuntime = (input) => Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'number' || typeof v === 'boolean' ? String(v) : v]));
const runCode = (src, input) => new Function('input', '"use strict";\n' + src)(asRuntime(structuredClone(input)));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const wf = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  console.log('== ' + file);
  const ids = new Set(wf.steps.map((s) => s.id));
  const settings = wf.steps.find((s) => s.id === 'settings');
  const settingKeys = new Set(Object.keys(settings ? settings.config.input : {}));
  const text = JSON.stringify(wf.steps);
  for (const m of text.matchAll(/\{\{steps\.(\w+)(?:\.([\w.]+))?/g)) {
    if (!ids.has(m[1])) fail('reference to unknown step ' + m[1]);
    if (m[1] === 'settings' && m[2] && !settingKeys.has(m[2].replace(/^result\./, '').split('.')[0])) fail('unknown setting ' + m[2]);
    if (m[2] && /^output\./.test(m[2])) fail('legacy .output. reference ' + m[0]);
  }
  for (const s of wf.steps) {
    if (s.type === 'code') {
      try { new Function('input', s.config.code); } catch (e) { fail(s.id + ': code does not compile: ' + e.message); }
    }
    if (s.type === 'action') {
      const fields = refFields(s.action);
      if (!fields) { fail(s.id + ': no reference section for ' + s.action); continue; }
      for (const k of Object.keys(s.config)) if (!fields.has(k) && !(EXTRA[s.action] || []).includes(k)) fail(s.id + ': config key "' + k + '" not in the ' + s.action + ' reference');
    }
    if (s.type === 'data_table' && s.config.operation === 'upsertMany') {
      const t = s.config.tableId.match(/table_(\w+)\./)[1];
      if (!tables[t].columns.some((c) => c[0] === s.config.matchKey)) fail(s.id + ': matchKey ' + s.config.matchKey + ' not a column of ' + t);
    }
    if (s.type === 'data_table' && s.config.operation === 'find' && s.config.filter) {
      const t = s.config.tableId.match(/table_(\w+)\./)[1];
      for (const k of Object.keys(s.config.filter)) if (!tables[t].columns.some((c) => c[0] === k)) fail(s.id + ': filter column ' + k + ' not in ' + t);
    }
  }
}

if (process.argv[4] === 'static') {
  if (failures) { console.log(failures + ' static check failure(s)'); process.exit(1); }
  console.log('static checks passed');
  process.exit(0);
}
// ---------- behavioural tests on sample data ----------
const load = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const step = (wf, id) => wf.steps.find((s) => s.id === id).config.code;
const cols = (t) => new Set(tables[t].columns.map((c) => c[0]));
const rowsFit = (rows, t, label) => { for (const r of rows) for (const k of Object.keys(r)) if (!cols(t).has(k)) fail(label + ': row key "' + k + '" is not a column of ' + t); };
const wrap = (o) => o.map((f) => ({ fields: f }));
console.log('== behaviour');

const QBO_INVOICES = { QueryResponse: { Invoice: [
  { Id: '101', DocNumber: 'INV-1001', CustomerRef: { value: '7', name: 'Acme Co' }, BillEmail: { Address: 'ap@acme.example' }, TotalAmt: 1200, Balance: 1200, DueDate: '2026-10-01', TxnDate: '2026-09-01', CurrencyRef: { value: 'USD' } },
  { Id: '102', DocNumber: 'INV-1002', CustomerRef: { value: '8', name: 'Globex' }, BillEmail: { Address: 'pay@globex.example' }, TotalAmt: 500.5, Balance: 250.25, DueDate: '2026-11-28', TxnDate: '2026-10-28', CurrencyRef: { value: 'USD' } },
] } };

// Remittance matching
{
  const wf = load('remittance-cash-application.workflow.json');
  const out = runCode(step(wf, 'match_remittance'), {
    remittance: { remittance_id: 'ACH-55', payer_name: 'Acme Co', currency: 'USD', total_amount: 1300,
      lines: [{ invoice_number: 'INV-1001', amount_paid: 1200 }, { invoice_number: 'INV-9999', amount_paid: 100 }] },
    erp: 'quickbooks', erp_raw: QBO_INVOICES, remit_id: 'ACH55', posted: [], sender: 'ap@acme.example', email_id: 'e1',
    received_at: '2026-12-01T10:00:00Z', file_id: 'f1', trusted_domains: [] });
  assert.equal(out.to_post_count, 1); assert.equal(out.to_post[0].invoice_id, '101'); assert.equal(out.to_post[0].customer_id, '7');
  assert.equal(out.rows.find((r) => r.invoice_number === 'INV-9999').match_result, 'unknown_invoice');
  rowsFit(out.rows, 'cash_applications', 'remittance rows');
  const mismatch = runCode(step(wf, 'match_remittance'), { remittance: { currency: 'USD', total_amount: 1200, lines: [{ invoice_number: 'INV-1001', amount_paid: 1200 }] },
    erp: 'quickbooks', erp_raw: QBO_INVOICES, remit_id: 'X', posted: [], sender: 'x@evil.example', email_id: 'e2', received_at: '', file_id: 'f', trusted_domains: [] });
  assert.equal(mismatch.to_post_count, 0, 'sender from another domain must not post');
  const already = runCode(step(wf, 'match_remittance'), { remittance: { currency: 'USD', total_amount: 1200, lines: [{ invoice_number: 'INV-1001', amount_paid: 1200 }] },
    erp: 'quickbooks', erp_raw: QBO_INVOICES, remit_id: 'ACH55', posted: wrap([{ application_key: 'ACH55:INV-1001' }]), sender: 'ap@acme.example', email_id: 'e3', received_at: '', file_id: 'f', trusted_domains: [] });
  assert.equal(already.to_post_count, 0, 'already-posted line must not post twice');
  assert.equal(out.any_to_post, 'yes'); assert.equal(already.any_to_post, 'no');
  const base = { remittance: { currency: 'USD', total_amount: 1200, lines: [{ invoice_number: 'INV-1001', amount_paid: 1200 }] },
    erp: 'quickbooks', erp_raw: QBO_INVOICES, remit_id: 'ACH55', posted: [], sender: 'ap@acme.example', received_at: '', file_id: 'f', trusted_domains: [] };
  assert.throws(() => runCode(step(wf, 'match_remittance'), { ...base, remittance: { currency: 'USD', total_amount: 1400,
    lines: [{ invoice_number: 'INV-1001', amount_paid: 700 }, { invoice_number: ' inv-1001 ', amount_paid: 700 }] } }), /Duplicate remittance invoice/);
  const duplicateInvoices = { QueryResponse: { Invoice: [...QBO_INVOICES.QueryResponse.Invoice, QBO_INVOICES.QueryResponse.Invoice[0]] } };
  assert.throws(() => runCode(step(wf, 'match_remittance'), { ...base, erp_raw: duplicateInvoices }), /Duplicate ERP invoice/);
  for (const currency of ['EUR', null, '']) {
    assert.throws(() => runCode(step(wf, 'match_remittance'), { ...base, remittance: { ...base.remittance, currency } }), /currency/, 'unknown or different remittance currency must stop posting');
  }
  const unknownCurrency = structuredClone(QBO_INVOICES); delete unknownCurrency.QueryResponse.Invoice[0].CurrencyRef;
  assert.throws(() => runCode(step(wf, 'match_remittance'), { ...base, erp_raw: unknownCurrency }), /currency/, 'an unknown invoice currency must stop posting');
  for (const amount of [0, -100]) {
    assert.throws(() => runCode(step(wf, 'match_remittance'), { ...base, remittance: { currency: 'USD', total_amount: amount,
      lines: [{ invoice_number: 'INV-1001', amount_paid: amount }] } }), /positive/, 'nonpositive payments must stop posting');
  }
  const noContact = structuredClone(QBO_INVOICES); delete noContact.QueryResponse.Invoice[0].BillEmail;
  assert.equal(runCode(step(wf, 'match_remittance'), { ...base, erp_raw: noContact }).to_post_count, 0, 'missing billing email must be held for review');
  assert.equal(runCode(step(wf, 'match_remittance'), { ...base, sender: '' }).to_post_count, 0, 'missing sender must be held for review');
  assert.equal(runCode(step(wf, 'match_remittance'), { ...base, erp_raw: noContact, sender: 'advice@bank.example.com', trusted_domains: ['bank.example.com'] }).to_post_count, 1, 'a configured trusted bank domain can supply remittance advice');
  assert.equal(runCode(step(wf, 'match_remittance'), { ...base, remittance: { ...base.remittance, currency: ' usd ', lines: [{ invoice_number: ' inv-1001 ', amount_paid: 1200 }] },
    posted: wrap([{ application_key: 'ACH55:INV-1001' }]) }).to_post_count, 0, 'invoice casing and whitespace must not bypass the posted check');
  const loopStep = wf.steps.find((s) => s.id === 'apply_payments');
  assert.deepEqual(loopStep.config.steps, ['erp_record_payment', 'mark_line_posted'], 'each line is marked posted inside the loop');
  assert.throws(() => runCode(step(wf, 'match_remittance'), { remittance: { total_amount: 1, lines: [] }, erp: 'quickbooks', erp_raw: { Fault: {} }, remit_id: 'X', posted: [], sender: 'a@b.c', email_id: 'e', received_at: '', file_id: 'f', trusted_domains: [] }), /Unexpected quickbooks/);
  assert.throws(() => runCode(step(wf, 'match_remittance'), { remittance: { total_amount: 1, lines: [] }, erp: 'quickbooks', erp_raw: QBO_INVOICES, remit_id: 'X', posted: { rows: [], pagination: { hasMore: true } }, sender: 'a@b.c', email_id: 'e', received_at: '', file_id: 'f', trusted_domains: [] }), /more than one page/);
  console.log('  ✓ remittance matching (exact, unknown invoice, customer mismatch, idempotency)');
}

// Xero and Stripe invoice mappers through AR aging
{
  const wf = load('ar-aging-report.workflow.json');
  const xero = { Invoices: [{ Type: 'ACCREC', InvoiceID: 'x1', InvoiceNumber: 'X-1', Contact: { ContactID: 'c1', Name: 'Initech' }, Total: 100, AmountDue: 100, DueDateString: '2026-08-01T00:00:00', CurrencyCode: 'USD' },
    { Type: 'ACCPAY', InvoiceID: 'b1', InvoiceNumber: 'BILL', Contact: { Name: 'Vendor' }, Total: 50, AmountDue: 50, DueDateString: '2026-08-01' }] };
  const out = runCode(step(wf, 'age_invoices'), { erp: 'xero', erp_raw: xero, currency: 'USD', today: '2026-12-01',
    month_customers: wrap([{ line_key: '2026-12:ar_aging_customer:Gone Co', report: 'ar_aging_customer', period: '2026-12', section: 'By customer', account: 'Gone Co', amount: 5 }]) });
  assert.equal(out.total, '100.00'); assert.equal(out.rows.find((r) => r.section === 'AR 90+').amount, 100);
  assert.equal(out.rows.find((r) => r.account === 'Gone Co').amount, 0, 'a customer that paid drops to 0 for the month');
  assert.equal(out.rows.find((r) => r.account === 'Initech').report, 'ar_aging_customer');
  rowsFit(out.rows, 'financial_snapshots', 'aging rows');
  const stripe = { data: [{ id: 'in_1', number: 'S-1', customer: 'cus_1', customer_name: 'Hooli', total: 9900, amount_remaining: 9900, due_date: Date.parse('2026-11-25') / 1000, created: 0, currency: 'usd' }] };
  const out2 = runCode(step(wf, 'age_invoices'), { erp: 'stripe', erp_raw: stripe, currency: 'USD', today: '2026-12-01' });
  assert.equal(out2.rows.find((r) => r.section === 'AR 1-30').amount, 99);
  const qbo = runCode(step(wf, 'age_invoices'), { erp: 'quickbooks', erp_raw: QBO_INVOICES, currency: 'USD', today: '2026-12-01' });
  assert.equal(qbo.total, '1450.25');
  for (const currency of ['EUR', null]) {
    const mixed = { Invoices: [xero.Invoices[0], { ...xero.Invoices[0], InvoiceID: 'x2', CurrencyCode: currency }] };
    assert.throws(() => runCode(step(wf, 'age_invoices'), { erp: 'xero', erp_raw: mixed, currency: 'USD', today: '2026-12-01' }), /currency/, 'aging rejects a different or unknown invoice currency');
  }
  console.log('  ✓ invoice mappers (QuickBooks, Xero skips bills, Stripe cents) and aging buckets');
}

// Bank reconciliation matching incl. sign detection and many-to-one
{
  const wf = load('bank-card-reconciliation.workflow.json');
  const bank = runCode(step(wf, 'normalize_bank'), { raw: { transactions: [
    { id: 't1', date: '2026-11-03', amount: '1200.00', name: 'ACME PAYMENT' },
    { id: 't2', date: '2026-11-05', amount: '-89.99', name: 'SOFTWARE' },
    { id: 't3', date: '2026-11-10', amount: '300.00', name: 'DEPOSIT' },
    { id: 't4', date: '2026-11-20', amount: '-15.00', name: 'BANK FEE' }] }, start: '2026-11-01', end: '2026-11-30' });
  const qboReport = { Columns: { Column: [{ ColType: 'tx_date' }, { ColType: 'txn_type' }, { ColType: 'doc_num' }, { ColType: 'name' }, { ColType: 'memo' }, { ColType: 'subt_nat_amount' }] },
    Rows: { Row: [
      { ColData: [{ value: '2026-11-04', id: 'a' }, { value: 'Payment' }, { value: '' }, { value: 'Acme' }, { value: '' }, { value: '-1200.00' }] },
      { ColData: [{ value: '2026-11-05', id: 'b' }, { value: 'Expense' }, { value: '' }, { value: 'Soft' }, { value: '' }, { value: '89.99' }] },
      { ColData: [{ value: '2026-11-09', id: 'c' }, { value: 'Deposit' }, { value: '' }, { value: 'A' }, { value: '' }, { value: '-100.00' }] },
      { ColData: [{ value: '2026-11-10', id: 'd' }, { value: 'Deposit' }, { value: '' }, { value: 'B' }, { value: '' }, { value: '-200.00' }] },
    ] } };
  const out = runCode(step(wf, 'match'), { erp: 'quickbooks', erp_raw: qboReport, source_lines: bank.lines, window_days: 3, source: 'bank', account: 'Operating', currency: 'USD', owner: 'a@example.com', period: '2026-11' });
  assert.equal(out.erp_sign, -1, 'sign auto-detected'); assert.equal(out.matched, 3); assert.equal(out.unmatched, 1);
  assert.equal(out.exceptions[0].reason, 'missing_in_erp'); assert.equal(out.exceptions[0].amount, -15);
  rowsFit(out.exceptions, 'recon_exceptions', 'exceptions'); rowsFit(out.run_rows, 'recon_runs', 'run rows');
  console.log('  ✓ reconciliation (reference/amount/date rules, many-to-one, sign detection, exceptions)');
}

// Statement extraction check
{
  const wf = load('statement-reconciliation.workflow.json');
  const good = runCode(step(wf, 'check_statement'), { statement: { opening_balance: 1000, closing_balance: 1110.01, statement_start: '2026-11-01', statement_end: '2026-11-30', transactions: [{ date: '2026-11-02', description: 'a', amount: 110.01 }] } });
  assert.equal(good.ok_text, 'yes');
  const bad = runCode(step(wf, 'check_statement'), { statement: { opening_balance: 1000, closing_balance: 1200, statement_start: '2026-11-01', statement_end: '2026-11-30', transactions: [{ date: '2026-11-02', description: 'a', amount: 110 }] } });
  assert.equal(bad.ok_text, 'no');
  console.log('  ✓ statement balance check');
}

// Financial statements from a QuickBooks-shaped report
{
  const wf = load('financial-statements-pack.workflow.json');
  const pnl = (rev, exp) => ({ Rows: { Row: [
    { type: 'Section', group: 'Income', Header: { ColData: [{ value: 'Income' }] }, Rows: { Row: [{ ColData: [{ value: 'Subscription revenue' }, { value: String(rev) }] }] }, Summary: { ColData: [{ value: 'Total Income' }, { value: String(rev) }] } },
    { type: 'Section', group: 'Expenses', Header: { ColData: [{ value: 'Expenses' }] }, Rows: { Row: [{ ColData: [{ value: 'Payroll' }, { value: String(exp) }] }] }, Summary: { ColData: [{ value: 'Total Expenses' }, { value: String(exp) }] } },
    { type: 'Section', group: 'NetIncome', Summary: { ColData: [{ value: 'Net Income' }, { value: String(rev - exp) }] } }] } });
  const bs = { Rows: { Row: [
    { type: 'Section', Header: { ColData: [{ value: 'ASSETS' }] }, Rows: { Row: [{ type: 'Section', Header: { ColData: [{ value: 'Bank Accounts' }] }, Rows: { Row: [{ ColData: [{ value: 'Checking' }, { value: '5000' }] }] }, Summary: { ColData: [{ value: 'Total Bank Accounts' }, { value: '5000' }] } }] }, Summary: { ColData: [{ value: 'TOTAL ASSETS' }, { value: '5000' }] } },
    { type: 'Section', Header: { ColData: [{ value: 'LIABILITIES AND EQUITY' }] }, Rows: { Row: [{ ColData: [{ value: 'Deferred Revenue' }, { value: '3000' }] }, { type: 'Section', Header: { ColData: [{ value: 'Equity' }] }, Rows: { Row: [{ ColData: [{ value: 'Retained Earnings' }, { value: '1000' }] }, { ColData: [{ value: 'Net Income' }, { value: '1000' }] }] } }] }, Summary: { ColData: [{ value: 'TOTAL LIABILITIES AND EQUITY' }, { value: '5000' }] } }] } };
  const out = runCode(step(wf, 'build_snapshot'), { erp: 'quickbooks', currency: 'USD', flux_pct: 0.1, flux_abs: 5000, period: '2026-11', prior_period: '2026-10', pnl: pnl(100000, 60000), pnl_prior: pnl(80000, 59000), bs, cf: null });
  assert.equal(out.balanced, 'yes'); assert.equal(out.net_income, 40000); assert.equal(out.flux_count, 1);
  assert.equal(out.rows.find((r) => r.account === 'Deferred Revenue').section, 'Deferred revenue');
  assert.equal(out.rows.find((r) => r.account === 'Checking').section, 'Cash');
  const revenue = out.rows.filter((r) => r.period === '2026-11' && r.report === 'pnl' && r.section === 'Revenue').reduce((s, r) => s + r.amount, 0);
  assert.equal(revenue, 100000, 'summing the Revenue section counts each line once (totals excluded)');
  assert.equal(out.rows.filter((r) => r.period === '2026-11' && r.section === 'Net income').length, 1, 'balance sheet Net Income is not counted as P&L net income');
  assert.equal(out.rows.find((r) => r.report === 'balance_sheet' && r.account === 'Net Income').section, 'Equity');
  assert.equal(out.rows.find((r) => r.account === 'Retained Earnings').section, 'Equity');
  rowsFit(out.rows, 'financial_snapshots', 'snapshot rows');
  console.log('  ✓ report parsing, section mapping, balance check and flux');
}

// SaaS metrics: MRR from Stripe subscriptions and the bridge
{
  const wf = load('saas-metrics-snapshot.workflow.json');
  const subs = { data: [
    { status: 'active', customer: 'c1', currency: 'usd', items: { data: [{ quantity: 1, price: { unit_amount: 120000, recurring: { interval: 'year', interval_count: 1 } } }] } },
    { status: 'active', customer: 'c2', currency: 'usd', discount: { coupon: { percent_off: 50 } }, items: { data: [{ quantity: 2, price: { unit_amount: 5000, recurring: { interval: 'month' } } }] } },
    { status: 'trialing', customer: 'c3', currency: 'usd', items: { data: [{ quantity: 1, price: { unit_amount: 9900, recurring: { interval: 'month' } } }] } },
    { status: 'active', customer: 'c4', currency: 'usd', items: { data: [{ quantity: 1, price: { unit_amount: 1, recurring: { interval: 'month', usage_type: 'metered' } } }] } }] };
  const mrr = runCode(step(wf, 'customer_mrr'), { raw: subs, live_statuses: ['active', 'past_due'], currency: 'USD' });
  assert.deepEqual(mrr.customers.map((c) => [c.customer_id, c.mrr]), [['c1', 10000], ['c2', 5000]]);
  for (const currency of ['eur', null]) {
    const mixed = { data: [...subs.data, { ...subs.data[0], currency }] };
    assert.throws(() => runCode(step(wf, 'customer_mrr'), { raw: mixed, live_statuses: ['active', 'past_due'], currency: 'USD' }), /currency/, 'MRR rejects mixed or unknown currency before grouping the same customer');
  }
  assert.equal(wf.steps.find((s) => s.id === 'customer_mrr').config.input.currency, '{{steps.settings.result.currency}}');
  const prev = wrap([{ customer_id: 'c1', mrr: 80, currency: 'USD' }, { customer_id: 'c9', mrr: 30, currency: 'USD' }]);
  const out = runCode(step(wf, 'mrr_bridge'), { customers: mrr.customers, prev_rows: prev, year_ago_rows: [], period: '2026-11', currency: 'USD' });
  const m = out.metrics[0];
  assert.equal(m.opening_mrr, 110); assert.equal(m.closing_mrr, 150); assert.equal(m.new_mrr, 50); assert.equal(m.expansion_mrr, 20); assert.equal(m.churned_mrr, 30);
  for (const source of ['customers', 'prev_rows', 'year_ago_rows']) for (const currency of ['EUR', null]) {
    const row = { customer_id: 'c1', mrr: 100, currency };
    const input = { customers: mrr.customers, prev_rows: prev, year_ago_rows: [], period: '2026-11', currency: 'USD', [source]: source === 'customers' ? [...mrr.customers, row] : wrap([row]) };
    assert.throws(() => runCode(step(wf, 'mrr_bridge'), input), /currency/, source + ' must use the reporting currency');
  }
  rowsFit(out.rows, 'mrr_by_customer', 'mrr rows'); rowsFit(out.metrics, 'saas_metrics_monthly', 'metrics rows');
  console.log('  ✓ MRR (annual, discount, trial and metered excluded) and a balancing bridge');
}

// Scenario forecast
{
  const wf = load('scenario-forecast.workflow.json');
  const metrics = wrap([{ period: '2026-11', opening_mrr: 100000, closing_mrr: 105000, new_mrr: 6000, expansion_mrr: 1000, churned_mrr: 1500, contraction_mrr: 500 }]);
  const a = runCode(step(wf, 'assumptions'), { assumptions: [], metrics, starting_opex: 200000, min_cash_balance: 500000 });
  assert.equal(a.seeded, true); assert.equal(a.rows.length, 3); rowsFit(a.rows, 'scenario_assumptions', 'assumption rows');
  const p = runCode(step(wf, 'project'), { assumptions: a.assumptions, metrics, cash: wrap([{ period: '2026-11', account: 'Total: Total Bank Accounts', amount: 2000000 }]), fallback_cash: 0 });
  assert.equal(p.rows.length, 36); assert.equal(p.start_cash, 2000000); rowsFit(p.rows, 'scenario_outputs', 'scenario rows');
  console.log('  ✓ scenario seeding and 12-month projections');
}

// ASC 606: allocation and daily proration
{
  const wf = load('asc606-contract-intake.workflow.json');
  const prop = runCode(step(wf, 'propose_obligations'), { contract: { contract_id: 'OF-1', customer: 'Acme Co', currency: 'USD', effective_date: '2026-01-01', line_items: [
    { description: 'Platform subscription', total: 108000, list_price_total: 120000, service_start: '2026-01-01', service_end: '2026-12-31', category: 'subscription' },
    { description: 'Onboarding', total: 12000, list_price_total: 12000, category: 'implementation' }] },
    revenue_accounts: { subscription: '400', services: '410', other: '490' }, implementation_distinct: false, currency: 'USD', email_id: 'e', file_id: 'f' });
  const sum = prop.obligations.reduce((s, o) => s + o.allocated, 0);
  assert.equal(sum, 120000); assert.equal(prop.obligations[1].method, 'ratable'); assert.equal(prop.obligations[1].type, 'subscription');
  rowsFit(prop.contract_row, 'contracts', 'contract row');
  const sch = runCode(step(wf, 'build_schedule'), { obligations: prop.obligations, contract_id: 'OF-1', customer: 'Acme Co', currency: 'USD', approver: 'c@example.com' });
  const total = sch.rows.reduce((s, r) => s + Math.round(r.amount * 100), 0);
  assert.equal(total, 12000000); assert.equal(new Set(sch.rows.map((r) => r.period)).size, 12);
  const jan = sch.rows.filter((r) => r.period === '2026-01').reduce((s, r) => s + r.amount, 0);
  assert.ok(Math.abs(jan - 120000 * 31 / 365) < 0.02, 'January prorated by day');
  rowsFit(sch.rows, 'revenue_schedule', 'schedule rows');
  const wf2 = load('asc606-monthly-recognition.workflow.json');
  const je = runCode(step(wf2, 'build_entry'), { rows: wrap(sch.rows.filter((r) => r.period === '2026-01')), recognized: [], period: '2026-01', deferred_revenue_account: '250' });
  const dr = je.lines.filter((l) => l.postingType === 'Debit').reduce((s, l) => s + Math.round(l.amount * 100), 0);
  const cr = je.lines.filter((l) => l.postingType === 'Credit').reduce((s, l) => s + Math.round(l.amount * 100), 0);
  assert.equal(dr, cr); assert.equal(je.post, 'yes'); assert.equal(je.ref, 'REVREC-2026-01');
  const again = runCode(step(wf2, 'build_entry'), { rows: wrap(sch.rows.filter((r) => r.period === '2026-01')), recognized: { rows: [{}] }, period: '2026-01', deferred_revenue_account: '250' });
  assert.equal(again.post, 'no', 'a posted period must not post again');
  console.log('  ✓ ASC 606 allocation, daily proration, balanced JE, post-once');
}

// Collections planning
{
  const wf = load('collections-dunning.workflow.json');
  const settings = wf.steps.find((s) => s.id === 'settings').config.input;
  const inv = { QueryResponse: { Invoice: [
    { Id: '1', DocNumber: 'A', CustomerRef: { value: '1', name: 'Acme' }, BillEmail: { Address: 'ap@acme.example' }, Balance: 100, TotalAmt: 100, DueDate: '2026-11-21' },
    { Id: '2', DocNumber: 'B', CustomerRef: { value: '2', name: 'Big' }, BillEmail: { Address: 'ap@big.example' }, Balance: 900, TotalAmt: 900, DueDate: '2026-10-31' },
    { Id: '3', DocNumber: 'C', CustomerRef: { value: '3', name: 'NoMail' }, Balance: 50, TotalAmt: 50, DueDate: '2026-11-20' },
    { Id: '4', DocNumber: 'D', CustomerRef: { value: '4', name: 'Paid' }, BillEmail: { Address: 'x@paid.example' }, Balance: 10, TotalAmt: 10, DueDate: '2026-11-20' }] } };
  const dry = runCode(step(wf, 'plan_reminders'), { erp: 'quickbooks', erp_raw: inv, sent: [], sent_prior: [], pending_cash: [], do_not_dun: [], dry_run: true,
    copy: settings.copy, company_name: 'Example Co', pay_link: 'https://pay.example.com', today: '2026-12-01' });
  assert.equal(dry.send_count + dry.final_count + dry.log_rows.length, 0, 'dry run sends and logs nothing'); assert.match(dry.mode, /DRY RUN/);
  assert.equal(settings.dry_run, true, 'templates ship in dry-run mode');
  const out = runCode(step(wf, 'plan_reminders'), { erp: 'quickbooks', erp_raw: inv, sent: wrap([{ log_key: 'A:stage_2' }]), sent_prior: [], dry_run: false,
    pending_cash: wrap([{ invoice_number: 'D' }]), do_not_dun: [], copy: settings.copy, company_name: 'Example Co', pay_link: 'https://pay.example.com', today: '2026-12-01' });
  assert.equal(out.send_count, 0, 'A already got stage_2'); assert.equal(out.final_count, 1); assert.match(out.final[0].body, /900\.00/);
  assert.deepEqual(out.log_rows.map((r) => r.skip_reason).sort(), ['no billing email on the invoice', 'payment received and awaiting application']);
  const disputed = runCode(step(wf, 'plan_reminders'), { erp: 'quickbooks', erp_raw: inv, sent: [], sent_prior: [], pending_cash: [], do_not_dun: ['b'], dry_run: false,
    copy: settings.copy, company_name: 'Example Co', pay_link: 'https://pay.example.com', today: '2026-12-01' });
  assert.equal(disputed.final_count, 0, 'an invoice number on the do-not-dun list is skipped');
  rowsFit(out.log_rows, 'collections_log', 'log rows'); rowsFit(out.final_rows, 'collections_log', 'final rows');
  console.log('  ✓ collections stages, once-per-stage, skip rules, final notices held');
}

// Support routing
{
  const wf = load('support-inbox-triage.workflow.json');
  const out = runCode(step(wf, 'route_request'), { classification: { request_type: 'invoice_copy', invoice_numbers: ['INV-1001'], summary: 'Needs a copy', confidence: 0.95 },
    customer_raw: { QueryResponse: { Customer: [{ Id: '7', DisplayName: 'Acme Co' }] } }, from: 'ap@acme.example', email_id: 'e1', received_at: '2026-12-01T00:00:00Z', owner: 'ar@example.com' });
  assert.equal(out.auto, 'yes'); rowsFit(out.row, 'support_requests', 'support row');
  const unknown = runCode(step(wf, 'route_request'), { classification: { request_type: 'invoice_copy', invoice_numbers: ['INV-1001'], summary: 'x', confidence: 0.95 },
    customer_raw: { QueryResponse: {} }, from: 'someone@else.example', email_id: 'e2', received_at: '', owner: 'ar@example.com' });
  assert.equal(unknown.auto, 'no', 'unverified sender is escalated');
  const bank = runCode(step(wf, 'route_request'), { classification: { request_type: 'banking_details', invoice_numbers: [], summary: 'x', confidence: 0.99 },
    customer_raw: { QueryResponse: { Customer: [{ Id: '7' }] } }, from: 'ap@acme.example', email_id: 'e3', received_at: '', owner: 'ar@example.com' });
  assert.equal(bank.auto, 'no', 'banking requests always go to a person');
  const sel = runCode(step(wf, 'select_invoices'), { erp: 'quickbooks', erp_raw: QBO_INVOICES, numbers: ['inv-1001', 'INV-1002'], customer_id: '7' });
  assert.equal(sel.count, 1, 'only the sender\'s own invoices are sent');
  console.log('  ✓ support routing (verified sender, escalation, own invoices only)');
}

// Xero report parsing and Xero journal payload
{
  const wf = load('financial-statements-pack.workflow.json');
  const xp = (rev) => ({ Reports: [{ Rows: [{ RowType: 'Header', Cells: [{ Value: '' }, { Value: 'Nov' }] },
    { RowType: 'Section', Title: 'Income', Rows: [{ RowType: 'Row', Cells: [{ Value: 'Sales' }, { Value: String(rev) }] }, { RowType: 'SummaryRow', Cells: [{ Value: 'Total Income' }, { Value: String(rev) }] }] },
    { RowType: 'Section', Title: '', Rows: [{ RowType: 'Row', Cells: [{ Value: 'Net Profit' }, { Value: String(rev) }] }] }] }] });
  const xbs = { Reports: [{ Rows: [{ RowType: 'Section', Title: 'Bank', Rows: [{ RowType: 'Row', Cells: [{ Value: 'Business Account' }, { Value: '700' }] }] }] }] };
  const out = runCode(step(wf, 'build_snapshot'), { erp: 'xero', currency: 'USD', flux_pct: 0.1, flux_abs: 5000, period: '2026-11', prior_period: '2026-10', pnl: xp(9000), pnl_prior: xp(1000), bs: xbs, cf: null });
  assert.equal(out.rows.find((r) => r.account === 'Sales').section, 'Revenue');
  assert.equal(out.rows.find((r) => r.account === 'Business Account').section, 'Cash');
  assert.equal(out.flux_count, 1);
  const wf2 = load('asc606-monthly-recognition.workflow.json');
  const je = runCode(step(wf2, 'build_entry'), { rows: wrap([{ schedule_key: 'a', status: 'scheduled', revenue_account: '400', amount: 100.1 }, { schedule_key: 'b', status: 'scheduled', revenue_account: '410', amount: 50 }]), recognized: [], period: '2026-11', deferred_revenue_account: '250' });
  assert.equal(Math.round(je.xero_journal.JournalLines.reduce((s, l) => s + l.LineAmount * 100, 0)), 0, 'Xero journal nets to zero');
  console.log('  ✓ Xero report parsing and a balanced Xero manual journal');
}

// Close checklist
{
  const wf = load('month-end-close-tracker.workflow.json');
  const b = wf.steps.find((s) => s.id === 'build_checklist').config.input;
  const out = runCode(step(wf, 'build_checklist'), { checklist: b.checklist, owners: wf.steps[0].config.input.owners, period: '2026-11', period_end: '2026-11-30', existing: [] });
  const rerun = runCode(step(wf, 'build_checklist'), { checklist: b.checklist, owners: wf.steps[0].config.input.owners, period: '2026-11', period_end: '2026-11-30',
    existing: wrap([{ item_key: '2026-11:D1.1', status: 'done' }]) });
  assert.equal(rerun.count, 29, 'a rerun never resets an existing task');
  assert.equal(out.count, 30); rowsFit(out.rows, 'close_checklist', 'checklist rows');
  const d11 = out.rows.find((r) => r.code === 'D1.1');
  assert.equal(d11.due_date, '2026-12-01'); assert.equal(out.rows.find((r) => r.code === 'D5.1').due_date, '2026-12-07');
  console.log('  ✓ close checklist with business-day due dates');
}

if (failures) { console.log(failures + ' static check failure(s)'); process.exit(1); }
console.log('all checks passed');
