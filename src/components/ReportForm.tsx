import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BadgeInfo,
  Building2,
  Camera,
  CheckCircle2,
  Cog,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Phone,
  Play,
  Send,
  Trash2,
  User,
  WifiOff,
} from 'lucide-react';
import { handleFirestoreError } from '../firebase';
import {
  OperationType,
  type CompressedMedia,
  type DeviceInfo,
  type PendingOfflineReport,
} from '../types';
import { compressMediaFile } from '../utils/compress';
import { useLang } from '../utils/i18n';
import {
  generateReferenceId,
  hasAnyReportContent,
  REPORT_LIMITS,
  validateIncidentForm,
  type FormErrors,
} from '../utils/incident';
import { isNetworkError, savePendingReport } from '../utils/offlineQueue';
import { commitIncidentReport } from '../utils/submitReport';

interface ReportFormProps {
  device: DeviceInfo | null;
  counts?: { total: number; open: number; resolved: number };
  onSubmitted: (refId: string) => void;
  onQueuedOffline: (refId: string) => void;
  onJumpToHistory: () => void;
}

interface Receipt {
  referenceId: string;
  empName: string;
  empId: string;
  deviceLabel: string;
  mediaSummary: string;
  offline: boolean;
}

export function ReportForm({
  device,
  counts,
  onSubmitted,
  onQueuedOffline,
  onJumpToHistory,
}: ReportFormProps) {
  const { t } = useLang();
  const [empName, setEmpName] = useState('');
  const [empId, setEmpId] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [location, setLocation] = useState('');
  const [machineName, setMachineName] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [media, setMedia] = useState<CompressedMedia | null>(null);
  const [mediaError, setMediaError] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  function localizedError(key: keyof FormErrors): string | undefined {
    if (!errors[key]) return undefined;
    if (key === 'mobileNo') return t.invalidMobile;
    if (key === 'empId') return t.invalidEmpId;
    if (key === 'description') return t.descLengthError;
    const labels: Record<keyof FormErrors, string> = {
      empName: t.empName,
      empId: t.empId,
      department: t.department,
      mobileNo: t.mobileNo,
      location: t.location,
      machineName: t.machineName,
      description: t.description,
    };
    return t.fieldError(labels[key]);
  }

  function resetForm() {
    setEmpName('');
    setEmpId('');
    setDepartment('');
    setMobileNo('');
    setLocation('');
    setMachineName('');
    setDescription('');
    setUserEmail('');
    setMedia(null);
    setErrors({});
  }

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setMediaError('');
    setSubmitError('');
    setCompressing(true);
    try {
      const result = await compressMediaFile(file);
      setMedia(result);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to process media.');
    } finally {
      setCompressing(false);
      if (cameraRef.current) cameraRef.current.value = '';
      if (galleryRef.current) galleryRef.current.value = '';
    }
  }

  async function queueLocally(referenceId: string, activeDevice: DeviceInfo, mediaSummary: string) {
    const pending: PendingOfflineReport = {
      localId: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      deviceKey: activeDevice.deviceKey,
      deviceLabel: activeDevice.label,
      fingerprintHash: activeDevice.fingerprintHash,
      referenceId,
      empName: empName.trim(),
      empId: empId.trim(),
      department: department.trim(),
      mobileNo: mobileNo.trim(),
      location: location.trim(),
      machineName: machineName.trim(),
      description: description.trim(),
      userEmail: userEmail.trim(),
      media,
      queuedAt: Date.now(),
      syncState: 'pending',
    };
    await savePendingReport(pending);
    setReceipt({
      referenceId,
      empName: pending.empName,
      empId: pending.empId,
      deviceLabel: `${activeDevice.label} · ${activeDevice.shortKey}`,
      mediaSummary,
      offline: true,
    });
    resetForm();
    onQueuedOffline(referenceId);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError('');

    const values = {
      empName,
      empId,
      department,
      mobileNo,
      location,
      machineName,
      description,
    };

    const nextErrors = validateIncidentForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!hasAnyReportContent(values, Boolean(media))) {
      setSubmitError(t.emptyReportError);
      return;
    }

    if (!device) {
      setSubmitError(t.verifyBeforeSubmit);
      return;
    }

    if (userEmail.trim() && !/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(userEmail.trim())) {
      setSubmitError('Email sahi nahi hai / Invalid email');
      return;
    }

    setSubmitting(true);
    const referenceId = generateReferenceId();
    const mediaSummary = media
      ? media.kind === 'video'
        ? t.videoAttachedLabel
        : t.photoAttachedLabel
      : t.noMedia;

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await queueLocally(referenceId, device, mediaSummary);
        return;
      }

      await commitIncidentReport({
        deviceKey: device.deviceKey,
        deviceLabel: device.label,
        fingerprintHash: device.fingerprintHash,
        referenceId,
        empName,
        empId,
        department,
        mobileNo,
        location,
        machineName,
        description,
        userEmail,
        media,
      });

      setReceipt({
        referenceId,
        empName: empName.trim(),
        empId: empId.trim(),
        deviceLabel: `${device.label} · ${device.shortKey}`,
        mediaSummary,
        offline: false,
      });
      resetForm();
      onSubmitted(referenceId);
    } catch (err) {
      if (isNetworkError(err)) {
        await queueLocally(referenceId, device, mediaSummary);
        return;
      }
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, `devices/${device.deviceKey}/reports`, device.deviceKey);
      }
      setSubmitError(t.submitErrorGeneric);
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`bento-tile max-w-2xl mx-auto rounded-3xl p-6 sm:p-8 animate-fade-up ${
          receipt.offline ? 'ring-1 ring-amber-300/80' : 'ring-1 ring-emerald-300/70'
        }`}
      >
        <div
          className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm ${
            receipt.offline
              ? 'bg-gradient-to-br from-amber-100 to-orange-100 text-amber-700'
              : 'bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-700'
          }`}
        >
          {receipt.offline ? (
            <WifiOff className="w-6 h-6" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          )}
        </div>
        <h2 className="mt-4 text-2xl font-bold text-slate-900">
          {receipt.offline ? t.receiptOfflineTitle : t.receiptTitle}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
          {receipt.offline ? t.receiptOfflineSubtitle : t.receiptSubtitle}
        </p>

        {receipt.offline && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-900 leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span>{t.receiptOfflineWarning}</span>
          </div>
        )}

        <dl className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-slate-900/10 text-sm">
          <div>
            <dt className="text-xs text-slate-500">{t.refId}</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
              {receipt.referenceId}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t.employee}</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {receipt.empName || receipt.empId ? (
                <>
                  {receipt.empName || '—'}
                  {receipt.empId && (
                    <>
                      {' '}
                      <span className="text-slate-400">·</span>{' '}
                      <span className="font-mono text-xs tabular-nums">{receipt.empId}</span>
                    </>
                  )}
                </>
              ) : (
                <span className="text-slate-500">{t.notProvided}</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t.media}</dt>
            <dd className="mt-0.5 text-xs font-medium text-slate-700">{receipt.mediaSummary}</dd>
          </div>
        </dl>

        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setReceipt(null)}
            className="px-5 py-2.5 min-h-[44px] rounded-2xl bg-gradient-to-r from-blue-600 via-teal-600 to-emerald-600 hover:from-blue-700 hover:to-emerald-700 text-white text-sm font-semibold shadow-sm transition-all cursor-pointer"
          >
            {t.submitAnother}
          </button>
          <button
            type="button"
            onClick={() => {
              setReceipt(null);
              onJumpToHistory();
            }}
            className="px-5 py-2.5 min-h-[44px] rounded-2xl bg-white/75 hover:bg-white border border-white/90 text-slate-900 text-sm font-medium transition-colors cursor-pointer"
          >
            {t.viewHistory}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5 animate-fade-up">
      {/* Open typographic header floating directly on the gradient canvas (no card box, no colored top stripe) */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 px-1">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {t.formTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t.formSubtitle}</p>
        </div>
        {device && counts && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 tabular-nums shrink-0">
            <span>
              <strong className="font-semibold text-slate-900">{counts.total}</strong> {t.statTotal}
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span>
              <strong className="font-semibold text-orange-700">{counts.open}</strong> {t.statOpen}
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span>
              <strong className="font-semibold text-emerald-700">{counts.resolved}</strong> {t.statResolved}
            </span>
          </div>
        )}
      </div>

      {/* Multi-tile glass Bento workspace — breaks away from vertical Google Form sheets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
        {/* Tile A: Primary Incident Composer + Tactile Evidence Dropzone */}
        <div className="lg:col-span-7 bento-tile rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2.5 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="description" className="text-sm font-semibold text-slate-900">
                {t.description}
              </label>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {description.length}/{REPORT_LIMITS.descMax}
              </span>
            </div>

            <textarea
              id="description"
              rows={6}
              maxLength={REPORT_LIMITS.descMax}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) setErrors((prev) => ({ ...prev, description: undefined }));
              }}
              placeholder={t.descriptionPh}
              aria-invalid={Boolean(errors.description)}
              className="flex-1 w-full min-h-[168px] sm:min-h-[196px] p-4 rounded-2xl bg-white/55 hover:bg-white/70 focus:bg-white/85 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/35 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-500 resize-y transition-colors border border-white/80"
            />
            {errors.description && (
              <p className="text-xs text-red-700 font-medium">{localizedError('description')}</p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">{t.mediaUpload}</span>
              <span>{t.optionalTag}</span>
            </div>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
              aria-label="Capture photo with camera"
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
              aria-label="Upload photo or video from gallery"
            />

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={compressing}
                onClick={() => cameraRef.current?.click()}
                className="group min-h-[82px] px-4 py-3.5 rounded-2xl bg-gradient-to-br from-sky-100/70 via-white/65 to-blue-50/75 hover:from-sky-100 hover:to-white active:scale-[0.99] text-left flex flex-col justify-between gap-2 transition-all cursor-pointer disabled:opacity-60 border border-white/85 shadow-[0_8px_22px_-16px_rgba(37,99,235,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                <span className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center text-blue-700 shadow-xs">
                  <Camera className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                  {t.camera}
                </span>
              </button>

              <button
                type="button"
                disabled={compressing}
                onClick={() => galleryRef.current?.click()}
                className="group min-h-[82px] px-4 py-3.5 rounded-2xl bg-gradient-to-br from-teal-100/70 via-white/65 to-emerald-50/75 hover:from-teal-100 hover:to-white active:scale-[0.99] text-left flex flex-col justify-between gap-2 transition-all cursor-pointer disabled:opacity-60 border border-white/85 shadow-[0_8px_22px_-16px_rgba(13,148,136,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
              >
                <span className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center text-teal-700 shadow-xs">
                  <ImageIcon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
                  {t.gallery}
                </span>
              </button>
            </div>

            {compressing && (
              <p className="text-xs text-slate-700 inline-flex items-center gap-1.5 pt-0.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" aria-hidden="true" />
                {t.compressing}
              </p>
            )}

            {mediaError && <p className="text-xs text-red-700 font-medium">{mediaError}</p>}

            {media && !compressing && (
              <div className="rounded-2xl bg-white/75 border border-white/90 p-2.5 flex items-center gap-3">
                <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                  <img
                    src={media.dataUrl}
                    alt={`Preview of ${media.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {media.kind === 'video' && (
                    <span className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                      <Play className="w-4 h-4 text-white fill-white" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-slate-900 truncate">{media.name}</p>
                  <p className="mt-0.5 text-emerald-700 font-medium">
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
                  aria-label={`Remove ${media.name}`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-50/80 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Sleek Inspector-style hairline-divided glass rows (no spreadsheet grid boxes) */}
        <div className="lg:col-span-5 flex flex-col gap-4 lg:gap-5">
          {/* Tile B: Area & Machine */}
          <div className="bento-tile rounded-3xl overflow-hidden">
            <div className="px-5 pt-4 pb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">{t.secLocation}</h2>
              <span className="text-xs text-slate-500">{t.optionalTag}</span>
            </div>

            <div className="divide-y divide-slate-900/6">
              <div className="bento-row px-5 py-3 flex items-center gap-3">
                <MapPin className="bento-icon w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="location" className="block text-[11px] font-medium text-slate-600">
                    {t.location}
                  </label>
                  <input
                    id="location"
                    type="text"
                    maxLength={REPORT_LIMITS.locationMax}
                    value={location}
                    onChange={(e) => {
                      setLocation(e.target.value);
                      if (errors.location) setErrors((prev) => ({ ...prev, location: undefined }));
                    }}
                    placeholder={t.locationPh}
                    aria-invalid={Boolean(errors.location)}
                    className="bento-input w-full mt-0.5 text-sm font-medium"
                  />
                  {errors.location && (
                    <p className="mt-1 text-xs text-red-700">{localizedError('location')}</p>
                  )}
                </div>
              </div>

              <div className="bento-row px-5 py-3 flex items-center gap-3">
                <Cog className="bento-icon w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="machineName" className="block text-[11px] font-medium text-slate-600">
                    {t.machineName}
                  </label>
                  <input
                    id="machineName"
                    type="text"
                    maxLength={REPORT_LIMITS.machineNameMax}
                    value={machineName}
                    onChange={(e) => {
                      setMachineName(e.target.value);
                      if (errors.machineName) setErrors((prev) => ({ ...prev, machineName: undefined }));
                    }}
                    placeholder={t.machineNamePh}
                    aria-invalid={Boolean(errors.machineName)}
                    className="bento-input w-full mt-0.5 text-sm font-medium"
                  />
                  {errors.machineName && (
                    <p className="mt-1 text-xs text-red-700">{localizedError('machineName')}</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Tile C: Employee Details */}
          <div className="bento-tile rounded-3xl overflow-hidden flex-1 flex flex-col">
            <div className="px-5 pt-4 pb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">{t.secIdentity}</h2>
              <span className="text-xs text-slate-500">{t.optionalTag}</span>
            </div>

            <div className="divide-y divide-slate-900/6 flex-1 flex flex-col justify-between">
              <div className="bento-row px-5 py-3 flex items-center gap-3">
                <User className="bento-icon w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="empName" className="block text-[11px] font-medium text-slate-600">
                    {t.empName}
                  </label>
                  <input
                    id="empName"
                    type="text"
                    autoComplete="name"
                    maxLength={REPORT_LIMITS.empNameMax}
                    value={empName}
                    onChange={(e) => {
                      setEmpName(e.target.value);
                      if (errors.empName) setErrors((prev) => ({ ...prev, empName: undefined }));
                    }}
                    placeholder={t.empNamePh}
                    aria-invalid={Boolean(errors.empName)}
                    className="bento-input w-full mt-0.5 text-sm font-medium"
                  />
                  {errors.empName && (
                    <p className="mt-1 text-xs text-red-700">{localizedError('empName')}</p>
                  )}
                </div>
              </div>

              <div className="bento-row px-5 py-3 flex items-center gap-3">
                <BadgeInfo className="bento-icon w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="empId" className="block text-[11px] font-medium text-slate-600">
                    {t.empId}
                  </label>
                  <input
                    id="empId"
                    type="text"
                    maxLength={REPORT_LIMITS.empIdMax}
                    value={empId}
                    onChange={(e) => {
                      setEmpId(e.target.value);
                      if (errors.empId) setErrors((prev) => ({ ...prev, empId: undefined }));
                    }}
                    placeholder={t.empIdPh}
                    aria-invalid={Boolean(errors.empId)}
                    className="bento-input w-full mt-0.5 text-sm font-medium font-mono placeholder:font-sans tabular-nums"
                  />
                  {errors.empId && (
                    <p className="mt-1 text-xs text-red-700">{localizedError('empId')}</p>
                  )}
                </div>
              </div>

              <div className="bento-row px-5 py-3">
                <label htmlFor="userEmail" className="block text-[11px] font-medium text-slate-600">Email (optional)</label>
                <input id="userEmail" type="email" maxLength={120} value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)} placeholder="name@example.com"
                  className="bento-input w-full mt-0.5 text-sm font-medium" />
              </div>

              <div className="bento-row px-5 py-3 flex items-center gap-3">
                <Building2 className="bento-icon w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="department" className="block text-[11px] font-medium text-slate-600">
                    {t.department}
                  </label>
                  <input
                    id="department"
                    type="text"
                    maxLength={REPORT_LIMITS.departmentMax}
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value);
                      if (errors.department) setErrors((prev) => ({ ...prev, department: undefined }));
                    }}
                    placeholder={t.departmentPh}
                    aria-invalid={Boolean(errors.department)}
                    className="bento-input w-full mt-0.5 text-sm font-medium"
                  />
                  {errors.department && (
                    <p className="mt-1 text-xs text-red-700">{localizedError('department')}</p>
                  )}
                </div>
              </div>

              <div className="bento-row px-5 py-3 flex items-center gap-3">
                <Phone className="bento-icon w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="mobileNo" className="block text-[11px] font-medium text-slate-600">
                    {t.mobileNo}
                  </label>
                  <input
                    id="mobileNo"
                    type="tel"
                    autoComplete="tel"
                    maxLength={REPORT_LIMITS.mobileMax}
                    value={mobileNo}
                    onChange={(e) => {
                      setMobileNo(e.target.value);
                      if (errors.mobileNo) setErrors((prev) => ({ ...prev, mobileNo: undefined }));
                    }}
                    placeholder={t.mobileNoPh}
                    aria-invalid={Boolean(errors.mobileNo)}
                    className="bento-input w-full mt-0.5 text-sm font-medium font-mono placeholder:font-sans tabular-nums"
                  />
                  {errors.mobileNo && (
                    <p className="mt-1 text-xs text-red-700">{localizedError('mobileNo')}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 text-sm text-red-800 bg-red-50/95 border border-red-200 rounded-2xl px-4 py-3"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Unified translucent bottom submit bar */}
      <div className="bento-tile rounded-3xl px-5 py-4 flex sm:justify-end">
        <button
          type="submit"
          disabled={submitting || compressing || !device}
          className="h-12 w-full sm:w-auto px-8 rounded-2xl bg-gradient-to-r from-orange-500 via-orange-600 to-amber-500 hover:from-orange-600 hover:to-amber-600 active:scale-[0.99] shadow-[0_12px_28px_-10px_rgba(234,88,12,0.55)] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="w-4 h-4" aria-hidden="true" />
          )}
          {submitting ? t.savingReport : t.submitReport}
        </button>
      </div>
    </form>
  );
}
