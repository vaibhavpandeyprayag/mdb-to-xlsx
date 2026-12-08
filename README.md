# MDB to Excel

Open a Microsoft Access database (`.mdb` / `.accdb`), browse its tables, and export them as Excel (`.xlsx`) files.

Everything runs locally, in your browser or as a Windows desktop app. Your database is never uploaded anywhere.

## Features

- Drag and drop or pick a `.mdb` / `.accdb` file
- Lists every table with its row and column counts
- Preview the first 100 rows of any table
- Download a single table as `.xlsx`
- Download all tables at once as a `.zip` (one `.xlsx` per table)
- Optional display of Access system tables
- Opens password-protected (encrypted) `.accdb` files
- Supports Access 97 through Access 2019

## Download

Get `MDB-to-Excel-<version>.exe` from the [Releases](../../releases) page. It's a single portable file, so there's nothing to install.

> The exe isn't code-signed, so Windows SmartScreen may show "Windows protected your PC". Click **More info** → **Run anyway**.

## Run from source

Requires [Node.js](https://nodejs.org/) 22 or later.

```bash
git clone https://github.com/<your-username>/mdb-to-excel.git
cd mdb-to-excel
npm install
```

| Command          | What it does                                                    |
| ---------------- | --------------------------------------------------------------- |
| `npm run dev`    | Start the web version at http://localhost:5173                  |
| `npm run build`  | Build the web version into `dist/` (a static site you can host) |
| `npm run app`    | Build and run the desktop version                               |
| `npm run dist`   | Build the Windows portable exe into `release/`                  |

## How data is converted

| Access type                  | Excel result                                      |
| ---------------------------- | ------------------------------------------------- |
| Text, Memo                   | Text                                              |
| Number, Currency, Decimal    | Number                                            |
| Date/Time                    | Date (exactly as stored, no time zone shift)      |
| Yes/No                       | TRUE / FALSE                                      |
| Big integer                  | Number, or text if too large to store exactly     |
| Attachment                   | List of attached file names                       |
| OLE Object / Binary          | `[binary data: N bytes]` placeholder              |

Notes:

- Excel cells hold at most 32,767 characters, so longer text is cut off.
- Sheet and file names have characters Excel and Windows don't allow replaced with `_`. Sheet names are also limited to 31 characters.
- Older password-protected `.mdb` files don't actually encrypt their data, so they open without asking for the password.

## Project structure

```
├── index.html            # Page layout
├── src/
│   ├── main.js           # UI: file loading, table list, preview, downloads
│   ├── convert.js        # Access values → Excel cells, .xlsx generation
│   └── style.css
├── electron/
│   └── main.cjs          # Desktop app wrapper
└── vite.config.js        # Build config (includes Node polyfills for the browser)
```

## Built with

- [mdb-reader](https://github.com/andipaetzold/mdb-reader): reads Access databases
- [SheetJS](https://sheetjs.com/): creates `.xlsx` files
- [JSZip](https://stuk.github.io/jszip/): bundles exports into a `.zip`
- [Vite](https://vite.dev/): dev server and build
- [Electron](https://www.electronjs.org/) and [electron-builder](https://www.electron.build/): Windows desktop app
