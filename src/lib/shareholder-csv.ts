/** CSV for spreadsheet apps. Pure: no data access, so it can be unit tested. */

// A cell starting with one of these runs as a formula in Excel or Sheets (CSV injection).
const FORMULA_START = /^[=+\-@\t\r]/;
// A plain number such as +9779812345678 can't form a formula, so it is left readable.
const PLAIN_NUMBER = /^[+-]?[\d ]+$/;

export function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** UTF-8 byte-order mark first, so Excel shows Nepali names correctly; CRLF line endings. */
export function toCsv(header: string[], rows: unknown[][]): string {
  return "﻿" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
