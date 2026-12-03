<!-- Copied from the Loopfour MCP server's loopfour://docs resources. Keep in sync with the server. -->

# Control flow

Top-level steps run in array order. A step with `terminal: true` ends the run
after it completes. Steps referenced by a branch, loop or parallel step run
only from there.

- **condition**: `config = { conditions, then: [stepIds], else?: [stepIds] }`.
  `conditions` is `{ left, operator, right? }` (operators eq, ne, gt, lt, gte,
  lte, contains, startsWith, endsWith, exists, isEmpty, matches), an
  `{ operator: "and"|"or", conditions: [...] }` group, or `{ not: … }`.
- **loop**: `config = { collection: "{{…array…}}", itemVariable: "item",
  indexVariable: "index", steps: [stepIds], concurrency?, errorStrategy:
  "break"|"continue", breakCondition?, batchSize?, checkpointOncePerLoop? }`.
  `checkpointOncePerLoop` (boolean, off by default) saves run progress once
  when the loop finishes instead of after every step (and before an approval or
  a wait of a minute or more in its body): a memory saver for loops over many
  items. Run logs then show the rounds late, and a run killed mid-loop keeps no
  row for the rounds since the last save, although their actions happened. A
  retry runs the unfinished loop from its first item and can repeat those
  actions. Steps inside the loop
  read the current element as `{{variables.item}}` and its position as
  `{{variables.index}}` (named by `itemVariable` / `indexVariable`).
- **parallel**: exactly one of `branches: [{ id, name, steps: [stepIds] }]` or
  `forEach: { source: "{{…array…}}", as: "item", stepTemplate: [steps] }`;
  `strategy: "wait-all"|"fail-fast"`, `maxConcurrency?`. A `forEach`
  template does not use `variables`: the exact text `{{item}}` and
  `{{itemIndex}}` (named after `as`) is replaced with the element and its
  position before the copy runs; paths such as `{{item.id}}` are not.
- **approval**: pauses the run (status `waiting_approval`) until approvers decide.
- **wait**: pauses for a duration or until a time.
- **errorHandling** on any step: `{ strategy: "fail"|"continue"|"retry", fallback? }`;
  `retryConfig` sets attempts and backoff.