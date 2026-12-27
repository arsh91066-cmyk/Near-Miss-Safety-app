import type { CompressedMedia } from '../types';
import {
  computeTargetVideoBitrate,
  estimateDataUrlBytes,
  fitDimensions,
  REPORT_LIMITS,
  sanitizeFileName,
} from './incident';

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read the selected image.'));
    };
    img.src = url;
  });
}

function captureVideoPoster(
  file: File
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number; durationSec: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    video.onerror = () => {
      cleanup();
      reject(new Error('Could not read the selected video.'));
    };
    video.onloadeddata = () => {
      const targetTime = video.duration > 0.5 ? 0.25 : 0;
      video.currentTime = targetTime;
    };
    video.onseeked = () => {
      const dims = fitDimensions(video.videoWidth || 640, video.videoHeight || 360, 960);
      const canvas = document.createElement('canvas');
      canvas.width = dims.width;
      canvas.height = dims.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        cleanup();
        reject(new Error('Canvas compression unavailable.'));
        return;
      }
      ctx.drawImage(video, 0, 0, dims.width, dims.height);
      const durationSec = Number.isFinite(video.duration) ? Math.max(0, Math.round(video.duration * 10) / 10) : 0;
      cleanup();
      resolve({ canvas, width: dims.width, height: dims.height, durationSec });
    };
    video.src = url;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not encode compressed video.'));
    reader.readAsDataURL(blob);
  });
}

function pickVideoMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore unsupported query
    }
  }
  return null;
}

async function transcodeCompactVideo(file: File, durationSec: number): Promise<string | undefined> {
  const mimeType = pickVideoMimeType();
  if (!mimeType || typeof HTMLCanvasElement === 'undefined') return undefined;

  return new Promise<string | undefined>((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let finished = false;
    let rafId = 0;
    let stopTimer = 0;
    let safetyTimer = 0;
    let recorder: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    const chunks: BlobPart[] = [];

    const finish = (result: string | undefined) => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stopTimer) window.clearTimeout(stopTimer);
      if (safetyTimer) window.clearTimeout(safetyTimer);
      try {
        video.pause();
      } catch {
        // ignore
      }
      stream?.getTracks().forEach((t) => t.stop());
      URL.revokeObjectURL(url);
      resolve(result);
    };

    // Guard against stalled decoders on older mobile browsers.
    safetyTimer = window.setTimeout(() => finish(undefined), 14_000);

    video.onerror = () => finish(undefined);

    video.onloadedmetadata = () => {
      const dims = fitDimensions(video.videoWidth || 640, video.videoHeight || 360, 640);
      // Even dimensions keep video encoders sharp and compatible.
      const width = Math.max(2, dims.width - (dims.width % 2));
      const height = Math.max(2, dims.height - (dims.height % 2));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof canvas.captureStream !== 'function') {
        finish(undefined);
        return;
      }

      const clipSeconds = Math.max(
        1,
        Math.min(durationSec || video.duration || REPORT_LIMITS.maxVideoClipSeconds, REPORT_LIMITS.maxVideoClipSeconds)
      );
      const bitrate = computeTargetVideoBitrate(clipSeconds, 320_000);

      try {
        stream = canvas.captureStream(15);
        recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: bitrate,
        });
      } catch {
        finish(undefined);
        return;
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => finish(undefined);
      recorder.onstop = async () => {
        try {
          if (chunks.length === 0) {
            finish(undefined);
            return;
          }
          const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
          if (blob.size <= 0) {
            finish(undefined);
            return;
          }
          const dataUrl = await blobToDataUrl(blob);
          const validPrefix =
            dataUrl.startsWith('data:video/webm;') || dataUrl.startsWith('data:video/mp4;');
          if (!validPrefix || dataUrl.length > REPORT_LIMITS.maxVideoDataUrlLength) {
            finish(undefined);
            return;
          }
          finish(dataUrl);
        } catch {
          finish(undefined);
        }
      };

      const drawFrame = () => {
        if (finished) return;
        ctx.drawImage(video, 0, 0, width, height);
        if (!video.ended && video.currentTime < clipSeconds) {
          rafId = requestAnimationFrame(drawFrame);
        } else if (recorder && recorder.state === 'recording') {
          recorder.stop();
        }
      };

      video.onended = () => {
        if (recorder && recorder.state === 'recording') recorder.stop();
      };

      video.play().then(() => {
        if (!recorder || finished) return;
        recorder.start(250);
        drawFrame();
        stopTimer = window.setTimeout(() => {
          if (recorder && recorder.state === 'recording') recorder.stop();
        }, clipSeconds * 1000 + 250);
      }).catch(() => finish(undefined));
    };

    video.src = url;
  });
}

function encodeCanvasUnderLimit(
  canvas: HTMLCanvasElement,
  maxLength: number = REPORT_LIMITS.maxDataUrlLength
): { dataUrl: string; mimeType: 'image/webp' | 'image/jpeg' } {
  const mimeCandidates: Array<'image/webp' | 'image/jpeg'> = ['image/webp', 'image/jpeg'];
  const qualitySteps = [0.86, 0.78, 0.7, 0.6, 0.5];

  for (const mime of mimeCandidates) {
    for (const q of qualitySteps) {
      const url = canvas.toDataURL(mime, q);
      if (url.startsWith(`data:${mime};base64,`) && url.length <= maxLength) {
        return { dataUrl: url, mimeType: mime };
      }
    }
  }
  const small = document.createElement('canvas');
  const dims = fitDimensions(canvas.width, canvas.height, 720);
  small.width = dims.width;
  small.height = dims.height;
  small.getContext('2d')?.drawImage(canvas, 0, 0, dims.width, dims.height);
  return { dataUrl: small.toDataURL('image/jpeg', 0.62), mimeType: 'image/jpeg' };
}

export async function compressMediaFile(file: File): Promise<CompressedMedia> {
  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');

  if (!isImage && !isVideo) {
    throw new Error('Please choose a photo or video file.');
  }
  if (isVideo && file.size > REPORT_LIMITS.maxVideoBytes) {
    throw new Error('Video is too large. Please keep clips under 40 MB.');
  }

  if (isImage) {
    const img = await loadImage(file);
    const dims = fitDimensions(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image compression is not supported in this browser.');
    ctx.drawImage(img, 0, 0, dims.width, dims.height);
    const encoded = encodeCanvasUnderLimit(canvas, REPORT_LIMITS.maxDataUrlLength);
    return {
      kind: 'image',
      name: sanitizeFileName(file.name),
      dataUrl: encoded.dataUrl,
      mimeType: encoded.mimeType,
      width: dims.width,
      height: dims.height,
      originalBytes: file.size,
      compressedBytes: estimateDataUrlBytes(encoded.dataUrl),
    };
  }

  const poster = await captureVideoPoster(file);
  const videoDataUrl = await transcodeCompactVideo(file, poster.durationSec);
  const posterEncoded = encodeCanvasUnderLimit(
    poster.canvas,
    videoDataUrl ? REPORT_LIMITS.maxPosterDataUrlLength : REPORT_LIMITS.maxDataUrlLength
  );
  const totalBytes =
    estimateDataUrlBytes(posterEncoded.dataUrl) +
    (videoDataUrl ? estimateDataUrlBytes(videoDataUrl) : 0);

  return {
    kind: 'video',
    name: sanitizeFileName(file.name),
    dataUrl: posterEncoded.dataUrl,
    videoDataUrl,
    durationSec: poster.durationSec,
    mimeType: posterEncoded.mimeType,
    width: poster.width,
    height: poster.height,
    originalBytes: file.size,
    compressedBytes: totalBytes,
  };
}
