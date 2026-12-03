---
name: load-file-to-table
description: Loads a CSV, XLSX or JSON file from Loopfour Files into a Loopfour data table, creating the table or appending to an existing one. Use when the user wants to import or load a spreadsheet or data file into a Loopfour table.
---

# Load a file into a Loopfour data table

1. **Find the file.** If the user did not give a file id, call `list_files` and confirm which file they mean. If the user shared the file's contents with you in the conversation and it is not in Loopfour yet, `upload_file` can add it (up to 3 MB: pass `text` for CSV or JSON, `contentBase64` for XLSX).
2. **Inspect it.** Call `get_file` to check its type and size, then `read_file_content` with format `rows` to see the columns and a sample of rows.
3. **Agree on the target.**
   - New table: confirm the table name with the user. Every file column becomes a text column.
   - Existing table: call `list_tables` and `get_table`, then show how file columns will map to table columns. Columns match by id or exact name, then by name ignoring case. Ask about any column that does not match, and pass a `columnMap` (map a column to `null` to skip it).
4. **Import.** Call `import_file_to_table`, with `tableName` for a new table or `tableId` for an existing one. It loads up to 2,000 rows per call: while `nextPage` is not null, call again with `startPage` set to `nextPage` and the returned `tableId`.
5. **Verify.** Call `aggregate_table` for a row count, or `query_table_rows` for a sample, and report how many rows landed and any columns that were skipped.

Never delete or overwrite existing rows unless the user asks.

## Confirmations

Tools that run, activate, delete or replace things need the user's confirmation. Some apps show the user a confirmation dialog themselves. Otherwise the tool returns `CONFIRMATION_REQUIRED` with a message: show that message to the user, and call the tool again with the same arguments plus `confirm: true` (and the returned `confirmationId`, when there is one) only after the user explicitly says yes. If the user declines, change nothing and do not retry.
