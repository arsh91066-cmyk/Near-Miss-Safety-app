export type ReportStatus = 'Submitted' | 'Working' | 'Under Review' | 'Resolved';
export type MediaKind = 'none' | 'image' | 'video';
export type AppLang = 'en' | 'hi';

export interface DeviceInfo {
  deviceKey: string;
  shortKey: string;
  fingerprintHash: string;
  label: string;
  browser: string;
  os: string;
  screen: string;
  timezone: string;
  status: 'verified' | 'mismatch';
}

export interface IncidentReport {
  id: string;
  deviceKey: string;
  deviceLabel: string;
  referenceId: string;
  empName: string;
  empId: string;
  department: string;
  mobileNo: string;
  location: string;
  machineName: string;
  description: string;
  status: ReportStatus;
  hasMedia: boolean;
  mediaKind: MediaKind;
  mediaName: string;
  originalBytes: number;
  compressedBytes: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  authorLabel: string;
  pinned: boolean;
  hasMedia: boolean;
  mediaKind: MediaKind;
  mediaName: string;
  originalBytes: number;
  compressedBytes: number;
  createdAt: Date | null;
  expiresAt?: Date | null;
}

export interface CompressedMedia {
  kind: 'image' | 'video';
  name: string;
  dataUrl: string;
  videoDataUrl?: string;
  durationSec?: number;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

export interface PendingOfflineReport {
  localId: string;
  deviceKey: string;
  deviceLabel: string;
  fingerprintHash: string;
  referenceId: string;
  empName: string;
  empId: string;
  department: string;
  mobileNo: string;
  location: string;
  machineName: string;
  description: string;
  media: CompressedMedia | null;
  queuedAt: number;
  syncState: 'pending' | 'syncing' | 'failed';
  lastError?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}
