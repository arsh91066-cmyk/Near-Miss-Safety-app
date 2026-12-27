import type { IncidentReport, ReportStatus } from '../types';

export const REPORT_LIMITS = {
  empNameMin: 2,
  empNameMax: 80,
  empIdMin: 2,
  empIdMax: 32,
  empIdPattern: /^[a-zA-Z0-9\-_/]+$/,
  departmentMin: 2,
  departmentMax: 80,
  mobileMin: 7,
  mobileMax: 18,
  mobilePattern: /^[0-9+\-\s()]{7,18}$/,
  locationMin: 2,
  locationMax: 120,
  machineNameMin: 2,
  machineNameMax: 100,
  descMin: 5,
  descMax: 1500,
  mediaNameMax: 120,
  maxDataUrlLength: 420_000,
  maxPosterDataUrlLength: 220_000,
  maxVideoDataUrlLength: 480_000,
  maxVideoClipSeconds: 8,
  maxDimension: 1280,
  maxVideoBytes: 40 * 1024 * 1024,
} as const;

export interface FormValues {
  empName: string;
  empId: string;
  department: string;
  mobileNo: string;
  location: string;
  machineName: string;
  description: string;
}

export interface FormErrors {
  empName?: string;
  empId?: string;
  department?: string;
  mobileNo?: string;
  location?: string;
  machineName?: string;
  description?: string;
}

export function validateIncidentForm(
  values: FormValues,
  _options?: { allowLegacyEmpty?: boolean }
): FormErrors {
  const errors: FormErrors = {};
  const name = values.empName.trim();
  const id = values.empId.trim();
  const dept = values.department.trim();
  const mobile = values.mobileNo.trim();
  const mobileDigits = mobile.replace(/\D/g, '');
  const loc = values.location.trim();
  const machine = values.machineName.trim();
  const desc = values.description.trim();

  if (name.length > REPORT_LIMITS.empNameMax) {
    errors.empName = `Keep under ${REPORT_LIMITS.empNameMax} characters.`;
  }
  if (id.length > 0 && (id.length > REPORT_LIMITS.empIdMax || !REPORT_LIMITS.empIdPattern.test(id))) {
    errors.empId = 'Use only letters, numbers, -, _, or /.';
  }
  if (dept.length > REPORT_LIMITS.departmentMax) {
    errors.department = `Keep under ${REPORT_LIMITS.departmentMax} characters.`;
  }
  if (
    mobile.length > 0 &&
    (mobile.length < REPORT_LIMITS.mobileMin ||
      mobile.length > REPORT_LIMITS.mobileMax ||
      !REPORT_LIMITS.mobilePattern.test(mobile) ||
      mobileDigits.length < 10)
  ) {
    errors.mobileNo = 'Enter a valid 10-digit mobile number.';
  }
  if (loc.length > REPORT_LIMITS.locationMax) {
    errors.location = `Keep under ${REPORT_LIMITS.locationMax} characters.`;
  }
  if (machine.length > REPORT_LIMITS.machineNameMax) {
    errors.machineName = `Keep under ${REPORT_LIMITS.machineNameMax} characters.`;
  }
  if (desc.length > REPORT_LIMITS.descMax) {
    errors.description = `Keep under ${REPORT_LIMITS.descMax} characters.`;
  }
  return errors;
}

export function hasAnyReportContent(values: FormValues, hasMedia: boolean): boolean {
  return (
    hasMedia ||
    values.empName.trim().length > 0 ||
    values.empId.trim().length > 0 ||
    values.department.trim().length > 0 ||
    values.mobileNo.trim().length > 0 ||
    values.location.trim().length > 0 ||
    values.machineName.trim().length > 0 ||
    values.description.trim().length > 0
  );
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^\w.\- ]+/g, '_').slice(0, REPORT_LIMITS.mediaNameMax) || 'attachment';
}

export function generateReferenceId(randomDigits?: number): string {
  const num = randomDigits ?? Math.floor(100000 + Math.random() * 900000);
  return `INC-${String(Math.abs(Math.trunc(num)) % 1_000_000).padStart(6, '0')}`;
}

export function fitDimensions(
  width: number,
  height: number,
  maxSide: number = REPORT_LIMITS.maxDimension
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 1, height: 1 };
  const largest = Math.max(width, height);
  if (largest <= maxSide) return { width: Math.round(width), height: Math.round(height) };
  const scale = maxSide / largest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function computeTargetVideoBitrate(durationSec: number, maxBytes = 300_000): number {
  const safeDuration = Math.max(1.5, Math.min(durationSec, REPORT_LIMITS.maxVideoClipSeconds));
  // Reserve ~15% headroom for WebM container overhead so base64 stays within Firestore limits.
  const bitsPerSecond = Math.floor((maxBytes * 8 * 0.85) / safeDuration);
  return Math.max(120_000, Math.min(550_000, bitsPerSecond));
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function compressionSavingsPercent(original: number, compressed: number): number {
  if (original <= 0 || compressed <= 0 || compressed >= original) return 0;
  return Math.round(((original - compressed) / original) * 100);
}

export function filterReports(
  reports: IncidentReport[],
  statusFilter: ReportStatus | 'All',
  searchTerm: string
): IncidentReport[] {
  const q = searchTerm.trim().toLowerCase();
  return reports.filter((r) => {
    if (statusFilter !== 'All' && r.status !== statusFilter) return false;
    if (!q) return true;
    return (
      r.empId.toLowerCase().includes(q) ||
      r.empName.toLowerCase().includes(q) ||
      r.referenceId.toLowerCase().includes(q) ||
      r.department.toLowerCase().includes(q) ||
      r.mobileNo.toLowerCase().includes(q) ||
      r.location.toLowerCase().includes(q) ||
      r.machineName.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    );
  });
}

export function filterReportsByDateRange(
  reports: IncidentReport[],
  fromDate: string,
  toDate: string
): IncidentReport[] {
  const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
  const toMs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

  return reports.filter((r) => {
    if (fromMs === null && toMs === null) return true;
    if (!r.createdAt) return false;
    const t = r.createdAt.getTime();
    if (fromMs !== null && !Number.isNaN(fromMs) && t < fromMs) return false;
    if (toMs !== null && !Number.isNaN(toMs) && t > toMs) return false;
    return true;
  });
}

export const STATUS_OPTIONS: ReportStatus[] = ['Submitted', 'Working', 'Under Review', 'Resolved'];

export function sortReportsByNewest(reports: IncidentReport[]): IncidentReport[] {
  return [...reports].sort((a, b) => {
    const ta = a.createdAt ? a.createdAt.getTime() : 0;
    const tb = b.createdAt ? b.createdAt.getTime() : 0;
    return tb - ta;
  });
}

export function formatReportDate(date: Date | null): string {
  if (!date) return 'Just now';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
