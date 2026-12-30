import { collection, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { notifyNewReport } from './emailNotify';
import type { CompressedMedia } from '../types';

export interface ReportPayload {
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
  userEmail?: string;
  media: CompressedMedia | null;
}

export async function commitIncidentReport(payload: ReportPayload): Promise<string> {
  const deviceRef = doc(db, 'devices', payload.deviceKey);
  const reportRef = doc(collection(db, 'devices', payload.deviceKey, 'reports'));
  const path = `devices/${payload.deviceKey}/reports/${reportRef.id}`;

  const existingDevice = await getDoc(deviceRef);
  const batch = writeBatch(db);

  if (existingDevice.exists()) {
    batch.update(deviceRef, {
      fingerprintHash: payload.fingerprintHash,
      label: payload.deviceLabel,
      lastSeenAt: serverTimestamp(),
    });
  } else {
    batch.set(deviceRef, {
      deviceKey: payload.deviceKey,
      fingerprintHash: payload.fingerprintHash,
      label: payload.deviceLabel,
      createdAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
  }

  batch.set(reportRef, {
    deviceKey: payload.deviceKey,
    deviceLabel: payload.deviceLabel,
    referenceId: payload.referenceId,
    empName: payload.empName.trim(),
    empId: payload.empId.trim(),
    department: payload.department.trim(),
    mobileNo: payload.mobileNo.trim(),
    location: payload.location.trim(),
    machineName: payload.machineName.trim(),
    description: payload.description.trim(),
    status: 'Submitted',
    ...(payload.userEmail ? { userEmail: payload.userEmail.trim() } : {}),
    hasMedia: Boolean(payload.media),
    mediaKind: payload.media ? payload.media.kind : 'none',
    mediaName: payload.media ? payload.media.name : '',
    originalBytes: payload.media ? payload.media.originalBytes : 0,
    compressedBytes: payload.media ? payload.media.compressedBytes : 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (payload.media) {
    const mediaRef = doc(db, 'devices', payload.deviceKey, 'reports', reportRef.id, 'media', 'primary');
    const mediaDoc: Record<string, unknown> = {
      deviceKey: payload.deviceKey,
      dataUrl: payload.media.dataUrl,
      mimeType: payload.media.mimeType,
      width: payload.media.width,
      height: payload.media.height,
      createdAt: serverTimestamp(),
    };
    if (payload.media.videoDataUrl) {
      mediaDoc.videoDataUrl = payload.media.videoDataUrl;
    }
    if (typeof payload.media.durationSec === 'number' && payload.media.durationSec > 0) {
      mediaDoc.durationSec = payload.media.durationSec;
    }
    batch.set(mediaRef, mediaDoc);
  }

  await batch.commit();
  notifyNewReport(path);
  return path;
}
