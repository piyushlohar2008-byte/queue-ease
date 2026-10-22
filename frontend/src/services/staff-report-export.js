const safeText = (value) => String(value ?? "—").replace(/[\r\n\t]+/g, " ").trim();

import { formatStoredDateTime } from "../utils/dateTime";

const reportRows = (report = {}) => [
  ["QueueEase — Staff History Report"],
  ["Service", safeText(report.service?.name)],
  ["Counter", [report.counter?.label, report.counter?.location].filter(Boolean).join(" · ") || "—"],
  ["Period", safeText(report.periodLabel || "Today")],
  ["Generated", formatStoredDateTime(new Date())],
  [],
  ["Completed", report.metrics?.completed ?? 0],
  ["Skipped", report.metrics?.skipped ?? 0],
  ["Average handling (minutes)", report.metrics?.averageHandlingMinutes ?? "—"],
  [],
  ["Token", "Visitor", "Result", "Handling (minutes)", "Issued"],
  ...(report.history || []).map((token) => [
    safeText(token.tokenNumber),
    safeText(token.visitorName),
    safeText(token.status === "SKIPPED" ? "SKIPPED" : token.status),
    token.handlingMinutes ?? "—",
    token.issuedAt ? formatStoredDateTime(token.issuedAt) : "—",
  ]),
];

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const xmlEscape = (value) => safeText(value)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&apos;");

const columnName = (index) => {
  let name = "";
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
  }
  return name;
};

const sheetXml = (rows) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>${rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => `<c r="${columnName(columnIndex)}${rowIndex + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`).join("")}</row>`).join("")}</sheetData></worksheet>`;

const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const zipFiles = (files) => {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, contents] of Object.entries(files)) {
    const filename = encoder.encode(name);
    const data = encoder.encode(contents);
    const checksum = crc32(data);
    const local = new Uint8Array(30 + filename.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, filename.length, true);
    local.set(filename, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + filename.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, filename.length, true);
    centralView.setUint32(42, offset, true);
    central.set(filename, 46);
    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((size, part) => size + part.length, 0);
  const entryCount = Object.keys(files).length;
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, entryCount, true);
  endView.setUint16(10, entryCount, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  return new Blob([...localParts, ...centralParts, end], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
};

export function downloadStaffHistoryExcel(report) {
  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Staff History" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/worksheets/sheet1.xml": sheetXml(reportRows(report)),
  };
  const file = zipFiles(files);
  downloadBlob(file, `queueease-staff-history-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

const pdfEscape = (value) => safeText(value)
  .replace(/[^\x20-\x7E]/g, "?")
  .replace(/\\/g, "\\\\")
  .replace(/\(/g, "\\(")
  .replace(/\)/g, "\\)");

const pdfLines = (report) => {
  const header = [
    "QueueEase - Staff History Report",
    `Service: ${safeText(report.service?.name)}`,
    `Counter: ${[report.counter?.label, report.counter?.location].filter(Boolean).join(" - ") || "—"}`,
    `Period: ${safeText(report.periodLabel || "Today")}`,
    `Generated: ${formatStoredDateTime(new Date())}`,
    `Completed: ${report.metrics?.completed ?? 0}    Skipped: ${report.metrics?.skipped ?? 0}    Average handling: ${report.metrics?.averageHandlingMinutes ?? "—"} min`,
    "",
    "TOKEN      VISITOR                 RESULT       MIN   ISSUED",
    "--------------------------------------------------------------------------",
  ];
  const rows = (report.history || []).map((token) => [
    safeText(token.tokenNumber).slice(0, 10).padEnd(10),
    safeText(token.visitorName).slice(0, 23).padEnd(23),
    safeText(token.status === "SKIPPED" ? "SKIPPED" : token.status).slice(0, 11).padEnd(11),
    String(token.handlingMinutes ?? "—").slice(0, 5).padStart(5),
    token.issuedAt ? formatStoredDateTime(token.issuedAt) : "—",
  ].join("  "));
  return [...header, ...rows];
};

export function downloadStaffHistoryPdf(report) {
  const allLines = pdfLines(report);
  const repeatedHeader = allLines.slice(0, 9);
  const rows = allLines.slice(9);
  const pages = [];
  const bodyLimit = 47;
  for (let index = 0; index < rows.length; index += bodyLimit) {
    pages.push([...repeatedHeader, ...rows.slice(index, index + bodyLimit)]);
  }
  if (!pages.length) pages.push(repeatedHeader);

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
  ];

  pages.forEach((lines, index) => {
    const pageId = 4 + index * 2;
    const streamId = pageId + 1;
    const commands = `BT\n/F1 8 Tf\n45 795 Td\n12 TL\n${lines.map((line) => `(${pdfEscape(line)}) Tj\nT*`).join("\n")}\nET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`);
    objects.push(`<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`);
  });

  let document = "%PDF-1.4\n%QueueEase\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(document.length);
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = document.length;
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    document += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  downloadBlob(new Blob([document], { type: "application/pdf" }), `queueease-staff-history-${new Date().toISOString().slice(0, 10)}.pdf`);
}
