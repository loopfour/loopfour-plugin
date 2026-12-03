// Shared helpers, prepended to code steps that need them. Money is integer cents.
const pick = (o, ...keys) => {
  for (const k of keys) {
    const v = k.split('.').reduce((a, p) => (a == null ? undefined : a[p]), o);
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
};
const cents = (v) => {
  if (v === undefined || v === null || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(n)) throw new Error('Not a number: ' + v);
  return Math.round(n * 100);
};
const isoDate = (v) => {
  if (v === undefined || v === null || v === '' || v === false) return null; // Odoo returns false for empty dates
  if (typeof v === 'number') return new Date(v * 1000).toISOString().slice(0, 10);
  const m = String(v).match(/\/Date\((\d+)/);
  if (m) return new Date(Number(m[1])).toISOString().slice(0, 10);
  const us = String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // NetSuite SuiteQL: M/D/YYYY
  if (us) return us[3] + '-' + us[1].padStart(2, '0') + '-' + us[2].padStart(2, '0');
  return String(v).slice(0, 10);
};
// Rows of a data_table find; refuses a partial read so totals and duplicate checks stay right.
const rowsOf = (found, label) => {
  if (found == null || found === '') return [];
  if (Array.isArray(found)) return found.map((r) => r.fields || r);
  if (found.pagination && found.pagination.hasMore) throw new Error((label || 'A table read') + ' returned more than one page; narrow its filter or raise its limit.');
  return (found.rows || []).map((r) => r.fields || {});
};
const flag = (v) => v === true || String(v).toLowerCase() === 'true';
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const money = (c) => (c / 100).toFixed(2);
const periodOf = (d) => String(d).slice(0, 7);
const lastDay = (period) => {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const shiftPeriod = (period, delta) => {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
};

// Open AR invoices -> [{id, number, customer_id, customer, email, total_cents, balance_cents, due_date, issue_date, currency}]
function normalizeInvoices(erp, raw) {
  const CONTAINERS = { quickbooks: ['QueryResponse'], xero: ['Invoices'], stripe: ['data'], netsuite: ['items'], odoo: ['records'], zuora: ['invoices', 'data'] };
  if (!raw || typeof raw !== 'object' || !(CONTAINERS[erp] || []).some((k) => k in raw)) {
    throw new Error('Unexpected ' + erp + ' invoice response (expected ' + (CONTAINERS[erp] || ['?']).join(' or ') + '). Check the ERP step output.');
  }
  const list = (paths) => {
    const v = pick(raw, ...paths);
    return Array.isArray(v) ? v : [];
  };
  switch (erp) {
    case 'quickbooks':
      return list(['QueryResponse.Invoice', 'Invoice', 'invoices']).map((i) => ({
        id: String(i.Id), number: i.DocNumber || String(i.Id),
        customer_id: pick(i, 'CustomerRef.value'), customer: pick(i, 'CustomerRef.name'),
        email: pick(i, 'BillEmail.Address'), total_cents: cents(i.TotalAmt), balance_cents: cents(i.Balance),
        due_date: isoDate(i.DueDate), issue_date: isoDate(i.TxnDate), currency: pick(i, 'CurrencyRef.value') || null,
      }));
    case 'xero':
      return list(['Invoices', 'invoices']).filter((i) => (i.Type || 'ACCREC') === 'ACCREC').map((i) => ({
        id: i.InvoiceID, number: i.InvoiceNumber || i.InvoiceID,
        customer_id: pick(i, 'Contact.ContactID'), customer: pick(i, 'Contact.Name'),
        email: pick(i, 'Contact.EmailAddress'), total_cents: cents(i.Total), balance_cents: cents(i.AmountDue),
        due_date: isoDate(pick(i, 'DueDateString', 'DueDate')), issue_date: isoDate(pick(i, 'DateString', 'Date')),
        currency: i.CurrencyCode || null,
      }));
    case 'stripe':
      return list(['data']).map((i) => ({
        id: i.id, number: i.number || i.id,
        customer_id: typeof i.customer === 'object' ? pick(i, 'customer.id') : i.customer,
        customer: i.customer_name, email: i.customer_email, total_cents: i.total, balance_cents: i.amount_remaining,
        due_date: isoDate(i.due_date), issue_date: isoDate(i.created), currency: (i.currency || '').toUpperCase() || null,
      }));
    case 'netsuite':
      return list(['items']).map((i) => ({
        id: String(i.id), number: i.tranid || String(i.id), customer_id: String(pick(i, 'entity') || ''),
        customer: pick(i, 'companyname', 'entityname') || null, email: pick(i, 'email') || null,
        total_cents: cents(pick(i, 'foreigntotal', 'total')), balance_cents: cents(pick(i, 'foreignamountremaining', 'amountremaining')),
        due_date: isoDate(i.duedate), issue_date: isoDate(i.trandate), currency: pick(i, 'currency') || null,
      }));
    case 'odoo':
      return list(['records']).filter((i) => !i.move_type || i.move_type === 'out_invoice').map((i) => ({
        id: String(i.id), number: i.name || String(i.id),
        customer_id: Array.isArray(i.partner_id) ? String(i.partner_id[0]) : String(i.partner_id || ''),
        customer: Array.isArray(i.partner_id) ? i.partner_id[1] : null, email: null,
        total_cents: cents(i.amount_total), balance_cents: cents(i.amount_residual),
        due_date: isoDate(i.invoice_date_due), issue_date: isoDate(i.invoice_date),
        currency: Array.isArray(i.currency_id) ? i.currency_id[1] : null,
      }));
    case 'zuora':
      return list(['invoices', 'data']).map((i) => ({
        id: i.id, number: pick(i, 'invoiceNumber', 'number') || i.id, customer_id: pick(i, 'accountId', 'account_id'),
        customer: pick(i, 'accountName') || null, email: null, total_cents: cents(pick(i, 'amount', 'total')),
        balance_cents: cents(i.balance), due_date: isoDate(pick(i, 'dueDate', 'due_date')),
        issue_date: isoDate(pick(i, 'invoiceDate', 'invoice_date')), currency: pick(i, 'currency') || null,
      }));
    default:
      throw new Error('No invoice mapper for "' + erp + '". Add one: see erp-adapters.md.');
  }
}

// Financial report -> [{group, account, amount_cents, is_total}] for QuickBooks and Xero report JSON.
function parseReport(erp, raw) {
  const out = [];
  if (erp === 'quickbooks') {
    const walk = (rows, path) => {
      for (const r of (rows && rows.Row) || []) {
        if (r.type === 'Section' || r.Rows || r.Summary) {
          const title = pick(r, 'Header.ColData.0.value') || r.group || '';
          const next = title ? [...path, title] : path;
          walk(r.Rows, next);
          const s = pick(r, 'Summary.ColData');
          if (Array.isArray(s) && s.length > 1) out.push({ group: next.join(' > '), account: s[0].value || r.group || 'Total', amount_cents: cents(s[s.length - 1].value), is_total: true });
        } else if (Array.isArray(r.ColData) && r.ColData.length > 1) {
          out.push({ group: path.join(' > '), account: r.ColData[0].value, amount_cents: cents(r.ColData[r.ColData.length - 1].value), is_total: false });
        }
      }
    };
    if (!raw || !(raw.Rows || pick(raw, 'report.Rows'))) throw new Error('Unexpected QuickBooks report response (no Rows). Check the ERP step output.');
    walk(raw.Rows || pick(raw, 'report.Rows'), []);
    return out;
  }
  if (erp === 'xero') {
    const rep = pick(raw, 'Reports.0') || raw;
    if (!rep || !Array.isArray(rep.Rows)) throw new Error('Unexpected Xero report response (no Rows). Check the ERP step output.');
    const walk = (rows, path) => {
      for (const r of rows || []) {
        if (r.RowType === 'Section') walk(r.Rows, r.Title ? [...path, r.Title] : path);
        else if ((r.RowType === 'Row' || r.RowType === 'SummaryRow') && Array.isArray(r.Cells) && r.Cells.length > 1) {
          out.push({ group: path.join(' > '), account: r.Cells[0].Value, amount_cents: cents(r.Cells[1].Value), is_total: r.RowType === 'SummaryRow' });
        }
      }
    };
    walk(rep.Rows, []);
    return out;
  }
  throw new Error('No report parser for "' + erp + '". Pull the report as a CSV export instead: see erp-adapters.md.');
}

const SECTION_RULES = [
  [/deferred revenue|unearned revenue|contract liabilit/i, 'Deferred revenue'],
  [/accounts receivable|trade receivable|\bA\/R\b/i, 'Accounts receivable'],
  [/accounts payable|trade payable|\bA\/P\b/i, 'Accounts payable'],
  [/operating activities/i, 'Operating cash flow'],
  [/investing activities/i, 'Investing cash flow'],
  [/financing activities/i, 'Financing cash flow'],
  [/net (income|profit|loss)/i, 'Net income'],
  [/other income|other expense/i, 'Other income and expense'],
  [/cost of (goods|sales|revenue)|cogs|direct cost/i, 'Cost of revenue'],
  [/income|revenue|sales|trading/i, 'Revenue'],
  [/expense|operating cost|overhead/i, 'Operating expenses'],
  [/bank|cash/i, 'Cash'],
  [/fixed asset|non-current asset|long-term asset|property/i, 'Non-current assets'],
  [/current asset|asset/i, 'Other current assets'],
  [/liabilit/i, 'Other liabilities'],
  [/equity|retained earnings/i, 'Equity'],
];
const sectionFor = (group, account) => {
  for (const [re, s] of SECTION_RULES.slice(0, 3)) if (re.test(account || '')) return s;
  // Deepest group first: "LIABILITIES AND EQUITY > Equity" is Equity, not a liability.
  for (const g of String(group || '').split(' > ').reverse()) for (const [re, s] of SECTION_RULES) if (re.test(g)) return s;
  for (const [re, s] of SECTION_RULES) if (re.test(account || '')) return s;
  return 'Unmapped';
};

// GL / register lines -> [{id, date, amount_cents, description, ref}]
function normalizeGlLines(erp, raw) {
  if (erp === 'quickbooks') {
    const cols = (pick(raw, 'Columns.Column') || []).map((c) => String(c.ColType || c.ColTitle || '').toLowerCase());
    const idx = (...names) => cols.findIndex((c) => names.some((n) => c.includes(n)));
    const iDate = idx('date'), iAmt = idx('amount'), iMemo = idx('memo'), iName = idx('name'), iNum = idx('num', 'doc');
    const out = [];
    const walk = (rows) => {
      for (const r of (rows && rows.Row) || []) {
        if (r.Rows) walk(r.Rows);
        else if (Array.isArray(r.ColData) && iDate >= 0 && iAmt >= 0 && r.ColData[iDate] && r.ColData[iDate].value) {
          const cd = r.ColData;
          out.push({
            id: (cd[iDate].id || cd[0].id || '') + ':' + (iNum >= 0 ? cd[iNum].value : out.length),
            date: isoDate(cd[iDate].value), amount_cents: cents(cd[iAmt].value),
            description: [iName >= 0 ? cd[iName].value : '', iMemo >= 0 ? cd[iMemo].value : ''].filter(Boolean).join(' - '),
            ref: iNum >= 0 ? cd[iNum].value || null : null,
          });
        }
      }
    };
    walk(raw.Rows);
    return out;
  }
  if (erp === 'netsuite') {
    return (pick(raw, 'items') || []).map((t) => ({
      id: String(t.id), date: isoDate(t.trandate), amount_cents: cents(pick(t, 'foreignamount', 'amount')),
      description: pick(t, 'memo', 'entityname') || '', ref: t.tranid || null,
    }));
  }
  throw new Error('No GL mapper for "' + erp + '". See erp-adapters.md.');
}

// Plaid normalized transactions -> same shape. Plaid via Loopfour: inflows positive, decimal strings.
function normalizeBankLines(raw) {
  const list = pick(raw, 'transactions', 'data') || [];
  return list.map((t) => ({
    id: String(pick(t, 'id', 'transactionId', 'transaction_id')),
    date: isoDate(pick(t, 'date', 'postedDate', 'posted_date', 'authorizedDate')),
    amount_cents: cents(pick(t, 'amount')),
    description: pick(t, 'name', 'merchantName', 'merchant_name', 'description') || '',
    ref: pick(t, 'checkNumber', 'check_number', 'reference') || null,
    account: pick(t, 'accountName', 'account_name', 'accountId', 'account_id') || null,
  }));
}

// Match two lists of {id, date, amount_cents, ref}. Rules: ref, exact amount+date, amount within window, many-to-one.
function matchLines(source, erp, windowDays) {
  const usedE = new Set(), pairs = [], unmatchedS = [];
  const free = (e) => !usedE.has(e.id);
  const rules = [
    (s, e) => s.ref && e.ref && String(s.ref) === String(e.ref) && s.amount_cents === e.amount_cents,
    (s, e) => s.amount_cents === e.amount_cents && s.date === e.date,
    (s, e) => s.amount_cents === e.amount_cents && Math.abs(daysBetween(s.date, e.date)) <= windowDays,
  ];
  let pending = source.slice();
  for (const [ri, rule] of rules.entries()) {
    const left = [];
    for (const s of pending) {
      const e = erp.find((x) => free(x) && rule(s, x));
      if (e) { usedE.add(e.id); pairs.push({ source_id: s.id, erp_ids: [e.id], rule: ri + 1 }); } else left.push(s);
    }
    pending = left;
  }
  for (const s of pending) {
    const cands = erp.filter((x) => free(x) && Math.sign(x.amount_cents) === Math.sign(s.amount_cents) && Math.abs(daysBetween(s.date, x.date)) <= windowDays).slice(0, 10);
    let found = null;
    for (let mask = 1; mask < 1 << cands.length && !found; mask++) {
      let sum = 0; const pickd = [];
      for (let i = 0; i < cands.length; i++) if (mask & (1 << i)) { sum += cands[i].amount_cents; pickd.push(cands[i]); }
      if (sum === s.amount_cents && pickd.length > 1) found = pickd;
    }
    if (found) { found.forEach((x) => usedE.add(x.id)); pairs.push({ source_id: s.id, erp_ids: found.map((x) => x.id), rule: 4 }); }
    else unmatchedS.push(s);
  }
  return { pairs, unmatchedSource: unmatchedS, unmatchedErp: erp.filter(free) };
}
