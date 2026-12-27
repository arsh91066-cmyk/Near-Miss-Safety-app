import { useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Bell, BellRing, Check, CheckCheck, Megaphone, Pin, Play, Volume2, VolumeX, X } from 'lucide-react';
import { db } from '../firebase';
import type { AnnouncementItem } from '../types';
import { getAnnouncementDaysLeft } from '../utils/adminPin';
import { useBackHandler } from '../utils/backNavigation';
import { useLang } from '../utils/i18n';
import { formatReportDate } from '../utils/incident';

interface AnnouncementsViewProps {
  announcements: AnnouncementItem[];
  readIds: Set<string>;
  unreadCount: number;
  notificationPermission: NotificationPermission | 'unsupported';
  soundEnabled: boolean;
  onEnableNotifications: () => void;
  onToggleSound: () => void;
  onTestSound: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}

interface MediaEntry {
  url: string;
  videoUrl?: string;
}

export function AnnouncementsView({
  announcements,
  readIds,
  unreadCount,
  notificationPermission,
  soundEnabled,
  onEnableNotifications,
  onToggleSound,
  onTestSound,
  onMarkRead,
  onMarkAllRead,
}: AnnouncementsViewProps) {
  const { t } = useLang();
  const [mediaMap, setMediaMap] = useState<Record<string, MediaEntry>>({});
  const fetchedRef = useRef<Set<string>>(new Set());
  const [lightbox, setLightbox] = useState<{ item: AnnouncementItem; media: MediaEntry } | null>(null);

  useBackHandler(lightbox !== null, () => setLightbox(null));

  useEffect(() => {
    announcements
      .filter((a) => a.hasMedia && !fetchedRef.current.has(a.id))
      .slice(0, 20)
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

  return (
    <section aria-labelledby="announcements-heading" className="space-y-5 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1
              id="announcements-heading"
              className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-blue-900 to-teal-800 bg-clip-text text-transparent"
            >
              {t.annTitle}
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gradient-to-r from-orange-500 to-rose-500 text-white tabular-nums shadow-xs">
                {t.annUnreadBadge(unreadCount)}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">{t.annSubtitle}</p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="h-10 px-4 rounded-xl border border-teal-200 bg-gradient-to-r from-sky-50 to-teal-50 hover:from-sky-100 hover:to-teal-100 text-teal-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <CheckCheck className="w-4 h-4" aria-hidden="true" />
            {t.annMarkAllRead}
          </button>
        )}
      </div>

      <div className="glass-card rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/15 to-teal-500/20 text-teal-700 flex items-center justify-center shrink-0">
            {notificationPermission === 'granted' ? (
              <BellRing className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Bell className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-slate-900">
              {t.annAlertStripTitle}
            </p>
            <p className="text-[11px] sm:text-xs text-slate-600">
              {notificationPermission === 'denied' ? t.annAlertBlockedHint : t.annAlertStripDesc}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={onEnableNotifications}
              className="h-9 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              {t.annAlertEnableBtn}
            </button>
          )}
          {notificationPermission === 'granted' && (
            <span className="h-9 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              {t.annAlertEnabledBadge}
            </span>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              soundEnabled
                ? 'bg-white/85 border-teal-200 text-teal-800 hover:bg-white'
                : 'bg-slate-100/80 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {soundEnabled ? t.annAlertSoundOn : t.annAlertSoundOff}
          </button>
          {soundEnabled && (
            <button
              type="button"
              onClick={onTestSound}
              className="h-9 px-3 rounded-xl border border-slate-200/90 bg-white/70 hover:bg-white text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {t.annAlertTestSoundBtn}
            </button>
          )}
        </div>
      </div>

      {announcements.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center">
          <Megaphone className="w-9 h-9 text-teal-600 mx-auto" aria-hidden="true" />
          <p className="mt-3 text-base font-semibold text-slate-900">{t.annEmptyTitle}</p>
          <p className="mt-1 text-xs text-slate-500">{t.annEmptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((item) => {
            const isRead = readIds.has(item.id);
            const media = mediaMap[item.id];
            return (
              <article
                key={item.id}
                onClick={() => {
                  if (!isRead) onMarkRead(item.id);
                }}
                className={`glass-panel rounded-3xl overflow-hidden transition-all ${
                  isRead ? '' : 'ring-1 ring-teal-400/60'
                }`}
              >
                {!isRead && <div className="h-[3px] w-full brand-accent-bar" aria-hidden="true" />}
                <div className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        {item.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-blue-800">
                            <Pin className="w-3 h-3" aria-hidden="true" />
                            {t.annPinnedBadge}
                          </span>
                        )}
                        {!isRead && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gradient-to-r from-orange-500 to-rose-500 text-white">
                            {t.annNewBadge}
                          </span>
                        )}
                        <span className="text-xs text-slate-500">
                          {item.authorLabel} · {formatReportDate(item.createdAt)}
                        </span>
                        {(() => {
                          const daysLeft = getAnnouncementDaysLeft(item);
                          if (daysLeft === null || daysLeft <= 0) return null;
                          return (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 tabular-nums">
                              {t.annDaysLeft(daysLeft)}
                            </span>
                          );
                        })()}
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 leading-snug">{item.title}</h2>
                    </div>

                    {!isRead && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkRead(item.id);
                        }}
                        className="h-8 px-2.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        {t.annTapToRead}
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {item.message}
                  </p>

                  {item.hasMedia && (
                    <div className="pt-1">
                      {media?.videoUrl ? (
                        <video
                          src={media.videoUrl}
                          poster={media.url || undefined}
                          controls
                          playsInline
                          className="w-full max-h-[380px] rounded-xl bg-slate-950"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isRead) onMarkRead(item.id);
                          }}
                        />
                      ) : media?.url ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isRead) onMarkRead(item.id);
                            setLightbox({ item, media });
                          }}
                          className="relative block w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200 cursor-pointer"
                        >
                          <img
                            src={media.url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full max-h-[360px] object-contain"
                          />
                          {item.mediaKind === 'video' && (
                            <span className="absolute inset-0 bg-slate-950/30 flex items-center justify-center">
                              <Play className="w-8 h-8 text-white fill-white" aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      ) : (
                        <div className="h-36 rounded-xl bg-slate-100 animate-pulse" />
                      )}
                      {item.hasMedia && (
                        <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                          {item.mediaKind === 'video' ? t.videoAttachedLabel : t.photoAttachedLabel}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.item.title}
          className="fixed inset-0 z-[70] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="max-w-3xl w-full bg-white rounded-2xl p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3 gap-3">
              <p className="text-sm font-semibold text-slate-900 truncate">{lightbox.item.title}</p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close preview"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightbox.media.url}
              alt={lightbox.item.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[72vh] object-contain rounded-xl bg-slate-100"
            />
          </div>
        </div>
      )}
    </section>
  );
}
