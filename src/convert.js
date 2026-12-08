import * as XLSX from "xlsx";

// Excel hard limit for text in a single cell.
const MAX_CELL_CHARS = 32767;

/**
 * Convert a value returned by mdb-reader into something Excel can store.
 */
export function toCellValue(value, columnType) {
  if (value === null || value === undefined) return null;

  // Currency / decimal come back as strings (e.g. "1995.5000"). Store them as
  // real numbers when that doesn't lose precision, so Excel can do math on them.
  if ((columnType === "currency" || columnType === "numeric") && typeof value === "string") {
    const num = Number(value);
    // Count significant digits: drop sign, decimal point, leading/trailing zeros.
    const digits = value.replace(/[-.]/g, "").replace(/^0+|0+$/g, "").length;
    if (Number.isFinite(num) && digits <= 15) return num;
    return value;
  }

  if (typeof value === "bigint") {
    // Keep exact value if it fits in a JS number, otherwise store as text.
    return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  // Attachment fields (complex columns) -> list of file names.
  if (Array.isArray(value)) {
    return truncate(value.map((a) => a?.name ?? "[attachment]").join(", "));
  }

  // Binary / OLE fields (Buffer / Uint8Array).
  if (value instanceof Uint8Array) {
    return `[binary data: ${value.length} bytes]`;
  }

  if (typeof value === "string") return truncate(value);

  return value; // number, boolean
}

function truncate(text) {
  return text.length > MAX_CELL_CHARS ? text.slice(0, MAX_CELL_CHARS) : text;
}

/** Excel sheet names: max 31 chars, no : \ / ? * [ ] */
export function toSheetName(name) {
  const cleaned = name.replace(/[:\\/?*[\]]/g, "_").trim().slice(0, 31);
  return cleaned || "Sheet1";
}

/** Safe file name for Windows / macOS / Linux. */
export function toFileName(name) {
  const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim();
  return (cleaned || "table") + ".xlsx";
}

/**
 * Read a table and return { columns, rows } where rows are arrays of cell values.
 */
export function readTable(reader, tableName, rowLimit) {
  const table = reader.getTable(tableName);
  const columnDefs = table.getColumns();
  const columns = columnDefs.map((c) => c.name);
  const data = table.getData(rowLimit !== undefined ? { rowLimit } : undefined);
  const rows = data.map((row) => columnDefs.map((c) => toCellValue(row[c.name], c.type)));
  return { columns, rows, rowCount: table.rowCount };
}

/**
 * mdb-reader returns Access date/times as Dates whose UTC fields hold the stored
 * wall-clock value (Access has no time zones). Convert to an Excel serial number
 * using UTC so the user's local time zone doesn't shift the value.
 */
export function toExcelDateCell(date) {
  const serial = date.getTime() / 86400000 + 25569; // 25569 = 1970-01-01 in Excel
  const hasTime = date.getTime() % 86400000 !== 0;
  return { t: "n", v: serial, z: hasTime ? "yyyy-mm-dd hh:mm:ss" : "yyyy-mm-dd" };
}

/**
 * Build an .xlsx file (as Uint8Array) for a single table.
 */
export function tableToXlsx(reader, tableName) {
  const { columns, rows } = readTable(reader, tableName);
  const cells = rows.map((row) => row.map((v) => (v instanceof Date ? toExcelDateCell(v) : v)));
  const sheet = XLSX.utils.aoa_to_sheet([columns, ...cells]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, toSheetName(tableName));
  return XLSX.write(workbook, { type: "array", bookType: "xlsx", compression: true });
}
