import { useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileSearch,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { db, handleFirestoreError } from '../firebase';
import {
  OperationType,
  type DeviceInfo,
  type IncidentReport,
  type PendingOfflineReport,
  type ReportStatus,
} from '../types';
import { useBackHandler } from '../utils/backNavigation';
import { useLang } from '../utils/i18n';
import {
  filterReports,
  formatReportDate,
  STATUS_OPTIONS,
} from '../utils/incident';

interface HistorySectionProps {
  device: DeviceInfo | null;
  reports: IncidentReport[];
  pendingReports: PendingOfflineReport[];
  syncingPending: boolean;
  loading: boolean;
  onReverifyDevice: () => void;
  onSyncPending: () => void;
  onRemovePending: (localId: string) => void;
}

const STATUS_TABS: Array<ReportStatus | 'All'> = ['All', ...STATUS_OPTIONS];

function StatusIndicator({ status }: { status: ReportStatus }) {
  const { t } = useLang();
  const label = t.statusLabels[status];
  if (status === 'Resolved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (status === 'Working') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
        <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (status === 'Under Review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

export function HistorySection({
  device,
  reports,
  pendingReports,
  syncingPending,
  loading,
  onReverifyDevice,
  onSyncPending,
  onRemovePending,
}: HistorySectionProps) {
  const { t } = useLang();
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'All'>('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<IncidentReport | null>(null);
  const [previewData, setPreviewData] = useState<{ url: string; videoUrl?: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useBackHandler(selected !== null, () => {
    setSelected(null);
    setPreviewData(null);
  });

  const isVerified = device?.status === 'verified';
  const filtered = useMemo(
    () => filterReports(reports, statusFilter, search),
    [reports, statusFilter, search]
  );

  async function openDetails(report: IncidentReport) {
    if (!device) return;
    setSelected(report);
    setPreviewData(null);
    if (!report.hasMedia) return;
    setPreviewLoading(true);
    const mediaPath = `devices/${device.deviceKey}/reports/${report.id}/media/primary`;
    try {
      const snap = await getDoc(
        doc(db, 'devices', device.deviceKey, 'reports', report.id, 'media', 'primary')
      );
      if (snap.exists()) {
        const data = snap.data();
        setPreviewData({
          url: String(data.dataUrl || ''),
          videoUrl: data.videoDataUrl ? String(data.videoDataUrl) : undefined,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, mediaPath, device.deviceKey);
    } finally {
      setPreviewLoading(false);
    }
  }

  return (
    <section id="history" aria-labelledby="history-heading" className="space-y-4 animate-fade-up">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1
            id="history-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-blue-900 to-teal-800 bg-clip-text text-transparent"
          >
            {t.historyTitle}
          </h1>
        </div>

        {isVerified && (
          <div className="relative w-full md:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full h-10 pl-9 pr-3 rounded-2xl glass-input text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>
        )}
      </div>

      {pendingReports.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 bg-amber-50 border border-amber-300 rounded-2xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-950 inline-flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                {t.pendingSectionTitle(pendingReports.length)}
              </p>
              <p className="text-xs text-amber-800 mt-0.5">{t.pendingWarning}</p>
            </div>
            <button
              type="button"
              disabled={syncingPending}
              onClick={onSyncPending}
              className="h-9 px-3.5 rounded-lg bg-amber-800 hover:bg-amber-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingPending ? 'animate-spin' : ''}`} />
              {syncingPending ? t.syncing : t.syncNow}
            </button>
          </div>
          <ul className="divide-y divide-amber-200/70">
            {pendingReports.map((item) => (
              <li
                key={item.localId}
                className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono font-semibold text-amber-950 tabular-nums">
                      {item.referenceId}
                    </span>
                    {item.empName && (
                      <>
                        <span aria-hidden="true" className="text-amber-500">·</span>
                        <span className="font-medium text-amber-900">{item.empName}</span>
                      </>
                    )}
                    {item.location && (
                      <>
                        <span aria-hidden="true" className="text-amber-500">·</span>
                        <span className="text-amber-800">{item.location}</span>
                      </>
                    )}
                  </div>
                  {item.description && (
                    <p className="mt-0.5 text-amber-900 line-clamp-1">{item.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium whitespace-nowrap ${
                      item.syncState === 'failed'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-200/80 text-amber-950'
                    }`}
                  >
                    {item.syncState === 'syncing' && <Loader2 className="w-3 h-3 animate-spin" />}
                    {item.syncState === 'syncing'
                      ? t.statusUploading
                      : item.syncState === 'failed'
                        ? t.statusUploadFailed
                        : t.statusPendingOffline}
                  </span>
                  {item.syncState === 'failed' && (
                    <button
                      type="button"
                      onClick={onSyncPending}
                      className="px-2 py-1 rounded-md border border-amber-400 text-amber-950 font-medium hover:bg-amber-100 cursor-pointer"
                    >
                      {t.retry}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemovePending(item.localId)}
                    aria-label={`${t.remove} ${item.referenceId}`}
                    className="p-1.5 rounded-md text-amber-800 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isVerified && (
        <div
          role="tablist"
          aria-label="Filter reports by status"
          className="glass-chip grid grid-cols-5 sm:inline-flex sm:w-auto w-full items-center gap-1 p-1 rounded-2xl"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={t.statusLabels[tab]}
                onClick={() => setStatusFilter(tab)}
                className={`px-1.5 sm:px-3.5 py-2 min-h-[36px] text-[11px] sm:text-xs font-medium rounded-xl transition-all cursor-pointer whitespace-nowrap text-center ${
                  active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="sm:hidden">{t.mobileStatusLabels[tab]}</span>
                <span className="hidden sm:inline">{t.statusLabels[tab]}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="glass-panel rounded-3xl overflow-hidden">
        {!device ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            {t.loadingAllReports}
          </div>
        ) : device.status === 'mismatch' ? (
          <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-slate-900">{t.mismatchTitle}</p>
                <p className="mt-0.5 text-xs text-slate-500">{t.mismatchDesc}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onReverifyDevice}
              className="px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              {t.verifyDeviceBtn}
            </button>
          </div>
        ) : loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            {t.loadingHistory}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-900">
              {reports.length === 0 ? t.emptyHistoryTitle : t.emptyFilteredTitle}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {reports.length === 0 ? t.emptyHistoryDesc : t.emptyFilteredDesc}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/60">
            {filtered.map((report) => (
              <li
                key={report.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 hover:bg-white/45 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {report.referenceId}
                    </span>
                    {(report.empName || report.empId) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-700 font-medium">{report.empName || '—'}</span>
                        {report.empId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{report.empId}</span>
                          </>
                        )}
                      </>
                    )}
                    {report.department && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{report.department}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatReportDate(report.createdAt)}</span>
                  </div>
                  {(report.location || report.machineName) && (
                    <p className="mt-1 text-xs text-slate-500">
                      {report.location && `${t.locShort}: ${report.location}`}
                      {report.location && report.machineName && ' · '}
                      {report.machineName && `${t.machineShort}: ${report.machineName}`}
                    </p>
                  )}
                  {report.description && (
                    <p className="mt-1 text-sm text-slate-700 line-clamp-2">{report.description}</p>
                  )}
                  {report.hasMedia && (
                    <p className="mt-1 text-xs font-medium text-teal-800/80">
                      {report.mediaKind === 'video' ? t.videoAttachedLabel : t.photoAttachedLabel}
                    </p>
                  )}
                </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <StatusIndicator status={report.status} />
                    <button
                      type="button"
                      onClick={() => openDetails(report)}
                      aria-label={`View details for ${report.referenceId}`}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-200 hover:bg-white text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      {t.details}
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </div>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-title"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl p-6 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                  {selected.referenceId}
                </p>
                <h3 id="detail-title" className="mt-1 text-lg font-bold text-slate-900">
                  {selected.empName || t.notProvided}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selected.empId && (
                    <>
                      <span className="font-mono tabular-nums">{selected.empId}</span> ·{' '}
                    </>
                  )}
                  {formatReportDate(selected.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close details"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">{t.currentStatus}</span>
              <StatusIndicator status={selected.status} />
            </div>

            {(selected.department || selected.mobileNo || selected.location || selected.machineName) && (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-3.5">
                {selected.department && (
                  <div>
                    <dt className="text-slate-500">{t.department}</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">{selected.department}</dd>
                  </div>
                )}
                {selected.mobileNo && (
                  <div>
                    <dt className="text-slate-500">{t.mobileNo}</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">{selected.mobileNo}</dd>
                  </div>
                )}
                {selected.location && (
                  <div>
                    <dt className="text-slate-500">{t.location}</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">{selected.location}</dd>
                  </div>
                )}
                {selected.machineName && (
                  <div>
                    <dt className="text-slate-500">{t.machineName}</dt>
                    <dd className="mt-0.5 font-medium text-slate-900">{selected.machineName}</dd>
                  </div>
                )}
              </dl>
            )}

            <p className="mt-4 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
              {selected.description}
            </p>

            {selected.hasMedia && (
              <div className="mt-5">
                {previewLoading ? (
                  <div className="h-44 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-500 gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t.loadingMedia}
                  </div>
                ) : previewData?.videoUrl ? (
                  <video
                    src={previewData.videoUrl}
                    poster={previewData.url || undefined}
                    controls
                    playsInline
                    className="w-full max-h-72 rounded-xl bg-slate-950"
                  />
                ) : previewData?.url ? (
                  <img
                    src={previewData.url}
                    alt={`Evidence for ${selected.referenceId}`}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-72 object-contain rounded-xl bg-slate-100"
                  />
                ) : (
                  <p className="text-xs text-slate-500">{t.previewUnavailable}</p>
                )}
                <p className="mt-2 text-xs font-medium text-slate-500">
                  {selected.mediaName || (selected.mediaKind === 'video' ? t.videoAttachedLabel : t.photoAttachedLabel)}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
