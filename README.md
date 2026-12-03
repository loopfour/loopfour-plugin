# Loopfour for Claude

Loopfour runs business workflows that connect your finance and operations tools (billing, accounting, CRM, Slack, email and more). This plugin connects Claude to your Loopfour company so you can describe a process in plain language and have Claude build it, run it, debug a failed run, load files into data tables and build dashboards.

## What it includes

- **Loopfour MCP server** at `https://mcp.loopfour.ai/mcp`. It provides tools for workflows, runs, approvals, connections, data tables, files and dashboards.
- **Finance skills**:
  - `finance-ops-playbook`: a month-end close checklist and guides for reconciliation, collections and cash application, the finance support inbox, financial reporting, SaaS metrics, scenarios, ASC 606 revenue recognition and finance workflow controls.
  - `finance-workflow-templates`: 14 base workflow templates, 6 Xero variants and 6 dashboards covering those processes. Adapter guidance covers NetSuite, Sage Intacct, Odoo, Stripe and Zuora; supported operations vary by provider.
- **Workflow skills**:
  - `build-workflow`: turns plain-language instructions into a validated draft workflow.
  - `debug-run`: finds why a run failed and proposes a fix.
  - `load-file-to-table`: loads a CSV, XLSX or JSON file into a data table.
  - `build-dashboard`: builds or edits a dashboard from your tables.

The finance guides describe common practice for SaaS companies. They are not accounting, tax or legal advice; have your controller review policies before you automate them.

## Setup

1. You need a Loopfour account in a company with MCP switched on. A company owner or admin turns it on in **Settings > MCP > Allow MCP access**.
2. Install the plugin, then connect your Loopfour account:
   - **Claude (web, desktop) and Cowork:** open the plugin's **Connectors** tab and connect Loopfour.
   - **Claude Code:** type `/mcp`, select `loopfour` and choose **Authenticate**.
3. Your browser opens Loopfour. Sign in, pick the company to work in, and approve the access requested. Claude never sees your password.

## Safety

New workflows are always created as drafts. Running, activating, deleting or replacing anything needs your confirmation first. The skills tell Claude to refer to credentials as company secrets (`{{secrets.KEY}}`) instead of writing them into workflows, and provider accounts are connected in your browser on a Loopfour page, not through Claude. Your company's owners and admins can turn MCP access off at any time.

## Example prompts

- "Set up our month-end close checklist and post daily status to #finance-close."
- "Reconcile our Chase operating account against QuickBooks for last month."
- "When remittances are forwarded to the AR inbox, match them to invoices and mark them paid after I approve."
- "Build the SaaS metrics dashboard from Stripe."
- "Our contracts come in by email; schedule revenue under ASC 606 and post the monthly entry to Xero."

## Support and privacy

- Website: https://loopfour.ai
- Privacy policy: https://loopfour.ai/privacy
- Terms: https://loopfour.ai/terms-and-conditions

## Validation and development

The workflows pass offline structure checks and sample-data tests. Dashboard specs pass schema and lint checks. These checks do not establish live ERP execution, OAuth connectivity or rendered dashboard behavior. Test each adapted workflow in a sandbox before activation, and verify the ERP before retrying any posting whose outcome is uncertain.

AR aging and SaaS metrics require source amounts in the configured currency; they do not convert currencies. Unknown or mismatched currencies stop those calculations for review.

Build sources and runnable checks are preserved in [scripts/](scripts/README.md). To inspect the plugin locally after cloning this repository, run:

```sh
claude plugin validate --strict --profile directory .
claude --plugin-dir .
```

## Submit to Anthropic

Open [Anthropic's developer portal](https://claude.ai/directory/manage), choose **Submit new → Plugin bundle**, and use:

- Repository: `loopfour/loopfour-plugin`
- Plugin path: leave blank (the plugin is at the repository root)
- Branch: `main`

Run the portal's **Validate** step before submitting. A private repository also requires your connected GitHub account to have write access, the Claude GitHub App to have repository access, and consent to upload the source for review. The repository must be public before the directory listing can go live. See [Anthropic's submission instructions](https://claude.com/docs/plugins/submit).

The remote Loopfour MCP server needs its own connector submission if it is not already listed. Publishing this repository does not submit either listing automatically.

## License

MIT. See `LICENSE`.
