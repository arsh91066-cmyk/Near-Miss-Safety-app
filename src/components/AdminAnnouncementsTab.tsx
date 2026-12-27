import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  Loader2,
  Megaphone,
  Pin,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError } from '../firebase';
import { OperationType, type AnnouncementItem, type CompressedMedia } from '../types';
import { computeAnnouncementExpiresAt, getAnnouncementDaysLeft } from '../utils/adminPin';
import { compressMediaFile } from '../utils/compress';
import { useLang } from '../utils/i18n';
import { formatReportDate } from '../utils/incident';

interface AdminAnnouncementsTabProps {
  announcements: AnnouncementItem[];
  purgedCount?: number;
}

interface MediaEntry {
  url: string;
  videoUrl?: string;
}

export function AdminAnnouncementsTab({
  announcements,
  purgedCount = 0,
}: AdminAnnouncementsTabProps) {
  const { t } = useLang();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [pinned, setPinned] = useState(false);
  const [media, setMedia] = useState<CompressedMedia | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [mediaMap, setMediaMap] = useState<Record<string, MediaEntry>>({});
  const fetchedRef = useRef<Set<string>>(new Set());
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    announcements
      .filter((a) => a.hasMedia && !fetchedRef.current.has(a.id))
      .slice(0, 25)
      .forEach((a) => {
        fetchedRef.current.add(a.id);
        getDoc(doc(db, 'announcements', a.id, 'media', 'primary'))
          .then((snap) => {
            if (snap.exists()) {
              const md = snap.data();
              const url = String(md.dataUrl || '');
              const videoUrl = md.videoDataUrl ? String(md.videoDataUrl) : undefined;
              if (url) {
                setMediaMap((prev) => ({ ...prev, [a.id]: { url, videoUrl } }));
              }
            }
          })
          .catch(() => {
            fetchedRef.current.delete(a.id);
          });
      });
  }, [announcements]);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setSuccessMsg('');
    setCompressing(true);
    try {
      const compressed = await compressMediaFile(file);
      setMedia(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process media file.');
    } finally {
      setCompressing(false);
    }
  }

  async function handlePost(e: FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    if (
      cleanTitle.length < 2 ||
      cleanTitle.length > 120 ||
      cleanMessage.length < 2 ||
      cleanMessage.length > 2000
    ) {
      setErrorMsg(t.annFormError);
      return;
    }

    setPosting(true);
    setErrorMsg('');
    setSuccessMsg('');

    const annRef = doc(collection(db, 'announcements'));
    try {
      const batch = writeBatch(db);
      batch.set(annRef, {
        title: cleanTitle,
        message: cleanMessage,
        authorLabel: 'Admin Team',
        pinned,
        hasMedia: Boolean(media),
        mediaKind: media ? media.kind : 'none',
        mediaName: media ? media.name.slice(0, 120) : '',
        originalBytes: media ? media.originalBytes : 0,
        compressedBytes: media ? media.compressedBytes : 0,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(computeAnnouncementExpiresAt()),
      });

      if (media) {
        const mediaPayload: Record<string, unknown> = {
          dataUrl: media.dataUrl,
          mimeType: media.mimeType,
          width: media.width,
          height: media.height,
          createdAt: serverTimestamp(),
        };
        if (media.videoDataUrl) {
          mediaPayload.videoDataUrl = media.videoDataUrl;
        }
        if (typeof media.durationSec === 'number') {
          mediaPayload.durationSec = Math.min(60, Math.max(0, media.durationSec));
        }
        batch.set(doc(db, 'announcements', annRef.id, 'media', 'primary'), mediaPayload);
      }

      await batch.commit();
      setTitle('');
      setMessage('');
      setPinned(false);
      setMedia(null);
      setSuccessMsg(t.annPostedOk);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.CREATE, `announcements/${annRef.id}`);
      }
      setErrorMsg('Could not post announcement. Please try again.');
    } finally {
      setPosting(false);
    }
  }

  async function handleTogglePin(item: AnnouncementItem) {
    setBusyId(item.id);
    setErrorMsg('');
    try {
      await updateDoc(doc(db, 'announcements', item.id), {
        pinned: !item.pinned,
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.UPDATE, `announcements/${item.id}`);
      }
      setErrorMsg('Could not update pin state.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: AnnouncementItem) {
    setBusyId(item.id);
    setErrorMsg('');
    try {
      const batch = writeBatch(db);
      if (item.hasMedia) {
        batch.delete(doc(db, 'announcements', item.id, 'media', 'primary'));
      }
      batch.delete(doc(db, 'announcements', item.id));
      await batch.commit();
      setConfirmDeleteId(null);
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.DELETE, `announcements/${item.id}`);
      }
      setErrorMsg('Could not delete announcement.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handlePost}
        noValidate
        className="bg-white/95 border border-sky-200/70 rounded-2xl p-5 space-y-4 shadow-[0_12px_32px_-22px_rgba(14,116,144,0.28)]"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">{t.annCreateTitle}</h3>
          </div>
          <p className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
            <Clock className="w-3 h-3 text-teal-600 shrink-0" aria-hidden="true" />
            {t.annAutoDeleteNote}
          </p>
        </div>

        {purgedCount > 0 && (
          <div
            role="status"
            className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 inline-flex items-center gap-1.5 w-full"
          >
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {t.annPurgedNotice(purgedCount)}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label htmlFor="ann-title" className="block text-xs font-medium text-slate-700 mb-1">
              {t.annTitleLabel}
            </label>
            <input
              id="ann-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.annTitlePh}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50/70 focus:outline-none focus:bg-white focus:border-teal-600"
            />
          </div>

          <div>
            <label htmlFor="ann-message" className="block text-xs font-medium text-slate-700 mb-1">
              {t.annMessageLabel}
            </label>
            <textarea
              id="ann-message"
              rows={3}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t.annMessagePh}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50/70 focus:outline-none focus:bg-white focus:border-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*,video/*"
                capture="environment"
                className="hidden"
                onChange={handleFileSelect}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={handleFileSelect}
              />
              <button
                type="button"
                disabled={compressing || posting}
                onClick={() => cameraInputRef.current?.click()}
                className="h-9 px-3 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-100 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                {t.camera}
              </button>
              <button
                type="button"
                disabled={compressing || posting}
                onClick={() => galleryInputRef.current?.click()}
                className="h-9 px-3 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-100 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                {t.gallery}
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
              />
              {t.annPinLabel}
            </label>
          </div>

          {compressing && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs text-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
              {t.compressing}
            </div>
          )}

          {media && !compressing && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="relative w-16 h-14 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                <img
                  src={media.dataUrl}
                  alt={media.name}
                  className="w-full h-full object-cover"
                />
                {media.kind === 'video' && (
                  <span className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                    <Play className="w-4 h-4 text-white fill-white" aria-hidden="true" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-900 truncate">{media.name}</p>
                <p className="mt-0.5 text-[11px] text-emerald-700 font-medium">
                  {media.kind === 'video'
                    ? media.videoDataUrl
                      ? t.videoClipSaved
                      : t.videoFrameSaved
                    : t.photoAttachedLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMedia(null)}
                aria-label="Remove attachment"
                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
            {errorMsg}
          </p>
        )}
        {successMsg && (
          <p
            role="status"
            className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl inline-flex items-center gap-1.5 w-full"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {successMsg}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={posting || compressing}
            className="h-10 px-5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-60 inline-flex items-center gap-2"
          >
            {posting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {posting ? t.annPosting : t.annPostBtn}
          </button>
        </div>
      </form>

      <div className="bg-white/95 border border-slate-200 rounded-2xl overflow-hidden">
        {announcements.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">{t.annPostedEmpty}</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {announcements.map((item) => {
              const entry = mediaMap[item.id];
              const isBusy = busyId === item.id;
              const isConfirming = confirmDeleteId === item.id;
              return (
                <li key={item.id} className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 justify-between">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {item.hasMedia && (
                      <div className="relative w-20 h-16 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                        {entry?.url ? (
                          <img
                            src={entry.url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                            …
                          </span>
                        )}
                        {item.mediaKind === 'video' && (
                          <span className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                            <Play className="w-4 h-4 text-white fill-white" aria-hidden="true" />
                          </span>
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-100 text-blue-800">
                            <Pin className="w-2.5 h-2.5" aria-hidden="true" />
                            {t.annPinnedBadge}
                          </span>
                        )}
                        <h4 className="text-sm font-bold text-slate-900 break-words">{item.title}</h4>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 whitespace-pre-wrap break-words">
                        {item.message}
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                        {formatReportDate(item.createdAt)}
                        {(() => {
                          const daysLeft = getAnnouncementDaysLeft(item);
                          if (daysLeft === null || daysLeft <= 0) return null;
                          return <> · {t.annDaysLeft(daysLeft)}</>;
                        })()}
                        {item.hasMedia && (
                          <>
                            {' '}· {item.mediaKind === 'video' ? t.videoAttachedLabel : t.photoAttachedLabel}
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTogglePin(item)}
                      aria-label={item.pinned ? 'Unpin post' : 'Pin post'}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                        item.pinned
                          ? 'border-sky-300 bg-sky-50 text-blue-800'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(item)}
                          className="h-8 px-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer"
                        >
                          {t.deleteBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                        >
                          {t.cancelBtn}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-600 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
