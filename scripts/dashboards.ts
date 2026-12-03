// Build the finance dashboard widget specs with the repo's starter helpers, then check and lint each one.
// Usage: bun dashboards.ts <repo root> <out dir>
import fs from 'node:fs';
import path from 'node:path';

const [repo, outDir] = process.argv.slice(2);
const starters = await import(path.join(repo, 'packages/json-render/src/schemas/starters/build.ts'));
const { checkSpec } = await import(path.join(repo, 'packages/json-render/src/schemas/check.ts'));
const { lintSpec, lintSpecWarnings } = await import(path.join(repo, 'packages/json-render/src/schemas/lint.ts'));
const { load, rawLoad, snapshotLoad, pageRoot, leaf, bound, dateRangeFilter } = starters;
const tables = JSON.parse(fs.readFileSync(new URL('./tables.json', import.meta.url), 'utf8'));

// Placeholders: one UUID per table and COL__<table>__<column> per column. The agent swaps them for real ids.
const TABLE_IDS: Record<string, string> = {};
Object.keys(tables).forEach((t, i) => { TABLE_IDS[t] = `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`; });
const used = new Set<string>();
const T = (t: string) => { used.add(t); return TABLE_IDS[t]; };
const C = (t: string, c: string) => {
  if (!tables[t].columns.some((x: string[]) => x[0] === c)) throw new Error(`no column ${t}.${c}`);
  return `COL__${t}__${c}`;
};
const money = { kind: 'currency', scale: 'auto' };
const eq = (t: string, col: string, value: string) => ({ searchColumn: C(t, col), search: value, searchOperator: 'equals' });

type Widget = { title: string; w: number; h: number; spec: any };
const page = (loads: any[], children: Record<string, any>, filters: 'none' | 'range', withFilter = filters === 'range') => {
  const keys = Object.keys(children);
  const elements: Record<string, any> = {
    page: pageRoot(loads, withFilter ? ['filter', ...keys.filter((k) => !k.startsWith('_'))] : keys.filter((k) => !k.startsWith('_')), filters),
  };
  if (withFilter) elements.filter = dateRangeFilter(false);
  Object.assign(elements, children);
  return { root: 'page', elements };
};
const grid = (children: string[]) => ({ type: 'Grid', props: { columns: 'auto', gap: 'md' }, children });

const DASHBOARDS: Record<string, { title: string; description: string; widgets: Widget[] }> = {};

// 1. Close status
{
  const t = 'close_checklist';
  const snap = (target: string, p: any) => snapshotLoad(target, { tableId: T(t), dateColumn: C(t, 'due_date'), ...p });
  DASHBOARDS['close-status'] = {
    title: 'Close status',
    description: 'Month-end close progress from close_checklist. Pick the month the close tasks are due in (the month after the period being closed).',
    widgets: [
      { title: 'Close progress', w: 12, h: 4, spec: page([
        snap('/data/open', { aggregate: { fn: 'count' }, ...eq(t, 'status', 'open') }),
        snap('/data/done', { aggregate: { fn: 'count' }, ...eq(t, 'status', 'done') }),
        snap('/data/blocked', { aggregate: { fn: 'count' }, ...eq(t, 'status', 'blocked') }),
      ], {
        kpis: grid(['open', 'done', 'blocked']),
        open: leaf('Metric', { label: 'Open tasks', value: bound('open', 'value'), format: { kind: 'integer' }, definition: 'Close tasks due in the selected month with status open.' }),
        done: leaf('Metric', { label: 'Done', value: bound('done', 'value'), format: { kind: 'integer' }, definition: 'Close tasks due in the selected month marked done.' }),
        blocked: leaf('Metric', { label: 'Blocked', value: bound('blocked', 'value'), format: { kind: 'integer' }, definition: 'Close tasks due in the selected month marked blocked.' }),
      }, 'range') },
      { title: 'Open tasks by owner', w: 6, h: 8, spec: page([
        snap('/data/by_owner', { aggregate: { fn: 'count' }, groupBy: C(t, 'owner'), order: 'value_desc', ...eq(t, 'status', 'open') }),
      ], { owners: leaf('BarList', { title: 'Open tasks by owner', data: bound('by_owner'), format: { kind: 'integer' } }) }, 'range') },
      { title: 'Close tasks', w: 6, h: 8, spec: page([
        snap('/data/tasks', { limit: 500 }),
      ], { tasks: leaf('DataTable', { title: 'Close tasks', data: bound('tasks'), columns: [
        { key: C(t, 'code'), label: 'Code' }, { key: C(t, 'task'), label: 'Task' }, { key: C(t, 'owner'), label: 'Owner' },
        { key: C(t, 'due_date'), label: 'Due' }, { key: C(t, 'status'), label: 'Status' }] }) }, 'range') },
    ],
  };
}

// 2. Reconciliation
{
  const ex = 'recon_exceptions', runs = 'recon_runs';
  DASHBOARDS['reconciliation'] = {
    title: 'Reconciliation',
    description: 'Open reconciliation exceptions (recon_exceptions) and the unexplained difference per account from the latest runs (recon_runs).',
    widgets: [
      { title: 'Open exceptions', w: 12, h: 4, spec: page([
        load('/data/count', { tableId: T(ex), dateColumn: C(ex, 'txn_date'), aggregate: { fn: 'count' }, ...eq(ex, 'status', 'open') }),
        load('/data/amount', { tableId: T(ex), dateColumn: C(ex, 'txn_date'), aggregate: { fn: 'sum', columnId: C(ex, 'amount') }, ...eq(ex, 'status', 'open') }),
      ], {
        kpis: grid(['count', 'amount']),
        count: leaf('Metric', { label: 'Open exceptions', value: bound('count', 'value'), format: { kind: 'integer' }, definition: 'Unmatched items with status open, by transaction date in the selected range.' }),
        amount: leaf('Metric', { label: 'Net amount open', value: bound('amount', 'value'), format: money, definition: 'Sum of signed amounts of open exceptions in the selected range.' }),
      }, 'range') },
      { title: 'Open exceptions by reason', w: 6, h: 8, spec: page([
        load('/data/by_reason', { tableId: T(ex), dateColumn: C(ex, 'txn_date'), aggregate: { fn: 'count' }, groupBy: C(ex, 'reason'), order: 'value_desc', ...eq(ex, 'status', 'open') }),
      ], { chart: leaf('BarChart', { title: 'Open exceptions by reason', data: bound('by_reason'), format: { kind: 'integer' } }) }, 'range') },
      { title: 'Difference by account (latest month)', w: 6, h: 8, spec: page([
        snapshotLoad('/data/diff', { tableId: T(runs), dateColumn: C(runs, 'run_at'), aggregate: { fn: 'sum', columnId: C(runs, 'difference') }, groupBy: C(runs, 'account'), order: 'value_desc' }),
      ], { chart: leaf('BarChart', { title: 'Source minus ERP, by account', data: bound('diff'), format: money }) }, 'range') },
      { title: 'Open exception list', w: 12, h: 8, spec: page([
        load('/data/rows', { tableId: T(ex), dateColumn: C(ex, 'txn_date'), limit: 500, ...eq(ex, 'status', 'open') }),
      ], { table: leaf('DataTable', { title: 'Open exceptions', data: bound('rows'), columns: [
        { key: C(ex, 'txn_date'), label: 'Date' }, { key: C(ex, 'source'), label: 'Source' }, { key: C(ex, 'account'), label: 'Account' },
        { key: C(ex, 'description'), label: 'Description' }, { key: C(ex, 'amount'), label: 'Amount', format: money },
        { key: C(ex, 'reason'), label: 'Reason' }, { key: C(ex, 'owner'), label: 'Owner' }] }) }, 'range') },
    ],
  };
}

// 3. AR and collections
{
  const fs_ = 'financial_snapshots', log = 'collections_log', cash = 'cash_applications';
  DASHBOARDS['ar-collections'] = {
    title: 'AR and collections',
    description: 'AR aging (from the AR aging report workflow), reminders sent (collections_log) and cash applied (cash_applications).',
    widgets: [
      { title: 'AR aging (latest month)', w: 6, h: 8, spec: page([
        snapshotLoad('/data/aging', { tableId: T(fs_), dateColumn: C(fs_, 'period_date'), aggregate: { fn: 'sum', columnId: C(fs_, 'amount') }, groupBy: C(fs_, 'section'), order: 'label_asc', ...eq(fs_, 'report', 'ar_aging') }),
      ], { chart: leaf('BarChart', { title: 'AR by age bucket', data: bound('aging'), format: money }) }, 'range') },
      { title: 'Largest balances (latest month)', w: 6, h: 8, spec: page([
        snapshotLoad('/data/top', { tableId: T(fs_), dateColumn: C(fs_, 'period_date'), aggregate: { fn: 'sum', columnId: C(fs_, 'amount') }, groupBy: C(fs_, 'account'), order: 'value_desc', limit: 10, ...eq(fs_, 'report', 'ar_aging_customer') }),
      ], { list: leaf('BarList', { title: 'Open AR by customer', data: bound('top'), format: money }) }, 'range') },
      { title: 'Total AR by month', w: 6, h: 8, spec: page([
        load('/data/trend', { tableId: T(fs_), dateColumn: C(fs_, 'period_date'), aggregate: { fn: 'sum', columnId: C(fs_, 'amount') }, groupBy: C(fs_, 'period_date'), timeGrain: 'month', order: 'label_asc', ...eq(fs_, 'report', 'ar_aging') }),
      ], { chart: leaf('LineChart', { title: 'Total open AR', data: bound('trend'), format: money }) }, 'range') },
      { title: 'Collections activity', w: 6, h: 8, spec: page([
        load('/data/stages', { tableId: T(log), dateColumn: C(log, 'sent_at'), aggregate: { fn: 'count' }, groupBy: C(log, 'stage'), order: 'label_asc', ...eq(log, 'status', 'sent') }),
        load('/data/applied', { tableId: T(cash), dateColumn: C(cash, 'received_at'), aggregate: { fn: 'sum', columnId: C(cash, 'amount_paid') }, ...eq(cash, 'status', 'posted') }),
      ], {
        _: null,
        applied: leaf('Metric', { label: 'Cash applied', value: bound('applied', 'value'), format: money, definition: 'Remittance lines posted to the ERP in the selected range.' }),
        stages: leaf('BarChart', { title: 'Reminders sent by stage', data: bound('stages'), format: { kind: 'integer' } }),
      }, 'range') },
    ],
  };
}

// 4. Financial statements
{
  const t = 'financial_snapshots';
  const sec = (target: string, section: string, extra: any = {}) => load(target, { tableId: T(t), dateColumn: C(t, 'period_date'), aggregate: { fn: 'sum', columnId: C(t, 'amount') }, groupBy: C(t, 'period_date'), timeGrain: 'month', order: 'label_asc', ...eq(t, 'section', section), ...extra });
  DASHBOARDS['financial-statements'] = {
    title: 'Financial statements',
    description: 'Monthly P&L and balance sheet lines from financial_snapshots, written by the Financial statements pack workflow.',
    widgets: [
      { title: 'Revenue and net income', w: 12, h: 8, spec: page([sec('/data/revenue', 'Revenue'), sec('/data/net', 'Net income')], {
        chart: leaf('ComboChart', { title: 'Revenue and net income by month', format: money, legend: true, series: [
          { key: 'revenue', label: 'Revenue', kind: 'bar', data: bound('revenue') },
          { key: 'net', label: 'Net income', kind: 'line', data: bound('net') }] }) }, 'range') },
      { title: 'Operating expenses', w: 6, h: 8, spec: page([sec('/data/opex', 'Operating expenses')], {
        chart: leaf('BarChart', { title: 'Operating expenses by month', data: bound('opex'), format: money }) }, 'range') },
      { title: 'Cash and deferred revenue', w: 6, h: 8, spec: page([sec('/data/cash', 'Cash'), sec('/data/deferred', 'Deferred revenue')], {
        chart: leaf('LineChart', { title: 'Month-end cash and deferred revenue', format: money, legend: true, series: [
          { key: 'cash', label: 'Cash', role: 'actual', data: bound('cash') },
          { key: 'deferred', label: 'Deferred revenue', role: 'actual', data: bound('deferred') }] }) }, 'range') },
      { title: 'P&L lines (latest month)', w: 12, h: 8, spec: page([
        snapshotLoad('/data/lines', { tableId: T(t), dateColumn: C(t, 'period_date'), limit: 500, ...eq(t, 'report', 'pnl') }),
      ], { table: leaf('DataTable', { title: 'P&L', data: bound('lines'), columns: [
        { key: C(t, 'section'), label: 'Section' }, { key: C(t, 'account'), label: 'Account' }, { key: C(t, 'amount'), label: 'Amount', format: money }] }) }, 'range') },
    ],
  };
}

// 5. SaaS metrics
{
  const m = 'saas_metrics_monthly', c = 'mrr_by_customer';
  const snap = (target: string, col: string, fn = 'sum') => snapshotLoad(target, { tableId: T(m), dateColumn: C(m, 'period_date'), aggregate: { fn, columnId: C(m, col) }, ...eq(m, 'segment', 'all') });
  const trend = (target: string, col: string) => load(target, { tableId: T(m), dateColumn: C(m, 'period_date'), aggregate: { fn: 'sum', columnId: C(m, col) }, groupBy: C(m, 'period_date'), timeGrain: 'month', order: 'label_asc', ...eq(m, 'segment', 'all') });
  DASHBOARDS['saas-metrics'] = {
    title: 'SaaS metrics',
    description: 'MRR, ARR, customers, retention and MRR movements from saas_metrics_monthly and mrr_by_customer. Definitions follow saas-metrics.md in the finance playbook.',
    widgets: [
      { title: 'Headline metrics', w: 12, h: 4, spec: page([snap('/data/mrr', 'closing_mrr'), snap('/data/arr', 'arr'), snap('/data/customers', 'active_customers'), snap('/data/nrr', 'nrr_12m', 'avg'), snap('/data/grr', 'grr_12m', 'avg')], {
        kpis: grid(['mrr', 'arr', 'customers', 'nrr', 'grr']),
        mrr: leaf('Metric', { label: 'MRR', value: bound('mrr', 'value'), format: money, definition: 'Normalized monthly value of active recurring subscriptions at the end of the last month in the range.' }),
        arr: leaf('Metric', { label: 'ARR', value: bound('arr', 'value'), format: money, definition: 'MRR times 12.' }),
        customers: leaf('Metric', { label: 'Customers', value: bound('customers', 'value'), format: { kind: 'integer' }, definition: 'Customers with MRR above zero at month-end.' }),
        nrr: leaf('Metric', { label: 'NRR (12 months)', value: bound('nrr', 'value'), format: { kind: 'percent' }, definition: 'MRR today from customers active 12 months ago, divided by their MRR then.' }),
        grr: leaf('Metric', { label: 'GRR (12 months)', value: bound('grr', 'value'), format: { kind: 'percent' }, definition: 'Like NRR but expansion is excluded; at most 100%.' }),
      }, 'range') },
      { title: 'MRR trend', w: 6, h: 8, spec: page([trend('/data/mrr', 'closing_mrr')], {
        chart: leaf('LineChart', { title: 'MRR by month', data: bound('mrr'), format: money }) }, 'range') },
      { title: 'MRR movements', w: 6, h: 8, spec: page([trend('/data/new', 'new_mrr'), trend('/data/exp', 'expansion_mrr'), trend('/data/react', 'reactivation_mrr'), trend('/data/contr', 'contraction_mrr'), trend('/data/churn', 'churned_mrr')], {
        chart: leaf('BarChart', { title: 'MRR movements by month', format: money, legend: true, series: [
          { key: 'new', label: 'New', data: bound('new') }, { key: 'exp', label: 'Expansion', data: bound('exp') },
          { key: 'react', label: 'Reactivation', data: bound('react') }, { key: 'contr', label: 'Contraction', data: bound('contr') },
          { key: 'churn', label: 'Churn', data: bound('churn') }] }) }, 'range') },
      { title: 'Top customers by MRR', w: 12, h: 8, spec: page([
        snapshotLoad('/data/top', { tableId: T(c), dateColumn: C(c, 'period_date'), aggregate: { fn: 'sum', columnId: C(c, 'mrr') }, groupBy: C(c, 'customer'), order: 'value_desc', limit: 10 }),
      ], { list: leaf('BarList', { title: 'Top customers by MRR (last month in range)', data: bound('top'), format: money }) }, 'range') },
    ],
  };
}

// 6. Scenarios (no date filter: forecasts are in the future, beyond the default range)
{
  const o = 'scenario_outputs', a = 'scenario_assumptions';
  const series = (target: string, scenario: string, col: string) => rawLoad(target, { tableId: T(o), aggregate: { fn: 'sum', columnId: C(o, col) }, groupBy: C(o, 'month_date'), timeGrain: 'month', order: 'label_asc', ...eq(o, 'scenario', scenario) });
  const three = (col: string) => ['base', 'upside', 'downside'].map((s) => series(`/data/${s}_${col}`, s, col));
  const lines = (col: string) => ['base', 'upside', 'downside'].map((s, i) => ({ key: s, label: s[0].toUpperCase() + s.slice(1), role: i === 0 ? 'actual' : 'compare', data: bound(`${s}_${col}`) }));
  DASHBOARDS['scenarios'] = {
    title: 'Scenario forecast',
    description: 'Base, upside and downside projections from scenario_outputs, with the assumptions in scenario_assumptions. These are estimates.',
    widgets: [
      { title: 'Ending cash by scenario', w: 6, h: 8, spec: page(three('ending_cash'), { chart: leaf('LineChart', { title: 'Projected month-end cash', format: money, legend: true, series: lines('ending_cash') }) }, 'none') },
      { title: 'ARR by scenario', w: 6, h: 8, spec: page(three('arr'), { chart: leaf('LineChart', { title: 'Projected ARR', format: money, legend: true, series: lines('arr') }) }, 'none') },
      { title: 'Assumptions', w: 12, h: 4, spec: page([rawLoad('/data/rows', { tableId: T(a), limit: 10 })], {
        table: leaf('DataTable', { title: 'Scenario assumptions (edit the table to change them)', data: bound('rows'), columns: [
          { key: C(a, 'scenario'), label: 'Scenario' }, { key: C(a, 'new_mrr_pct'), label: 'New MRR %/mo', format: { kind: 'percent' } },
          { key: C(a, 'expansion_pct'), label: 'Expansion %/mo', format: { kind: 'percent' } }, { key: C(a, 'churn_contraction_pct'), label: 'Churn+contraction %/mo', format: { kind: 'percent' } },
          { key: C(a, 'collection_pct'), label: 'Collected %', format: { kind: 'percent' } }, { key: C(a, 'opex_growth_pct'), label: 'Opex growth %/mo', format: { kind: 'percent' } },
          { key: C(a, 'updated_by'), label: 'Updated by' }] }) }, 'none') },
    ],
  };
}

// Remove helper markers, check, lint and write.
let problems = 0;
fs.mkdirSync(outDir, { recursive: true });
for (const [key, d] of Object.entries(DASHBOARDS)) {
  let y = 0, x = 0, rowH = 0;
  const placed = d.widgets.map((w) => {
    if (x + w.w > 12) { y += rowH; x = 0; rowH = 0; }
    const pos = { x, y, w: w.w, h: w.h };
    x += w.w; rowH = Math.max(rowH, w.h);
    for (const k of Object.keys(w.spec.elements)) if (w.spec.elements[k] === null) delete w.spec.elements[k];
    const issues = [...checkSpec(w.spec), ...lintSpec(w.spec)];
    const warnings = lintSpecWarnings(w.spec);
    if (issues.length) { problems += issues.length; console.log(`✗ ${key} / ${w.title}:\n  ` + issues.join('\n  ')); }
    if (warnings.length) console.log(`⚠ ${key} / ${w.title}: ` + warnings.join('; '));
    return { title: w.title, position: pos, spec: w.spec };
  });
  const tablesUsed = [...new Set(JSON.stringify(placed).match(/00000000-0000-4000-8000-\d{12}/g))].map((id) => Object.keys(TABLE_IDS).find((t) => TABLE_IDS[t] === id));
  const out = { name: key, title: d.title, description: d.description,
    placeholders: { tables: Object.fromEntries(tablesUsed.map((t) => [TABLE_IDS[t!], t])), columns: 'Replace every COL__<table>__<column> with that column\'s id (col_…) from get_table.' },
    widgets: placed };
  fs.writeFileSync(path.join(outDir, key + '.dashboard.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`wrote ${key} (${placed.length} widgets)`);
}
if (problems) { console.log(problems + ' problem(s)'); process.exit(1); }
