/** One spreadsheet cell. The leading apostrophe stops spreadsheet apps running text that starts like a formula. */
const cell = (v: string | number | null | undefined) => {
  const raw = v ?? "";
  const text = typeof raw === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : String(raw);
  return `"${text.replaceAll('"', '""')}"`;
};

/** Rows as a CSV file that Excel opens with the right characters. */
export const toCsv = (rows: (string | number | null | undefined)[][]) => `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`;
