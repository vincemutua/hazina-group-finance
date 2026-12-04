// Reads an uploaded CSV or Excel file into rows keyed by the template's column names
// (requirements §10.1d). Server-side: the file never needs to leave the request.

import Papa from "papaparse";
import ExcelJS from "exceljs";
import { ServiceError } from "@/lib/services/result";

export type SheetRow = { line: number; values: Record<string, string> };

const MAX_ROWS = 2000;
const header = (h: string) => h.trim().toLowerCase().replace(/\s+/g, "_");

function fromTable(table: string[][]): SheetRow[] {
  const [head, ...body] = table;
  if (!head?.length) throw new ServiceError("The file is empty.", "file");
  const keys = head.map((h) => header(String(h ?? "")));
  const rows: SheetRow[] = [];
  body.forEach((cells, i) => {
    const values: Record<string, string> = {};
    keys.forEach((k, j) => k && (values[k] = String(cells[j] ?? "").trim()));
    if (Object.values(values).some(Boolean)) rows.push({ line: i + 2, values }); // line 1 is the header
  });
  if (rows.length > MAX_ROWS) throw new ServiceError(`The file has ${rows.length} rows. Import at most ${MAX_ROWS} at a time.`, "file");
  return rows;
}

/** Excel cells can be numbers, dates, rich text or formulas: turn each into the text a person sees. */
function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10); // dates are stored as UTC midnight
  if (typeof v === "object") {
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    return "";
  }
  return String(v);
}

export async function readSheet(file: File): Promise<SheetRow[]> {
  // Server actions accept up to 1 MB per request (Next.js default), multipart overhead included.
  if (file.size > 900 * 1024) throw new ServiceError("The file is larger than 900 KB. Split it into smaller files.", "file");
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) {
    const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: "greedy" });
    return fromTable(parsed.data);
  }
  if (name.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.worksheets[0];
    if (!ws) throw new ServiceError("The workbook has no sheets.", "file");
    const table: string[][] = [];
    ws.eachRow({ includeEmpty: true }, (row) => {
      const values = row.values as ExcelJS.CellValue[]; // 1-based
      table.push(values.slice(1).map(cellText));
    });
    return fromTable(table);
  }
  throw new ServiceError("Upload a .csv or .xlsx file (Hazina's template).", "file");
}
