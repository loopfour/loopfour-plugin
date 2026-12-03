---
name: build-dashboard
description: Creates or edits a Loopfour dashboard of charts, metrics and tables built from Loopfour data tables. Use when the user asks for a Loopfour dashboard, chart, KPI view or report, or wants to change the widgets on an existing dashboard.
---

# Build a Loopfour dashboard

1. **Understand the question.** If it isn't clear, ask which numbers the user wants to see, over what period, and how they should be grouped.
2. **Find the data.** Call `list_tables` and `get_table` to find the table and column ids. Use `aggregate_table` or `query_table_rows` to check that the data supports the chart before you build it.
3. **Open or create the dashboard.** To change one, call `list_dashboards` and `get_dashboard`. To make one, call `create_dashboard`; it starts empty.
4. **Add widgets one at a time.** Write each widget spec following the spec guide in the `add_dashboard_widget` tool description. Run `check_dashboard_spec` on it and fix every issue it reports, then call `add_dashboard_widget`. A dashboard holds at most 40 widgets.
5. **Edit with care.** `update_dashboard_widget` and `update_dashboard_layout` change existing widgets; run `check_dashboard_spec` before `update_dashboard_widget` too.
6. **Verify the saved dashboard.** Call `get_dashboard` to confirm each widget and its position. For each entry in `loads`, call `aggregate_table` for aggregates or `query_table_rows` for row loads, using that load's `initialParams` so the query matches the opening date and search filters. Investigate empty or unexpected results before reporting completion. If browser access is available, open the Studio link and check the rendered widgets and filters; otherwise state that visual verification is pending.
7. **Report back.** List each widget, what it shows and which table it reads, and give the user the Studio link from `create_dashboard` or `get_dashboard`.

## Confirmations

Tools that run, activate, delete or replace things need the user's confirmation. Some apps show the user a confirmation dialog themselves. Otherwise the tool returns `CONFIRMATION_REQUIRED` with a message: show that message to the user, and call the tool again with the same arguments plus `confirm: true` (and the returned `confirmationId`, when there is one) only after the user explicitly says yes. If the user declines, change nothing and do not retry.

## Finance dashboards

For close status, reconciliation, AR and collections, financial statements, SaaS metrics or scenario dashboards, start from the ready-made widgets in the `finance-workflow-templates` skill (`dashboards/`) instead of writing specs from nothing.
