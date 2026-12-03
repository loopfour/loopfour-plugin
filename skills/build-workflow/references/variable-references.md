<!-- Copied from the Loopfour MCP server's loopfour://docs resources. Keep in sync with the server. -->

# Variable references

Step config values can embed `{{ … }}` expressions. A value that is exactly one
expression keeps arrays and objects as they are; strings, numbers and booleans
arrive as text. An expression inside a longer string is interpolated as text.

## Roots

| Expression | Resolves to |
|---|---|
| `{{input.<path>}}` | The run input (validated against the workflow `inputSchema`). |
| `{{steps.<stepId>.<path>}}` | A field of an earlier step's output. The step must run before the reader. |
| `{{variables.<path>}}` | Loop-local bindings: inside a loop step, `variables.<itemVariable>`, `variables.<indexVariable>` and `variables.loop`. Empty at run start and outside a loop. |
| `{{connections.<provider>}}` | The run's connection id for that provider. |
| `{{trigger.connectionId}}` | The connection that fired a connection-event trigger. |
| `{{run.id}}` | The current run id. |
| `{{secrets.KEY}}` | A company secret. KEY is UPPER_SNAKE_CASE. Resolved only at the point of use; never echoed into logs or outputs. |

There is no server-environment root for agent-authored workflows; validation
reports such a reference as `ENV_REFERENCE` because it resolves empty. Instead:

- credentials: a company secret, `{{secrets.KEY}}`;
- per-customer constants (account ids, thresholds): literal values in the step config;
- values that change per run: run input, `{{input.<path>}}`.

> **Warning:** `{{steps.<stepId>.output.<path>}}` is a legacy form some
> Studio-compiled workflows still contain. The engine stores each step's raw
> output, so the extra `output` segment resolves to an **empty value** at run
> time. Validation warns with `REFERENCE_OUTPUT_SEGMENT`. Write
> `{{steps.<stepId>.<path>}}`; when you see the legacy form while debugging an
> empty value, that is the likely cause.

Validation checks references and step cycles for up to 1,000 steps. Above that
it reports one `TOO_MANY_STEPS` error and skips those checks; split the
workflow into subworkflows.

## Filters and fallbacks

- `{{path | json}}` serializes the value as pretty JSON text.
- `{{path | parseJson}}` parses a JSON string into a value.
- `{{path | size}}` returns the length of an array or string.
- `{{path || fallback}}` uses `fallback` when the value is empty or missing; filters combine: `{{path | parseJson || fallback}}`.

## Typing rule

Keep a reference as the whole value (`"lines": "{{steps.fetch.items}}"`)
when the target field expects an object or array. Numbers and booleans arrive
as text even as the whole value (`"{{steps.calc.total}}"` gives `"42"`), so
the target must accept a numeric string. Embedding a reference in text
(`"Total: {{steps.calc.total}}"`) always produces a string.