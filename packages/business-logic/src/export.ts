import type { GeneratedReport } from './reporting';

function escapeCsv(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportReportToCsv(report: GeneratedReport): string {
  const header = report.columns.map((c) => escapeCsv(c.label)).join(',');
  const lines = report.rows.map((r) =>
    report.columns.map((c) => escapeCsv(r[c.key] ?? '')).join(','),
  );
  return [header, ...lines].join('\n');
}

function escapeXml(val: string | number): string {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) XML workbook.
 */
export function exportReportToExcelXml(report: GeneratedReport): string {
  const headerRow = `<Row>${report.columns
    .map((c) => `<Cell><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`)
    .join('')}</Row>`;

  const dataRows = report.rows
    .map(
      (r) =>
        `<Row>${report.columns
          .map((c) => {
            const v = r[c.key] ?? '';
            const isNum = typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v));
            return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(v)}</Data></Cell>`;
          })
          .join('')}</Row>`,
    )
    .join('');

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="MyMoneyReport">
  <Table>
   ${headerRow}
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;
}

/**
 * Generates a valid minimal PDF 1.4 document containing the report title, period, and rows.
 */
export function exportReportToPdfTextBytes(report: GeneratedReport): Uint8Array {
  const lines = [
    `MY MONEY (WebRajya) - ${report.title}`,
    `Period: ${report.periodLabel}`,
    report.columns.map((c) => c.label).join(' | '),
    ...report.rows.slice(0, 40).map((r) => report.columns.map((c) => String(r[c.key] ?? '')).join(' | ')),
  ];

  const escapedLines = lines
    .map((l, idx) => `BT /F1 10 Tf 40 ${760 - idx * 16} Td (${l.replace(/[()\\]/g, '')}) Tj ET`)
    .join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${escapedLines.length} >> stream\n${escapedLines}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}
