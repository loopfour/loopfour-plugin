---
name: debug-run
description: Diagnoses why a Loopfour workflow run failed, stalled or produced wrong or empty values, and proposes a specific fix. Use when the user mentions a failed, stuck or wrong Loopfour run, an error from a workflow, or asks why a workflow did not do what they expected.
---

# Debug a Loopfour run

## Find the run

If the user did not give a run id, call `list_runs` (filter by workflow, status or start time when you know them) and confirm which run they mean.

## Steps

1. Call `explain_run_failure` for a failed run. It returns the run error, the first failed step with its input and config, the references it reads, the block behind it and likely fixes. For a run that did not fail but looks wrong, call `get_run` instead.
2. Check the diagnosis against the evidence. Call `get_run_logs` to see each step, and `get_step_output` for any field the logs truncate.
3. Call `explain_workflow_block` for the step in question to see its config, the block definition, upstream references and pinned connection.
4. Check the common causes:
   - **Auth or account errors** (401, 403, expired token, wrong account): call `verify_connection` on the pinned connection.
   - **Unexpectedly empty value**: look for references in the legacy form `{{steps.<id>.output.<path>}}`. That form resolves to empty; the fix is `{{steps.<id>.<path>}}`.
   - **Wrong type**: numbers and booleans arrive as text when they come through a reference. Check that the target field accepts that.
   - **Waiting, not failed**: status `waiting_approval` means the run is paused for an approver. `list_pending_approvals` shows what is waiting.
5. Explain the root cause in plain language and quote the evidence (step id, error text, the value received).

## Fixing

Propose a specific change (config, mapping or connection) and change nothing until the user agrees. To apply it, use `configure_step` or `attach_connection_to_step`, then `validate_workflow`. Afterwards offer `retry_run` or `restart_run`; both run real actions again.

## Confirmations

Tools that run, activate, delete or replace things need the user's confirmation. Some apps show the user a confirmation dialog themselves. Otherwise the tool returns `CONFIRMATION_REQUIRED` with a message: show that message to the user, and call the tool again with the same arguments plus `confirm: true` (and the returned `confirmationId`, when there is one) only after the user explicitly says yes. If the user declines, change nothing and do not retry.
