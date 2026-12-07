<!-- Copied from the Loopfour MCP server's loopfour://docs resources. Keep in sync with the server. -->

# Portable workflow format (loopfour.workflow-export.v1)

A portable file is a raw workflow definition that travels between companies.
Company-specific fields (id, companyId, status, version, timestamps,
createdBy) are never present.

```json
{
  "$schema": "loopfour.workflow-export.v1",
  "name": "Invoice reminder",
  "description": "optional",
  "trigger": { "type": "manual" },
  "steps": [
    {
      "id": "find_invoices",
      "type": "action",
      "name": "Find overdue invoices",
      "action": "stripe.listInvoices",
      "config": { "status": "open" }
    }
  ],
  "inputSchema": {},
  "outputSchema": {},
  "settings": {}
}
```

- `steps[].id` is unique and is what `{{steps.<id>.<path>}}` references use.
- `steps[].type` is one of action, condition, loop, parallel, wait, transform,
  slack, email, gmail, approval, agent, code, subworkflow, data_table,
  workspace_files.
- Integration steps use `type: "action"` and `action: "<block>.<operation>"`;
  the block's sub-block fields go in `config`. Pin an account with
  `config.connection` (a connection id from list_connections).
- `canvasState` (Studio layout) is optional.
- Use get_block / list_blocks to discover valid block types, operations and config fields.