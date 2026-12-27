import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { IncidentReport } from '../types';
import { formatReportDate } from './incident';

function rangeFileSuffix(fromDate: string, toDate: string): string {
  const f = fromDate || 'all';
  const t = toDate || 'today';
  return `${f}-to-${t}`;
}

function buildRows(reports: IncidentReport[]) {
  return reports.map((r) => ({
    'Reference ID': r.referenceId,
    'Date & Time': formatReportDate(r.createdAt),
    'Employee Name': r.empName || '—',
    'Employee ID': r.empId || '—',
    Department: r.department || '—',
    'Mobile No': r.mobileNo || '—',
    'Near Miss Location': r.location || '—',
    'Machine Name': r.machineName || '—',
    Description: r.description || '—',
    Status: r.status,
    Media: r.hasMedia ? (r.mediaKind === 'video' ? 'Video' : 'Photo') : 'None',
    Device: r.deviceLabel || '—',
  }));
}

export function exportReportsToExcel(reports: IncidentReport[], fromDate: string, toDate: string) {
  const rows = buildRows(reports);
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 20 },
    { wch: 20 },
    { wch: 14 },
    { wch: 18 },
    { wch: 15 },
    { wch: 22 },
    { wch: 18 },
    { wch: 42 },
    { wch: 14 },
    { wch: 10 },
    { wch: 22 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Incidents');
  XLSX.writeFile(wb, `oswal-incidents-${rangeFileSuffix(fromDate, toDate)}.xlsx`);
}

export function exportReportsToPdf(reports: IncidentReport[], fromDate: string, toDate: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const rangeLabel =
    fromDate || toDate
      ? `Date range: ${fromDate || 'Beginning'} to ${toDate || 'Latest'}`
      : 'Date range: All loaded reports';

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Oswal Cables — Near Miss Incident Report', 36, 38);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${rangeLabel}  |  Total: ${reports.length}  |  Resolved: ${
      reports.filter((r) => r.status === 'Resolved').length
    }  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    36,
    56
  );

  autoTable(doc, {
    startY: 70,
    margin: { left: 36, right: 36 },
    head: [[
      'Ref ID',
      'Date',
      'Employee',
      'Emp ID',
      'Dept',
      'Mobile',
      'Location',
      'Machine',
      'Description',
      'Status',
    ]],
    body: reports.map((r) => [
      r.referenceId,
      formatReportDate(r.createdAt),
      r.empName || '—',
      r.empId || '—',
      r.department || '—',
      r.mobileNo || '—',
      r.location || '—',
      r.machineName || '—',
      r.description || '—',
      r.status,
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 4,
      overflow: 'linebreak',
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 58 },
      1: { cellWidth: 74 },
      2: { cellWidth: 68 },
      3: { cellWidth: 50 },
      4: { cellWidth: 58 },
      5: { cellWidth: 62 },
      6: { cellWidth: 70 },
      7: { cellWidth: 64 },
      8: { cellWidth: 185 },
      9: { cellWidth: 52 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  doc.save(`oswal-incidents-${rangeFileSuffix(fromDate, toDate)}.pdf`);
}
