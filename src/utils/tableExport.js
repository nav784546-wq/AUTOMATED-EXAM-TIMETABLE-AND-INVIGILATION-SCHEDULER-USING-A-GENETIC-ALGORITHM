import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Pure deterministic comparator for sortable table columns.
 */
export function sortTableRows(rows = [], sortState = {}, accessors = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const { key, direction = 'asc' } = sortState || {};
  if (!key) return rows;

  const accessor = accessors[key] || ((row) => row?.[key]);
  const dirMultiplier = direction === 'desc' ? -1 : 1;

  return [...rows].sort((a, b) => {
    const valA = accessor(a);
    const valB = accessor(b);

    if (valA == null && valB == null) return 0;
    if (valA == null) return 1;
    if (valB == null) return -1;

    if (typeof valA === 'number' && typeof valB === 'number') {
      return (valA - valB) * dirMultiplier;
    }

    if (typeof valA === 'boolean' && typeof valB === 'boolean') {
      return (Number(valA) - Number(valB)) * dirMultiplier;
    }

    const numA = Number(valA);
    const numB = Number(valB);
    if (
      valA !== '' &&
      valB !== '' &&
      !Number.isNaN(numA) &&
      !Number.isNaN(numB) &&
      /^-?\d+(\.\d+)?$/.test(String(valA).trim()) &&
      /^-?\d+(\.\d+)?$/.test(String(valB).trim())
    ) {
      return (numA - numB) * dirMultiplier;
    }

    return (
      String(valA).localeCompare(String(valB), undefined, {
        numeric: true,
        sensitivity: 'base',
      }) * dirMultiplier
    );
  });
}

export function toggleSortState(current, nextKey) {
  if (current?.key === nextKey) {
    return {
      key: nextKey,
      direction: current.direction === 'asc' ? 'desc' : 'asc',
    };
  }
  return { key: nextKey, direction: 'asc' };
}

/**
 * Generic Excel (.xlsx) exporter for data management tables using ExcelJS.
 */
export async function exportTableToExcel({
  filename,
  fileName,
  sheetName = 'Records',
  title = 'ExamGrid Report',
  subtitle = '',
  columns = [],
  rows = [],
}) {
  const resolvedFilename = filename || fileName || 'examgrid_export.xlsx';
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ExamGrid Examination Control';
  wb.created = new Date();

  const safeSheet = String(sheetName || 'Records').slice(0, 31).replace(/[\\/*?:\[\]]/g, '-');
  const ws = wb.addWorksheet(safeSheet, {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  const colCount = Math.max(1, columns.length);

  ws.mergeCells(1, 1, 1, colCount);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF1F5F9' },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 24;

  ws.mergeCells(2, 1, 2, colCount);
  const subCell = ws.getCell(2, 1);
  subCell.value = subtitle || `Generated ${new Date().toLocaleDateString()} · ${rows.length} record(s)`;
  subCell.font = { size: 10, color: { argb: 'FF475569' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(2).height = 18;

  const headerRow = ws.getRow(3);
  columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A8A' },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: col.align === 'right' ? 'right' : 'left',
    };
    ws.getColumn(idx + 1).width = col.width || 22;
  });
  headerRow.height = 22;

  rows.forEach((row, rIdx) => {
    const excelRow = ws.getRow(rIdx + 4);
    columns.forEach((col, cIdx) => {
      const cell = excelRow.getCell(cIdx + 1);
      const rawVal = typeof col.accessor === 'function' ? col.accessor(row) : row?.[col.key];
      cell.value = rawVal ?? '';
      cell.font = { size: 10, color: { argb: 'FF0F172A' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align === 'right' ? 'right' : 'left',
        wrapText: true,
      };
      if (rIdx % 2 === 1) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = resolvedFilename.endsWith('.xlsx') ? resolvedFilename : `${resolvedFilename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generic PDF exporter for data management tables using jsPDF + jspdf-autotable.
 */
export function exportTableToPDF({
  filename,
  fileName,
  title = 'ExamGrid Report',
  subtitle = '',
  orientation = 'landscape',
  columns = [],
  rows = [],
}) {
  const resolvedFilename = filename || fileName || 'examgrid_export.pdf';
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 36, 36);

  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    subtitle || `Generated ${new Date().toLocaleDateString()} · ${rows.length} record(s)`,
    36,
    52
  );

  const head = [columns.map((c) => c.header)];
  const body = rows.map((row) =>
    columns.map((c) => {
      const val = typeof c.accessor === 'function' ? c.accessor(row) : row?.[c.key];
      return val === undefined || val === null ? '' : String(val);
    })
  );

  autoTable(doc, {
    head,
    body,
    startY: 66,
    styles: {
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 36, right: 36, bottom: 36 },
  });

  doc.save(resolvedFilename.endsWith('.pdf') ? resolvedFilename : `${resolvedFilename}.pdf`);
}
