---
name: build-workflow
description: Builds a Loopfour workflow from plain-language instructions or a process document, validates it and creates it as a draft. Use when the user asks to automate a process, create or change a Loopfour workflow, or turn steps, an SOP or a checklist into a workflow.
---

# Build a Loopfour workflow

Turn the user's instructions into a portable workflow (`loopfour.workflow-export.v1`), validate it, and create it as a draft with the Loopfour tools.

## References

Read these when you need them:

- [references/portable-workflow-format.md](references/portable-workflow-format.md): the JSON shape of a workflow.
- [references/variable-references.md](references/variable-references.md): `{{…}}` expressions for passing data between steps.
- [references/control-flow.md](references/control-flow.md): conditions, loops, parallel branches, approvals, waits and error handling.

If the request is ambiguous (which account, which schedule, who approves), ask the user before building.

## Steps

1. **Look for a starting point.** Call `list_templates`. If one is close, read it with `get_template` and adapt it rather than starting from nothing. To change an existing workflow, read it with `get_workflow` instead.
2. **Pick blocks.** Call `list_blocks`, then `get_block` for every block you use. Use only the operations, config fields and output fields `get_block` returns. Never guess an action name.
3. **Pin connections.** For each integration step, call `list_connections` and set `config.connection` to the right account. If the provider has no connection, call `start_connection` and give the user the link it returns; the user signs in to the provider there, never through you.
4. **Write the workflow JSON.**
   - Give every step a short, unique, snake_case `id` and a clear `name`.
   - Reference earlier outputs as `{{steps.<id>.<path>}}`. Never write `{{steps.<id>.output.<path>}}`, which resolves to empty.
   - Refer to credentials as company secrets, `{{secrets.KEY}}`. Never put a credential value in the workflow.
   - Use `{{input.<path>}}` for values that change per run, and declare them in `inputSchema`.
   - Set `settings.stages`: `[{ id, title, description, blockIds }]`, the plain-English outline shown on the run page. `blockIds` lists top-level step ids in run order, each step in exactly one stage. Title each stage by its intent; an approval is its own stage.
5. **Validate.** Call `validate_workflow` with the JSON. Fix every error and warning, using the code, JSON path and hint each one returns. Repeat until it is clean.
6. **Save.**
   - New workflow: call `create_workflow`. It is always created as a draft. Give the user the Studio link it returns.
   - Existing workflow: to change one step, prefer `configure_step`. To replace the definition, call `update_workflow` with `expectedVersion` and `expectedUpdatedAt` from `get_workflow`. Editing an active workflow needs `allowLiveEdit: true` and the user's confirmation.
   - If a write tool is refused for missing permission, the user can re-authorize Loopfour with write access. Until then, give the user the validated JSON to import in Loopfour Studio.
7. **Activate or run only when asked.** Call `activate_workflow` or `run_workflow` only if the user wants the workflow live or wants a test run. After a run, call `wait_for_run` and summarize the outcome; use `get_run_logs` for detail.

## Confirmations

Tools that run, activate, delete or replace things need the user's confirmation. Some apps show the user a confirmation dialog themselves. Otherwise the tool returns `CONFIRMATION_REQUIRED` with a message: show that message to the user, and call the tool again with the same arguments plus `confirm: true` (and the returned `confirmationId`, when there is one) only after the user explicitly says yes. If the user declines, change nothing and do not retry.

## Report back

Tell the user, in plain language, what the workflow does stage by stage, which accounts it uses, what triggers it, and anything they still need to do (connect an account, add a secret, activate it).
