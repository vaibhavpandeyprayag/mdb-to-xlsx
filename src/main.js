import { Buffer } from "buffer";
import MDBReader from "mdb-reader";
import JSZip from "jszip";
import { readTable, tableToXlsx, toFileName } from "./convert.js";

const PREVIEW_ROWS = 100;

const $ = (id) => document.getElementById(id);
const dropZone = $("drop-zone");
const fileInput = $("file-input");
const passwordForm = $("password-form");
const passwordInput = $("password");
const statusEl = $("status");
const results = $("results");
const fileNameEl = $("file-name");
const showSystem = $("show-system");
const downloadAllBtn = $("download-all");
const tablesBody = $("tables-body");
const preview = $("preview");

let state = { reader: null, buffer: null, baseName: "" };

// ---------- File selection ----------

dropZone.addEventListener("click", () => fileInput.click());
dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});
dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragging");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragging"));
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragging");
  const file = e.dataTransfer.files[0];
  if (file) loadFile(file);
});
fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (file) loadFile(file);
  fileInput.value = "";
});

passwordForm.addEventListener("submit", (e) => {
  e.preventDefault();
  openDatabase(passwordInput.value);
});

showSystem.addEventListener("change", renderTables);
downloadAllBtn.addEventListener("click", downloadAll);

async function loadFile(file) {
  if (!/\.(mdb|accdb)$/i.test(file.name)) {
    setStatus(`"${file.name}" is not a .mdb or .accdb file.`, true);
    return;
  }
  setStatus(`Reading ${file.name}...`);
  results.hidden = true;
  preview.hidden = true;
  passwordForm.hidden = true;

  state.buffer = Buffer.from(await file.arrayBuffer());
  state.baseName = file.name.replace(/\.(mdb|accdb)$/i, "");
  openDatabase();
}

function openDatabase(password) {
  try {
    state.reader = new MDBReader(state.buffer, password ? { password } : undefined);
    passwordForm.hidden = true;
    passwordInput.value = "";
    fileNameEl.textContent = state.baseName;
    renderTables();
    results.hidden = false;
  } catch (err) {
    state.reader = null;
    if (/password/i.test(err.message)) {
      passwordForm.hidden = false;
      passwordInput.focus();
      setStatus(password ? "Wrong password, try again." : "", Boolean(password));
    } else {
      setStatus(`Could not open database: ${err.message}`, true);
    }
  }
}

// ---------- Table list ----------

function getTableNames() {
  return state.reader.getTableNames({
    normalTables: true,
    systemTables: showSystem.checked,
    linkedTables: false,
  });
}

function renderTables() {
  if (!state.reader) return;
  const names = getTableNames();
  tablesBody.replaceChildren();
  preview.hidden = true;

  for (const name of names) {
    const tr = document.createElement("tr");
    let rows = "?";
    let cols = "?";
    try {
      const table = state.reader.getTable(name);
      rows = table.rowCount.toLocaleString();
      cols = table.columnCount.toLocaleString();
    } catch {
      // Leave as "?" if the table definition can't be read.
    }

    tr.append(
      cell(name),
      cell(rows, "num"),
      cell(cols, "num"),
      actionsCell(name),
    );
    tablesBody.append(tr);
  }

  downloadAllBtn.disabled = names.length === 0;
  setStatus(names.length ? `${names.length} table(s) found.` : "No tables found in this database.");
}

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function actionsCell(name) {
  const td = document.createElement("td");
  td.className = "actions";

  const previewBtn = document.createElement("button");
  previewBtn.type = "button";
  previewBtn.textContent = "Preview";
  previewBtn.setAttribute("aria-label", `Preview table ${name}`);
  previewBtn.addEventListener("click", () => showPreview(name));

  const downloadBtn = document.createElement("button");
  downloadBtn.type = "button";
  downloadBtn.textContent = "Download .xlsx";
  downloadBtn.setAttribute("aria-label", `Download table ${name} as xlsx`);
  downloadBtn.addEventListener("click", () => downloadTable(name));

  td.append(previewBtn, downloadBtn);
  return td;
}

// ---------- Preview ----------

function showPreview(name) {
  try {
    const { columns, rows, rowCount } = readTable(state.reader, name, PREVIEW_ROWS);
    $("preview-title").textContent = `Preview: ${name}`;
    $("preview-note").textContent =
      rowCount > PREVIEW_ROWS
        ? `Showing first ${PREVIEW_ROWS} of ${rowCount.toLocaleString()} rows.`
        : `${rowCount.toLocaleString()} row(s).`;

    const table = $("preview-table");
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    for (const c of columns) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = c;
      headRow.append(th);
    }
    thead.append(headRow);

    const tbody = document.createElement("tbody");
    for (const row of rows) {
      const tr = document.createElement("tr");
      for (const v of row) tr.append(cell(formatPreview(v)));
      tbody.append(tr);
    }
    table.replaceChildren(thead, tbody);
    preview.hidden = false;
    preview.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    setStatus(`Could not read table "${name}": ${err.message}`, true);
  }
}

function formatPreview(v) {
  if (v === null) return "";
  // Dates are wall-clock values stored in UTC fields; show them without tz shift.
  if (v instanceof Date) return v.toISOString().slice(0, 19).replace("T", " ").replace(/ 00:00:00$/, "");
  const s = String(v);
  return s.length > 200 ? s.slice(0, 200) + "…" : s;
}

// ---------- Downloads ----------

function downloadTable(name) {
  try {
    const data = tableToXlsx(state.reader, name);
    saveBlob(new Blob([data], { type: XLSX_MIME }), toFileName(name));
    setStatus(`Downloaded ${toFileName(name)}.`);
  } catch (err) {
    setStatus(`Could not export "${name}": ${err.message}`, true);
  }
}

async function downloadAll() {
  const names = getTableNames();
  const zip = new JSZip();
  const used = new Set();
  const failed = [];
  downloadAllBtn.disabled = true;

  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    setStatus(`Exporting ${i + 1} of ${names.length}: ${name}...`);
    // Yield to the browser so the status message repaints.
    await new Promise((r) => setTimeout(r, 0));
    try {
      zip.file(uniqueName(toFileName(name), used), tableToXlsx(state.reader, name));
    } catch (err) {
      failed.push(`${name} (${err.message})`);
    }
  }

  setStatus("Creating zip...");
  const blob = await zip.generateAsync({ type: "blob" });
  saveBlob(blob, `${state.baseName || "tables"}.zip`);
  downloadAllBtn.disabled = false;

  const ok = names.length - failed.length;
  setStatus(
    failed.length
      ? `Exported ${ok} table(s). Failed: ${failed.join("; ")}`
      : `Exported ${ok} table(s) to ${state.baseName}.zip.`,
    failed.length > 0,
  );
}

function uniqueName(fileName, used) {
  let candidate = fileName;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = fileName.replace(/\.xlsx$/, ` (${n++}).xlsx`);
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}
