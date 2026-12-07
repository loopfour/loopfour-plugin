# Build and check the plugin

These scripts generate the finance workflow JSON, ERP variants and dashboard specs shipped in `loopfour/skills/finance-workflow-templates/`. They do not call Loopfour or an ERP.

Use Python 3, Node.js 22 or later, Bun and Claude Code. Workflow and dashboard validation also requires a local checkout of `loopfour/workflows` with its dependencies installed. Provider examples are read from that checkout; they are not copied into this repository.

From this repository's root, set the checkout path:

```sh
export WORKFLOWS_REPO=/absolute/path/to/workflows
export PLUGIN_ROOT="$PWD/loopfour"
export FINANCE_TEMPLATES="$PLUGIN_ROOT/skills/finance-workflow-templates"
```

Regenerate after changing `gen.py`, `lib.js`, `tables.json`, `render.py` or `dashboards.ts`:

```sh
python3 -I scripts/gen.py "$FINANCE_TEMPLATES/templates"
python3 -I scripts/render.py "$FINANCE_TEMPLATES/templates" "$FINANCE_TEMPLATES/variants"
bun scripts/dashboards.ts "$WORKFLOWS_REPO" "$FINANCE_TEMPLATES/dashboards"
```

Run the existing static checks, sample-data assertions, provider examples and server validator:

```sh
node scripts/check.mjs "$FINANCE_TEMPLATES/templates" "$WORKFLOWS_REPO"
node scripts/check.mjs "$FINANCE_TEMPLATES/variants/xero" "$WORKFLOWS_REPO" static
node scripts/fixtures.mjs "$WORKFLOWS_REPO"
bun scripts/server-validate.ts "$WORKFLOWS_REPO" "$FINANCE_TEMPLATES"/templates/*.json "$FINANCE_TEMPLATES"/variants/xero/*.json
claude plugin validate --strict --profile directory loopfour
```

Run the workflow CLI validator from the Workflows checkout as well:

```sh
(
  cd "$WORKFLOWS_REPO" || exit 1
  for template in "$FINANCE_TEMPLATES"/templates/*.json "$FINANCE_TEMPLATES"/variants/xero/*.json; do
    bun run workflow-json validate "$template" || exit 1
  done
)
```

`check.mjs` executes the actual code steps embedded in generated templates with synthetic inputs, including the text values produced by workflow references. `fixtures.mjs` checks the shared normalizers against provider examples. `dashboards.ts` runs `checkSpec`, `lintSpec` and warning checks while generating each widget.

Passing these checks does not prove live provider behavior, OAuth, email delivery or dashboard rendering. Keep new workflows as drafts until their configured outputs and effects have been verified.

## Directory limits

The submitted plugin is the `loopfour/` folder. The directory refuses script files there and caps non-image files at 500 KiB together, so these scripts live outside it. The shipped JSON is written one step or widget per line to stay under that cap; after regenerating, reformat it the same way and check the total before submitting.
