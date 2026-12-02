import type { Database, Enrollment } from "../types/domain";
import { certificateEligible } from "./event-service";

type WorkbookSheet = { name: string; rows: (string | number | null)[][]; headerRows?: number[]; titleRows?: number[]; subtitleRows?: number[]; columnWidths?: number[] };

function xmlEscape(value: unknown) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}
function columnName(index: number) {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name;
}
function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}
function zipStore(files: { name: string; content: string }[]) {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (n: number) => [n & 255, (n >>> 8) & 255];
  const u32 = (n: number) => [...u16(n), ...u16(n >>> 16)];
  for (const file of files) {
    const name = encoder.encode(file.name), data = encoder.encode(file.content), crc = crc32(data);
    const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...name, ...data]);
    chunks.push(local);
    const directory = new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]);
    central.push(directory);
    offset += local.length;
  }
  const directorySize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(directorySize), ...u32(offset), ...u16(0)]);
  const parts: ArrayBuffer[] = [...chunks, ...central, end].map(chunk => {
    const copy = new Uint8Array(chunk.byteLength);
    copy.set(chunk);
    return copy.buffer;
  });
  return new Blob(parts, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
export function downloadExcel(filename: string, sheets: WorkbookSheet[]) {
  const esc = xmlEscape;
  const sheetXml = sheets.map(sheet => {
    const rows = sheet.rows.map((row, rowIndex) => {
      const cells = row.map((value, colIndex) => {
        if (value === null || value === undefined || value === "") return "";
        const ref = `${columnName(colIndex)}${rowIndex + 1}`;
        const style = sheet.titleRows?.includes(rowIndex) ? 1 : sheet.subtitleRows?.includes(rowIndex) ? 2 : sheet.headerRows?.includes(rowIndex) ? 3 : 0;
        if (typeof value === "number" && Number.isFinite(value)) return `<c r="${ref}" s="${style}" t="n"><v>${value}</v></c>`;
        return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
      }).join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    }).join("");
    const cols = (sheet.columnWidths ?? []).map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("");
    const lastCol = columnName(Math.max(0, ...sheet.rows.map(row => row.length)) - 1);
    const lastRow = Math.max(1, sheet.rows.length);
    const headers = sheet.headerRows ?? [];
    const filter = headers.length ? `<autoFilter ref="A${headers[0] + 1}:${lastCol}${lastRow}"/>` : "";
    const titleMerge = sheet.titleRows?.length ? `<mergeCells count="1"><mergeCell ref="A${sheet.titleRows[0] + 1}:${lastCol}${sheet.titleRows[0] + 1}"/></mergeCells>` : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${cols}</cols><sheetData>${rows}</sheetData>${titleMerge}${filter}<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`;
  });
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${esc(s.name.slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets></workbook>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="Aptos"/></font><font><sz val="11"/><color rgb="FFFFFFFF"/><name val="Aptos"/></font><font><sz val="10"/><color rgb="FF52645B"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF145A3D"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F1EC"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><bottom style="thin"><color rgb="FFD6E1DA"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf xfId="0" fontId="0" fillId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf xfId="0" fontId="1" fillId="1" borderId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf><xf xfId="0" fontId="2" fillId="0" borderId="0" applyFont="1"/><xf xfId="0" fontId="0" fillId="2" borderId="1" applyFill="1" applyBorder="1" applyFont="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs></styleSheet>`;
  const files = [
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", content: workbook },
    { name: "xl/_rels/workbook.xml.rels", content: rels },
    { name: "xl/styles.xml", content: styles },
    ...sheetXml.map((content,i)=>({name:`xl/worksheets/sheet${i+1}.xml`,content}))
  ];
  const blob = zipStore(files);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a"); link.href = url; link.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const escape = (value: string | number) => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;
  const content = "\uFEFF" + rows.map(row => row.map(escape).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function downloadCertificate(db: Database, registration: Enrollment) {
  if (!certificateEligible(db, registration)) throw new Error("No cumples los requisitos de certificación.");
  const { jsPDF } = await import("jspdf");
  const event = db.events.find(e => e.id === registration.eventId)!;
  const user = db.users.find(u => u.id === registration.userId)!;
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setDrawColor(22, 82, 56); doc.setLineWidth(1); doc.rect(10, 10, 277, 190);
  doc.setTextColor(22, 82, 56); doc.setFontSize(18); doc.text("UNIVERSIDAD DE ANTIOQUIA", 148.5, 35, { align: "center" });
  doc.setFontSize(13); doc.text("EventUdeA · Certificado local de prueba", 148.5, 47, { align: "center" });
  doc.setFontSize(28); doc.text("Certificado de participación", 148.5, 73, { align: "center" });
  doc.setTextColor(23, 33, 28); doc.setFontSize(16); doc.text("Se certifica que", 148.5, 94, { align: "center" });
  doc.setFontSize(23); doc.text(doc.splitTextToSize(user.name, 240), 148.5, 110, { align: "center" });
  doc.setFontSize(15); doc.text(doc.splitTextToSize(`participó en ${event.name}`, 245), 148.5, 130, { align: "center" });
  doc.setFontSize(12); doc.text(`${event.date} · ${event.venue} · Asistencia: ${registration.attendancePercent}%`, 148.5, 154, { align: "center" });
  doc.setFontSize(10); doc.text(`Identificador: ${registration.id}`, 148.5, 177, { align: "center" });
  doc.text("Documento de demostración. Sin firma ni validez institucional.", 148.5, 189, { align: "center" });
  doc.save(`EventUdeA-certificado-${event.id}.pdf`);
}
