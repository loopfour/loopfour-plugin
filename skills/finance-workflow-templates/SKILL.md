---
name: finance-workflow-templates
description: Ready-made Loopfour finance workflow templates and dashboards for month-end close, bank, card, statement and payout reconciliation, remittance cash application, collections, the finance support inbox, financial statements, AR aging, SaaS metrics, scenario forecasts and ASC 606 revenue recognition, with adapters for QuickBooks, Xero, NetSuite, Sage Intacct, Odoo, Stripe and Zuora. Use when the user wants to create, restructure or standardize a finance workflow or dashboard in Loopfour, or connect one to a different ERP.
---

# Finance workflow templates

Build finance workflows and dashboards from templates checked offline. The templates encode the process in the `finance-ops-playbook` skill: approvals before ERP writes, checks for recorded postings, untrusted-email handling and data tables for exceptions.

## What is here

- [references/catalog.md](references/catalog.md): every template. For each one it lists what it does, its trigger, systems, settings, placeholders, tables, dashboard and close-checklist codes. **Read this first.**
- `templates/<name>.workflow.json`: the templates, with QuickBooks as the ERP. Each is a complete portable workflow file.
- `variants/xero/<name>.workflow.json`: the same templates swapped to Xero, where Xero has the actions.
- [references/erp-adapters.md](references/erp-adapters.md): which ERP can do what, and the step definitions to swap in NetSuite, Sage Intacct, Odoo, Stripe or Zuora.
- [tables/README.md](tables/README.md): the data tables the templates create and write (columns and keys).
- `dashboards/<name>.dashboard.json`: dashboard widgets (position and json-render spec) for each area.

## Create a workflow from a template

1. **Pick the template** from the catalog. If the user describes several processes, build them one at a time, in close-checklist order.
2. **Check the systems.** Call `list_connections`. Find the ERP, billing system, bank feed (Plaid) and Slack. If a needed connection is missing, call `start_connection` and give the user the link.
3. **Choose the ERP version.** Use `templates/` for QuickBooks and `variants/xero/` for Xero. For any other ERP, start from `templates/` and replace each `erp_*` step as [references/erp-adapters.md](references/erp-adapters.md) describes. If an operation is unsupported for that ERP, tell the user and use the fallback the guide gives.
4. **Fill in the settings.** Every template starts with a `settings` step (a code step whose `input` holds the company's values). Replace every `<PLACEHOLDER>`. Ask the user for values you can't look up, such as approvers, thresholds and the Slack channel. Look up account ids in the ERP rather than asking. Pinned connections (Plaid, Odoo) go in the step's `config.connection`; use the connection id from `list_connections`.
5. **Adapt, don't rewrite.** Change thresholds, cadence, copy and approvers in settings. Templates that email customers ship with `dry_run: true`; turn it off only after the user has reviewed a dry run. Keep the approval, idempotency and logging steps unless the user explicitly asks to remove them; if they do, explain the risk.
6. **Validate and create.** Call `validate_workflow` with the file and fix every issue. Then call `create_workflow`, which creates it as a draft. Templates triggered by email get their own inbound address once the workflow is deployed; tell the user to forward the relevant mailbox to it.
7. **Test before activating.** Run it with test data, or with `{"today": "YYYY-MM-DD"}` as input for scheduled templates. Then check each normalize step's output with `get_step_output`. Only then offer `activate_workflow`.

## Restructure an existing workflow

When the company already has a workflow for one of these processes, read it with `get_workflow` and compare it with the matching template and the playbook. Report what is missing, such as approvals, idempotency, exception logging, sender verification or the bridge check. Propose changes with `configure_step`, or a replacement with `update_workflow`, and change nothing until the user agrees.

Before reusing any existing workflow or a template from `list_templates`, run `validate_workflow` on it and fix every warning, especially `REFERENCE_OUTPUT_SEGMENT`, before creating or activating it.

## Build a dashboard

1. Run the workflows that feed the dashboard at least once, so its tables exist and have rows.
2. Call `list_tables`, then `get_table` for each table the dashboard reads.
3. In the dashboard file, replace each placeholder table UUID (listed under `placeholders.tables`) with the real table id. Replace each `COL__<table>__<column>` with that column's id.
4. Call `create_dashboard`. For each widget, run `check_dashboard_spec` on its spec, then call `add_dashboard_widget` with its title, spec and position. Verify the dashboard as the `build-dashboard` skill describes.

## Limits to tell the user about

- The templates were validated against Loopfour's block catalog and their logic was tested on sample data. They have not been run against the user's real ERP. The first run of each is a test: check the normalized output before activating.
- AI extraction (statements, remittances, contracts) can misread documents. Every template checks the extraction (totals, balances, known invoices) and puts a person's approval before anything is posted or sent.
- The ASC 606 and metric logic implements common SaaS policies. The company's controller must confirm them.
- ERP writes and their Loopfour posting logs are separate operations. A timeout, a failed log write or concurrent runs can leave an uncertain outcome. Verify the ERP before retrying or entering a payment or journal manually; the logs do not guarantee exactly-once posting.
- AR aging and SaaS metrics stop on unknown or mismatched currencies. Configure the source currency and handle conversion outside these templates.
