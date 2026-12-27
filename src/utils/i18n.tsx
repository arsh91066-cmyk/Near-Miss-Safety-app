import { createContext, useContext, useState, type ReactNode } from 'react';
import type { AppLang, ReportStatus } from '../types';

const LANG_KEY = 'safedesk_lang_v1';

interface Translations {
  langToggle: string;
  langToggleAria: string;
  splashCaption: string;
  navReport: string;
  navHistory: string;
  navAdmin: string;
  verifying: string;
  heroTitle: string;
  heroSubtitle: string;
  statTotal: string;
  statOpen: string;
  statResolved: string;
  step1: string;
  step2: string;
  step3: string;
  formTitle: string;
  formSubtitle: string;
  empName: string;
  empNamePh: string;
  empId: string;
  empIdPh: string;
  department: string;
  departmentPh: string;
  mobileNo: string;
  mobileNoPh: string;
  location: string;
  locationPh: string;
  machineName: string;
  machineNamePh: string;
  description: string;
  descriptionPh: string;
  mediaUpload: string;
  mediaOptional: string;
  camera: string;
  gallery: string;
  compressing: string;
  savedWord: string;
  videoClipSaved: string;
  videoFrameSaved: string;
  verifyBeforeSubmit: string;
  verifiedDevicePrefix: string;
  verifyingDevice: string;
  submitReport: string;
  savingReport: string;
  submitErrorGeneric: string;
  receiptTitle: string;
  receiptSubtitle: string;
  receiptOfflineTitle: string;
  receiptOfflineSubtitle: string;
  receiptOfflineWarning: string;
  refId: string;
  employee: string;
  verifiedDevice: string;
  media: string;
  noMedia: string;
  storedSuffix: string;
  smallerSuffix: string;
  submitAnother: string;
  viewHistory: string;
  dismiss: string;
  submittedBanner: (refId: string) => string;
  queuedBanner: (refId: string) => string;
  syncedBanner: (count: number) => string;
  offlineBanner: string;
  offlinePendingBanner: (count: number) => string;
  historyTitle: string;
  deviceVerified: string;
  deviceInfoShow: string;
  deviceInfoHide: string;
  historySubtitleFallback: string;
  searchPlaceholder: string;
  verifiedKeyTraits: string;
  copyFullKey: string;
  copied: string;
  browser: string;
  os: string;
  screen: string;
  timezone: string;
  mismatchTitle: string;
  mismatchDesc: string;
  verifyDeviceBtn: string;
  loadingHistory: string;
  emptyHistoryTitle: string;
  emptyFilteredTitle: string;
  emptyHistoryDesc: string;
  emptyFilteredDesc: string;
  details: string;
  currentStatus: string;
  loadingMedia: string;
  previewUnavailable: string;
  videoFrameLabel: string;
  videoClipLabel: string;
  photoLabel: string;
  compressedLabel: string;
  pendingSectionTitle: (count: number) => string;
  pendingWarning: string;
  syncNow: string;
  syncing: string;
  statusPendingOffline: string;
  statusUploading: string;
  statusUploadFailed: string;
  retry: string;
  remove: string;
  notSubmittedYet: string;
  pwaTitle: string;
  pwaDesc: string;
  pwaInstallBtn: string;
  pwaIOSDesc: string;
  pwaAndroidDesc: string;
  pwaDesktopDesc: string;
  pwaHowBtn: string;
  pwaGuideTitle: string;
  pwaInAppWarning: string;
  pwaAndroidHeading: string;
  pwaAndroidStep1: string;
  pwaAndroidStep2: string;
  pwaAndroidStep3: string;
  pwaIOSTitle: string;
  pwaIOSStep1: string;
  pwaIOSStep2: string;
  pwaIOSStep3: string;
  pwaDesktopHeading: string;
  pwaDesktopSteps: string;
  pwaGotIt: string;
  optionalTag: string;
  emptyReportError: string;
  notProvided: string;
  secIdentity: string;
  secLocation: string;
  secIncident: string;
  videoAttachedLabel: string;
  photoAttachedLabel: string;
  adminTitle: string;
  backToApp: string;
  refresh: string;
  signOut: string;
  checkingSession: string;
  adminSignInTitle: string;
  adminSignInDesc: string;
  signInGoogle: string;
  signInFailed: string;
  accessRestricted: string;
  notAuthorized: string;
  switchAccount: string;
  submittedCount: string;
  workingCount: string;
  resolvedCount: string;
  adminSearchPh: string;
  loadingAllReports: string;
  noReportsFound: string;
  tryAnotherFilter: string;
  exportLabel: string;
  fromDate: string;
  toDate: string;
  reportsInRange: (count: number) => string;
  exportExcel: string;
  exportPdf: string;
  colRefDate: string;
  colEmployee: string;
  colDetailsMedia: string;
  colDevice: string;
  colStatus: string;
  colActions: string;
  deleteBtn: string;
  cancelBtn: string;
  saveChanges: string;
  editPrefix: string;
  deptShort: string;
  mobileShort: string;
  locShort: string;
  machineShort: string;
  statusLabels: Record<ReportStatus | 'All', string>;
  mobileStatusLabels: Record<ReportStatus | 'All', string>;
  fieldError: (field: string) => string;
  invalidMobile: string;
  invalidEmpId: string;
  descLengthError: string;
  navAnnouncements: string;
  annTitle: string;
  annSubtitle: string;
  annMarkAllRead: string;
  annUnreadBadge: (count: number) => string;
  annEmptyTitle: string;
  annEmptyDesc: string;
  annNewBadge: string;
  annPinnedBadge: string;
  annTapToRead: string;
  annAdminTabReports: string;
  annAdminTabPosts: string;
  annCreateTitle: string;
  annTitleLabel: string;
  annTitlePh: string;
  annMessageLabel: string;
  annMessagePh: string;
  annPinLabel: string;
  annPostBtn: string;
  annPosting: string;
  annPostedOk: string;
  annPostedEmpty: string;
  annDeleteConfirm: string;
  annFormError: string;
  annAutoDeleteNote: string;
  annDaysLeft: (days: number) => string;
  annPurgedNotice: (count: number) => string;
  pinSetupBtn: string;
  pinLockBtn: string;
  pinLoginTab: string;
  pinGoogleTab: string;
  pinUsernameLabel: string;
  pinUsernamePh: string;
  pinCodeLabel: string;
  pinConfirmLabel: string;
  pinUnlockBtn: string;
  pinVerifying: string;
  pinSaveBtn: string;
  pinSaving: string;
  pinSavedMsg: string;
  pinNotSetHint: string;
  pinWrongError: (remaining: number) => string;
  pinLockedError: (sec: number) => string;
  pinVerifiedNeedGoogle: string;
  pinSetupTitle: string;
  pinSetupDesc: string;
  pinGoogleLinked: string;
  pinGoogleNotLinked: string;
  pinSignOutGoogleBtn: string;
  pinSignOutGoogleConfirm: string;
  settingsTab: string;
  openMenuAria: string;
  closeMenuAria: string;
  settingsDesc: string;
  pinSectionTitle: string;
  pinSectionDesc: string;
  pinOldRevokedNote: string;
  emailSectionTitle: string;
  emailSectionDesc: string;
  authEmailLabel: string;
  authEmailNote: string;
  contactEmailLabel: string;
  contactEmailPh: string;
  contactEmailSaveBtn: string;
  contactEmailSaving: string;
  contactEmailSaved: string;
  contactEmailInvalid: string;
  logoutBtn: string;
  pressBackAgainExit: string;
  annNotifNewLabel: string;
  annNotifViewBtn: string;
  annAlertStripTitle: string;
  annAlertStripDesc: string;
  annAlertEnableBtn: string;
  annAlertEnabledBadge: string;
  annAlertBlockedHint: string;
  annAlertSoundOn: string;
  annAlertSoundOff: string;
  annAlertTestSoundBtn: string;
}

const EN: Translations = {
  langToggle: 'हिंदी',
  langToggleAria: 'Switch application language to Hindi',
  splashCaption: 'Near miss incident report',
  navReport: 'Report',
  navHistory: 'History',
  navAdmin: 'Admin',
  verifying: 'Verifying',
  heroTitle: 'Log workplace incidents in under a minute',
  heroSubtitle:
    'Share the details with optional photo or compressed video evidence. Reports work offline and sync automatically when internet returns.',
  statTotal: 'Total reports',
  statOpen: 'Open',
  statResolved: 'Resolved',
  step1: 'Enter employee details, department, mobile no, location, and machine name.',
  step2: 'Attach photo or video via Camera or Gallery — auto-compressed to save storage.',
  step3: 'If offline, reports stay saved on your phone and auto-upload when back online.',
  formTitle: 'Report an incident',
  formSubtitle: 'All fields are optional — fill whatever you know or attach a photo/video.',
  empName: 'Employee name',
  empNamePh: 'e.g. Rohan Sharma',
  empId: 'Employee ID',
  empIdPh: 'e.g. EMP-2041',
  department: 'Department',
  departmentPh: 'e.g. Extrusion / Safety',
  mobileNo: 'Mobile no',
  mobileNoPh: 'e.g. 9876543210',
  location: 'Near miss Location',
  locationPh: 'e.g. Plant 2, Line B',
  machineName: 'Machine name',
  machineNamePh: 'e.g. Extruder EX-04',
  description: 'Incident description',
  descriptionPh: 'What happened, where, and any immediate hazards?',
  mediaUpload: 'Media upload',
  mediaOptional: '(optional, auto-compressed)',
  camera: 'Camera',
  gallery: 'Gallery',
  compressing: 'Compressing photo/video while keeping quality…',
  savedWord: 'saved',
  videoClipSaved: 'Compressed playable video saved',
  videoFrameSaved: 'High-clarity video frame saved (clip exceeded compact limit)',
  verifyBeforeSubmit: 'Please verify this device in the History section before submitting.',
  verifiedDevicePrefix: 'Verified device',
  verifyingDevice: 'Verifying device…',
  submitReport: 'Submit report',
  savingReport: 'Saving report…',
  submitErrorGeneric: 'Could not save report. Please try again.',
  receiptTitle: 'Report submitted',
  receiptSubtitle: 'Your incident report has been saved to the server and linked to this verified device.',
  receiptOfflineTitle: 'Saved offline — not submitted yet',
  receiptOfflineSubtitle:
    'No internet connection was available, so your report is stored safely on this device.',
  receiptOfflineWarning:
    'Warning: Your report has NOT reached the server yet. Keep this device connected to the internet later — it will upload automatically and appear in your submitted history.',
  refId: 'Reference ID',
  employee: 'Employee',
  verifiedDevice: 'Verified device',
  media: 'Media',
  noMedia: 'No media attached',
  storedSuffix: 'stored',
  smallerSuffix: 'smaller',
  submitAnother: 'Submit another report',
  viewHistory: 'View history',
  dismiss: 'Dismiss',
  submittedBanner: (refId) => `Incident ${refId} saved to your verified device history below.`,
  queuedBanner: (refId) => `Offline: ${refId} saved locally — NOT uploaded yet. It will auto-sync when online.`,
  syncedBanner: (count) => `${count} pending offline report${count > 1 ? 's' : ''} uploaded to the server.`,
  offlineBanner: 'You are offline — new reports will save locally and auto-upload when online.',
  offlinePendingBanner: (count) => `Offline (${count} pending upload) — reconnect internet to submit.`,
  historyTitle: 'Report history & status',
  deviceVerified: 'Device verified',
  deviceInfoShow: 'Device info',
  deviceInfoHide: 'Hide device info',
  historySubtitleFallback: 'Device verification checks your browser and hardware key before loading history.',
  searchPlaceholder: 'Filter by Emp ID, dept, machine, ref',
  verifiedKeyTraits: 'Verified device key & traits',
  copyFullKey: 'Copy full key',
  copied: 'Copied',
  browser: 'Browser',
  os: 'OS',
  screen: 'Screen',
  timezone: 'Timezone',
  mismatchTitle: 'Device verification mismatch',
  mismatchDesc: 'Hardware or browser traits changed from the stored device key, so history is locked for safety.',
  verifyDeviceBtn: 'Verify this device',
  loadingHistory: 'Loading history…',
  emptyHistoryTitle: 'No reports from this device yet',
  emptyFilteredTitle: 'No matching reports',
  emptyHistoryDesc: 'Submit an incident report from the Report tab to see it tracked here automatically.',
  emptyFilteredDesc: 'Try changing the status filter or search query.',
  details: 'Details',
  currentStatus: 'Current status',
  loadingMedia: 'Loading media…',
  previewUnavailable: 'Preview unavailable.',
  videoFrameLabel: 'Video frame',
  videoClipLabel: 'Compressed video',
  photoLabel: 'Photo',
  compressedLabel: 'compressed',
  pendingSectionTitle: (count) => `Not submitted yet — Pending offline upload (${count})`,
  pendingWarning: 'These reports are saved only on your device right now and will upload automatically when internet returns.',
  syncNow: 'Sync now',
  syncing: 'Uploading…',
  statusPendingOffline: 'Pending upload (Offline)',
  statusUploading: 'Uploading…',
  statusUploadFailed: 'Upload failed',
  retry: 'Retry',
  remove: 'Remove',
  notSubmittedYet: 'Not submitted to server',
  pwaTitle: 'Install NearMiss',
  pwaDesc: 'Add to your home screen for quick incident reporting.',
  pwaInstallBtn: 'Install app',
  pwaIOSDesc: 'Add to your iPhone or iPad home screen.',
  pwaAndroidDesc: 'Install directly from Chrome, Edge, or Samsung Internet.',
  pwaDesktopDesc: 'Install from your browser address bar or menu.',
  pwaHowBtn: 'How to install',
  pwaGuideTitle: 'Install on your device',
  pwaInAppWarning:
    'You appear to be inside an in-app browser (like WhatsApp or Instagram). Tap the menu and choose "Open in Chrome" or "Open in Safari" first to install.',
  pwaAndroidHeading: 'Android (Chrome / Edge / Samsung Internet)',
  pwaAndroidStep1: 'Open this link in Chrome (not inside WhatsApp).',
  pwaAndroidStep2: 'Tap the three-dot menu (⋮) in the top right.',
  pwaAndroidStep3: 'Tap "Install app" or "Add to Home screen".',
  pwaIOSTitle: 'iPhone / iPad (Safari)',
  pwaIOSStep1: 'Open this link in Safari.',
  pwaIOSStep2: 'Tap the Share button in the toolbar.',
  pwaIOSStep3: 'Scroll down and tap "Add to Home Screen".',
  pwaDesktopHeading: 'Computer (Chrome / Edge)',
  pwaDesktopSteps: 'Click the Install icon at the right side of the address bar, or open menu → "Install NearMiss".',
  pwaGotIt: 'Got it',
  optionalTag: 'Optional',
  emptyReportError: 'Enter at least one detail or attach a photo/video before submitting.',
  notProvided: 'Not provided',
  secIdentity: 'Employee details',
  secLocation: 'Area & machine',
  secIncident: 'Incident notes',
  videoAttachedLabel: 'Video attached',
  photoAttachedLabel: 'Photo attached',
  adminTitle: 'Admin panel',
  backToApp: 'Back to app',
  refresh: 'Refresh',
  signOut: 'Sign out',
  checkingSession: 'Checking session…',
  adminSignInTitle: 'Admin sign-in required',
  adminSignInDesc:
    'Sign in with your authorized admin account to view reports, preview media, export Excel/PDF, edit details, assign statuses, or delete records.',
  signInGoogle: 'Sign in with Google',
  signInFailed: 'Sign-in was cancelled or blocked.',
  accessRestricted: 'Access restricted',
  notAuthorized: 'is not authorized for the admin panel.',
  switchAccount: 'Switch account',
  submittedCount: 'Submitted',
  workingCount: 'Working',
  resolvedCount: 'Resolved',
  adminSearchPh: 'Search ref, employee, dept, machine',
  loadingAllReports: 'Loading all reports…',
  noReportsFound: 'No reports found',
  tryAnotherFilter: 'Try another filter or date range.',
  exportLabel: 'Export by date range',
  fromDate: 'From',
  toDate: 'To',
  reportsInRange: (count) => `${count} report${count === 1 ? '' : 's'} in range`,
  exportExcel: 'Excel (.xlsx)',
  exportPdf: 'PDF',
  colRefDate: 'Ref & Date',
  colEmployee: 'Employee & Unit',
  colDetailsMedia: 'Report & Media Preview',
  colDevice: 'Device',
  colStatus: 'Status',
  colActions: 'Actions',
  deleteBtn: 'Delete',
  cancelBtn: 'Cancel',
  saveChanges: 'Save changes',
  editPrefix: 'Edit',
  deptShort: 'Dept',
  mobileShort: 'Mobile',
  locShort: 'Location',
  machineShort: 'Machine',
  statusLabels: {
    All: 'All',
    Submitted: 'Submitted',
    Working: 'Working',
    'Under Review': 'Under Review',
    Resolved: 'Resolved',
  },
  mobileStatusLabels: {
    All: 'All',
    Submitted: 'Submitted',
    Working: 'Working',
    'Under Review': 'Review',
    Resolved: 'Resolved',
  },
  fieldError: (field) => `Please enter a valid ${field.toLowerCase()}.`,
  invalidMobile: 'Enter a valid 10-digit mobile number.',
  invalidEmpId: 'Use only letters, numbers, -, _, or /.',
  descLengthError: 'Describe the incident (5–1500 characters).',
  navAnnouncements: 'Updates',
  annTitle: 'Announcements',
  annSubtitle: 'Safety notices, updates, photos, and videos posted by your admin team.',
  annMarkAllRead: 'Mark all read',
  annUnreadBadge: (count) => `${count} unread`,
  annEmptyTitle: 'No announcements yet',
  annEmptyDesc: 'When the admin posts updates, they will appear here with an unread badge.',
  annNewBadge: 'New',
  annPinnedBadge: 'Pinned',
  annTapToRead: 'Mark read',
  annAdminTabReports: 'Reports',
  annAdminTabPosts: 'Announcements',
  annCreateTitle: 'Post new announcement',
  annTitleLabel: 'Title',
  annTitlePh: 'e.g. Mandatory helmet check in Plant 2',
  annMessageLabel: 'Message',
  annMessagePh: 'Write the announcement message for all employees…',
  annPinLabel: 'Pin at top',
  annPostBtn: 'Post announcement',
  annPosting: 'Posting…',
  annPostedOk: 'Announcement posted to all employees.',
  annPostedEmpty: 'No announcements posted yet.',
  annDeleteConfirm: 'Delete this post?',
  annFormError: 'Enter a title (2–120 chars) and message (2–2000 chars).',
  annAutoDeleteNote: 'Auto-deletes from the database 15 days after posting (including attached photo/video).',
  annDaysLeft: (days) => (days <= 1 ? 'Expires today' : `${days}d left`),
  annPurgedNotice: (count) =>
    `${count} expired announcement${count === 1 ? '' : 's'} (15+ days old) permanently deleted from the database.`,
  pinSetupBtn: 'PIN Setup',
  pinLockBtn: 'Lock',
  pinLoginTab: 'Username & PIN',
  pinGoogleTab: 'Google Sign-In',
  pinUsernameLabel: 'Admin username',
  pinUsernamePh: 'e.g. oswal_admin',
  pinCodeLabel: '6-digit PIN',
  pinConfirmLabel: 'Confirm 6-digit PIN',
  pinUnlockBtn: 'Unlock Admin Panel',
  pinVerifying: 'Checking PIN…',
  pinSaveBtn: 'Save Username & PIN',
  pinSaving: 'Saving…',
  pinSavedMsg: 'Admin Username & 6-digit PIN saved securely.',
  pinNotSetHint: 'No PIN configured yet. Sign in with Google once, then tap PIN Setup inside Admin.',
  pinWrongError: (remaining) => `Incorrect username or 6-digit PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`,
  pinLockedError: (sec) => `Too many failed attempts. Try again in ${sec}s.`,
  pinVerifiedNeedGoogle:
    'PIN verified! Please complete one-time Google sign-in on this new device so private employee records stay protected. Future unlocks here only need your PIN.',
  pinSetupTitle: 'Set Admin Username & 6-digit PIN',
  pinSetupDesc:
    'Use this username and 6-digit PIN to quickly unlock Admin without repeating Google sign-in popup. Only a secure hash is stored.',
  pinGoogleLinked: 'Gmail is already linked on this device — enter Username & PIN to unlock.',
  pinGoogleNotLinked: 'Gmail is not linked on this device yet (or was signed out).',
  pinSignOutGoogleBtn: 'Sign out Google account (this device)',
  pinSignOutGoogleConfirm: 'Remove saved Gmail login from this device? Next login will ask for Google once.',
  settingsTab: 'Settings',
  openMenuAria: 'Open admin menu',
  closeMenuAria: 'Close admin menu',
  settingsDesc: 'Manage your admin username, 6-digit PIN, and email preferences.',
  pinSectionTitle: 'Username & 6-digit PIN',
  pinSectionDesc: 'Update the username and 6-digit PIN used to unlock this Admin console.',
  pinOldRevokedNote: 'Your previous PIN will stop working automatically when you save a new one.',
  emailSectionTitle: 'Email & Account',
  emailSectionDesc: 'View your authorized sign-in email and save an optional contact email.',
  authEmailLabel: 'Authorized Google sign-in email',
  authEmailNote: 'To switch the Google sign-in account, use Logout below and sign in with another authorized account. Changing the primary admin email requires updating database access rules.',
  contactEmailLabel: 'Contact / alert email',
  contactEmailPh: 'e.g. safety.admin@company.com',
  contactEmailSaveBtn: 'Save email',
  contactEmailSaving: 'Saving…',
  contactEmailSaved: 'Email updated.',
  contactEmailInvalid: 'Enter a valid email address.',
  logoutBtn: 'Logout',
  pressBackAgainExit: 'Press back again to exit',
  annNotifNewLabel: 'New announcement',
  annNotifViewBtn: 'View',
  annAlertStripTitle: 'New announcement alerts',
  annAlertStripDesc: 'Get notified with sound whenever admin posts an update.',
  annAlertEnableBtn: 'Enable alerts',
  annAlertEnabledBadge: 'Alerts on',
  annAlertBlockedHint: 'Notifications are blocked in browser settings.',
  annAlertSoundOn: 'Sound on',
  annAlertSoundOff: 'Sound muted',
  annAlertTestSoundBtn: 'Test sound',
};

const HI: Translations = {
  langToggle: 'English',
  langToggleAria: 'Switch application language to English',
  splashCaption: 'नियर मिस घटना रिपोर्ट',
  navReport: 'रिपोर्ट',
  navHistory: 'इतिहास',
  navAdmin: 'एडमिन',
  verifying: 'सत्यापन',
  heroTitle: 'एक मिनट से भी कम समय में घटना दर्ज करें',
  heroSubtitle:
    'फोटो या कम्प्रेस्ड वीडियो प्रमाण के साथ विवरण दर्ज करें। इंटरनेट न होने पर भी रिपोर्ट फोन में सुरक्षित रहती है और नेट आते ही अपने-आप अपलोड हो जाती है।',
  statTotal: 'कुल रिपोर्ट',
  statOpen: 'खुली हुई',
  statResolved: 'हल हो गई',
  step1: 'कर्मचारी विवरण, विभाग, मोबाइल नंबर, स्थान और मशीन का नाम दर्ज करें।',
  step2: 'कैमरा या गैलरी से फोटो/वीडियो जोड़ें — स्टोरेज बचाने के लिए ऑटो-कम्प्रेस होता है।',
  step3: 'इंटरनेट न होने पर रिपोर्ट फोन में सेव रहती है और नेट आने पर ऑटो-अपलोड होती है।',
  formTitle: 'घटना की रिपोर्ट करें',
  formSubtitle: 'सभी फ़ील्ड वैकल्पिक हैं — जो जानकारी उपलब्ध हो वही भरें या फोटो/वीडियो जोड़ें।',
  empName: 'कर्मचारी का नाम',
  empNamePh: 'जैसे: रोहन शर्मा',
  empId: 'कर्मचारी आईडी (Emp ID)',
  empIdPh: 'जैसे: EMP-2041',
  department: 'विभाग (Department)',
  departmentPh: 'जैसे: एक्सट्रूज़न / मेंटेनेंस',
  mobileNo: 'मोबाइल नंबर',
  mobileNoPh: 'जैसे: 9876543210',
  location: 'नियर मिस स्थान (Location)',
  locationPh: 'जैसे: प्लांट 2, लाइन B वॉकवे',
  machineName: 'मशीन का नाम',
  machineNamePh: 'जैसे: एक्सट्रूडर EX-04',
  description: 'घटना का विवरण',
  descriptionPh: 'क्या हुआ, कहाँ हुआ, और क्या तुरंत कोई खतरा है?',
  mediaUpload: 'मीडिया अपलोड',
  mediaOptional: '(वैकल्पिक, ऑटो-कम्प्रेस्ड)',
  camera: 'कैमरा',
  gallery: 'गैलरी',
  compressing: 'क्वालिटी बनाए रखते हुए फोटो/वीडियो कम्प्रेस हो रहा है…',
  savedWord: 'बचा',
  videoClipSaved: 'कम्प्रेस्ड चलने योग्य वीडियो सेव किया गया',
  videoFrameSaved: 'साफ़ वीडियो फ़्रेम सेव किया गया (क्लिप साइज सीमा से बड़ा था)',
  verifyBeforeSubmit: 'सबमिट करने से पहले कृपया इतिहास सेक्शन में इस डिवाइस को सत्यापित करें।',
  verifiedDevicePrefix: 'सत्यापित डिवाइस',
  verifyingDevice: 'डिवाइस सत्यापित हो रहा है…',
  submitReport: 'रिपोर्ट सबमिट करें',
  savingReport: 'रिपोर्ट सेव हो रही है…',
  submitErrorGeneric: 'रिपोर्ट सेव नहीं हो सकी। कृपया दोबारा प्रयास करें।',
  receiptTitle: 'रिपोर्ट सबमिट हो गई',
  receiptSubtitle: 'आपकी घटना रिपोर्ट सर्वर पर सेव हो गई है और इस सत्यापित डिवाइस से जुड़ गई है।',
  receiptOfflineTitle: 'ऑफ़लाइन सेव हुई — अभी सबमिट नहीं हुई है',
  receiptOfflineSubtitle:
    'इंटरनेट उपलब्ध नहीं था, इसलिए आपकी रिपोर्ट सुरक्षित रूप से इस मोबाइल में सेव कर ली गई है।',
  receiptOfflineWarning:
    'चेतावनी: आपकी रिपोर्ट अभी सर्वर पर जमा नहीं हुई है। इंटरनेट से जुड़ते ही यह अपने-आप अपलोड हो जाएगी और आपकी हिस्ट्री में दिखाई देगी।',
  refId: 'रेफरेंस आईडी',
  employee: 'कर्मचारी',
  verifiedDevice: 'सत्यापित डिवाइस',
  media: 'मीडिया',
  noMedia: 'कोई मीडिया नहीं जोड़ा गया',
  storedSuffix: 'सेव',
  smallerSuffix: 'छोटा',
  submitAnother: 'दूसरी रिपोर्ट दर्ज करें',
  viewHistory: 'इतिहास देखें',
  dismiss: 'बंद करें',
  submittedBanner: (refId) => `घटना ${refId} नीचे आपके सत्यापित डिवाइस इतिहास में सेव हो गई है।`,
  queuedBanner: (refId) => `ऑफ़लाइन: ${refId} फोन में सेव है — अभी अपलोड नहीं हुई है। नेट आते ही ऑटो-अपलोड होगी।`,
  syncedBanner: (count) => `${count} पेंडिंग ऑफ़लाइन रिपोर्ट सर्वर पर अपलोड हो गई।`,
  offlineBanner: 'आप ऑफ़लाइन हैं — नई रिपोर्ट फोन में सेव होगी और नेट आते ही ऑटो-अपलोड होगी।',
  offlinePendingBanner: (count) => `ऑफ़लाइन (${count} अपलोड बाकी) — सबमिट करने के लिए इंटरनेट जोड़ें।`,
  historyTitle: 'रिपोर्ट इतिहास और स्थिति',
  deviceVerified: 'डिवाइस सत्यापित',
  deviceInfoShow: 'डिवाइस जानकारी',
  deviceInfoHide: 'जानकारी छुपाएँ',
  historySubtitleFallback: 'इतिहास दिखाने से पहले आपके ब्राउज़र और डिवाइस कुंजी की जाँच होती है।',
  searchPlaceholder: 'आईडी, विभाग, मशीन या रेफ से खोजें',
  verifiedKeyTraits: 'सत्यापित डिवाइस कुंजी और जानकारी',
  copyFullKey: 'पूरी कुंजी कॉपी करें',
  copied: 'कॉपी हो गई',
  browser: 'ब्राउज़र',
  os: 'ओएस',
  screen: 'स्क्रीन',
  timezone: 'समय क्षेत्र',
  mismatchTitle: 'डिवाइस सत्यापन मेल नहीं खाया',
  mismatchDesc: 'डिवाइस जानकारी बदल गई है, इसलिए सुरक्षा के लिए इतिहास लॉक है।',
  verifyDeviceBtn: 'इस डिवाइस को सत्यापित करें',
  loadingHistory: 'इतिहास लोड हो रहा है…',
  emptyHistoryTitle: 'इस डिवाइस से अभी कोई रिपोर्ट नहीं है',
  emptyFilteredTitle: 'कोई रिपोर्ट मेल नहीं खाई',
  emptyHistoryDesc: 'रिपोर्ट टैब से घटना दर्ज करें, वह यहाँ अपने-आप दिखाई देगी।',
  emptyFilteredDesc: 'स्टेटस फ़िल्टर या खोज शब्द बदलकर देखें।',
  details: 'विवरण',
  currentStatus: 'वर्तमान स्थिति',
  loadingMedia: 'मीडिया लोड हो रहा है…',
  previewUnavailable: 'प्रीव्यू उपलब्ध नहीं है।',
  videoFrameLabel: 'वीडियो फ़्रेम',
  videoClipLabel: 'कम्प्रेस्ड वीडियो',
  photoLabel: 'फोटो',
  compressedLabel: 'कम्प्रेस्ड',
  pendingSectionTitle: (count) => `अभी सबमिट नहीं हुई — ऑफ़लाइन अपलोड बाकी (${count})`,
  pendingWarning: 'ये रिपोर्ट अभी केवल आपके फोन में सेव हैं। इंटरनेट जुड़ते ही ये अपने-आप सर्वर पर अपलोड हो जाएँगी।',
  syncNow: 'अभी सिंक करें',
  syncing: 'अपलोड हो रहा है…',
  statusPendingOffline: 'अपलोड बाकी (ऑफ़लाइन)',
  statusUploading: 'अपलोड हो रहा है…',
  statusUploadFailed: 'अपलोड विफल',
  retry: 'पुनः प्रयास करें',
  remove: 'हटाएँ',
  notSubmittedYet: 'सर्वर पर सबमिट नहीं हुई',
  pwaTitle: 'NearMiss इंस्टॉल करें',
  pwaDesc: 'तेज़ रिपोर्टिंग के लिए ऐप को होम स्क्रीन पर जोड़ें।',
  pwaInstallBtn: 'ऐप इंस्टॉल करें',
  pwaIOSDesc: 'इसे अपने iPhone या iPad होम स्क्रीन पर जोड़ें।',
  pwaAndroidDesc: 'Chrome, Edge या Samsung Internet से सीधे इंस्टॉल करें।',
  pwaDesktopDesc: 'ब्राउज़र के एड्रेस बार या मेनू से इंस्टॉल करें।',
  pwaHowBtn: 'इंस्टॉल कैसे करें',
  pwaGuideTitle: 'अपने डिवाइस पर इंस्टॉल करें',
  pwaInAppWarning:
    'यह लिंक WhatsApp या Instagram जैसे इन-ऐप ब्राउज़र में खुला है। पहले मेनू से "Open in Chrome" या "Open in Safari" चुनें, फिर इंस्टॉल करें।',
  pwaAndroidHeading: 'Android (Chrome / Edge / Samsung Internet)',
  pwaAndroidStep1: 'यह लिंक Chrome में खोलें (WhatsApp के अंदर नहीं)।',
  pwaAndroidStep2: 'ऊपर दाईं ओर तीन डॉट मेनू (⋮) पर टैप करें।',
  pwaAndroidStep3: '"Install app" या "Add to Home screen" चुनें।',
  pwaIOSTitle: 'iPhone / iPad (Safari)',
  pwaIOSStep1: 'यह लिंक Safari में खोलें।',
  pwaIOSStep2: 'नीचे Share बटन पर टैप करें।',
  pwaIOSStep3: 'नीचे स्क्रॉल करके "Add to Home Screen" चुनें।',
  pwaDesktopHeading: 'कंप्यूटर (Chrome / Edge)',
  pwaDesktopSteps: 'एड्रेस बार के दाईं ओर Install आइकन दबाएँ, या मेनू → "Install NearMiss" चुनें।',
  pwaGotIt: 'समझ गया',
  optionalTag: 'वैकल्पिक',
  emptyReportError: 'सबमिट करने से पहले कम से कम एक जानकारी लिखें या फोटो/वीडियो जोड़ें।',
  notProvided: 'दर्ज नहीं',
  secIdentity: 'कर्मचारी विवरण',
  secLocation: 'स्थान और मशीन',
  secIncident: 'घटना विवरण',
  videoAttachedLabel: 'वीडियो जुड़ा हुआ',
  photoAttachedLabel: 'फोटो जुड़ी हुई',
  adminTitle: 'एडमिन पैनल',
  backToApp: 'ऐप पर वापस',
  refresh: 'रिफ्रेश',
  signOut: 'साइन आउट',
  checkingSession: 'सत्र जाँचा जा रहा है…',
  adminSignInTitle: 'एडमिन साइन-इन आवश्यक',
  adminSignInDesc:
    'सभी रिपोर्ट देखने, मीडिया प्रीव्यू, Excel/PDF एक्सपोर्ट, संपादन, स्थिति बदलने या हटाने के लिए अधिकृत एडमिन खाते से साइन इन करें।',
  signInGoogle: 'Google से साइन इन करें',
  signInFailed: 'साइन-इन रद्द हो गया या ब्लॉक कर दिया गया।',
  accessRestricted: 'पहुँच प्रतिबंधित',
  notAuthorized: 'एडमिन पैनल के लिए अधिकृत नहीं है।',
  switchAccount: 'खाता बदलें',
  submittedCount: 'जमा हुआ',
  workingCount: 'कार्य जारी',
  resolvedCount: 'हल हो गया',
  adminSearchPh: 'रेफ, नाम, विभाग या मशीन खोजें',
  loadingAllReports: 'सभी रिपोर्ट लोड हो रही हैं…',
  noReportsFound: 'कोई रिपोर्ट नहीं मिली',
  tryAnotherFilter: 'कोई दूसरा फ़िल्टर या तारीख़ चुनकर देखें।',
  exportLabel: 'तारीख़ के अनुसार एक्सपोर्ट',
  fromDate: 'से',
  toDate: 'तक',
  reportsInRange: (count) => `इस अवधि में ${count} रिपोर्ट`,
  exportExcel: 'Excel (.xlsx)',
  exportPdf: 'PDF',
  colRefDate: 'रेफ और तारीख़',
  colEmployee: 'कर्मचारी और यूनिट',
  colDetailsMedia: 'रिपोर्ट और मीडिया प्रीव्यू',
  colDevice: 'डिवाइस',
  colStatus: 'स्थिति',
  colActions: 'कार्य',
  deleteBtn: 'हटाएँ',
  cancelBtn: 'रद्द करें',
  saveChanges: 'बदलाव सेव करें',
  editPrefix: 'संपादित करें',
  deptShort: 'विभाग',
  mobileShort: 'मोबाइल',
  locShort: 'स्थान',
  machineShort: 'मशीन',
  statusLabels: {
    All: 'सभी',
    Submitted: 'जमा हुआ',
    Working: 'कार्य जारी',
    'Under Review': 'समीक्षा में',
    Resolved: 'हल हो गया',
  },
  mobileStatusLabels: {
    All: 'सभी',
    Submitted: 'जमा',
    Working: 'जारी',
    'Under Review': 'समीक्षा',
    Resolved: 'हल',
  },
  fieldError: (field) => `कृपया सही ${field} दर्ज करें।`,
  invalidMobile: 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।',
  invalidEmpId: 'केवल अक्षर, अंक, -, _ या / का उपयोग करें।',
  descLengthError: 'घटना का विवरण लिखें (5–1500 अक्षर)।',
  navAnnouncements: 'सूचनाएँ',
  annTitle: 'घोषणाएँ और सूचनाएँ',
  annSubtitle: 'एडमिन टीम द्वारा पोस्ट की गई सुरक्षा सूचनाएँ, फोटो और वीडियो।',
  annMarkAllRead: 'सभी पढ़ा हुआ चिह्नित करें',
  annUnreadBadge: (count) => `${count} अपठित`,
  annEmptyTitle: 'अभी कोई घोषणा नहीं है',
  annEmptyDesc: 'एडमिन जब भी नया संदेश पोस्ट करेंगे, वह यहाँ अनरीड बैज के साथ दिखेगा।',
  annNewBadge: 'नया',
  annPinnedBadge: 'पिन किया गया',
  annTapToRead: 'पढ़ लिया',
  annAdminTabReports: 'रिपोर्ट',
  annAdminTabPosts: 'घोषणाएँ',
  annCreateTitle: 'नई घोषणा पोस्ट करें',
  annTitleLabel: 'शीर्षक',
  annTitlePh: 'जैसे: प्लांट 2 में हेलमेट जाँच अनिवार्य',
  annMessageLabel: 'संदेश',
  annMessagePh: 'सभी कर्मचारियों के लिए संदेश लिखें…',
  annPinLabel: 'सबसे ऊपर पिन करें',
  annPostBtn: 'घोषणा पोस्ट करें',
  annPosting: 'पोस्ट हो रहा है…',
  annPostedOk: 'घोषणा सभी कर्मचारियों के लिए पोस्ट हो गई।',
  annPostedEmpty: 'अभी कोई घोषणा पोस्ट नहीं हुई है।',
  annDeleteConfirm: 'यह पोस्ट हटाएँ?',
  annFormError: 'शीर्षक (2–120 अक्षर) और संदेश (2–2000 अक्षर) दर्ज करें।',
  annAutoDeleteNote: 'पोस्ट होने के 15 दिन बाद यह (फोटो/वीडियो सहित) डेटाबेस से अपने-आप स्थायी रूप से हट जाती है।',
  annDaysLeft: (days) => (days <= 1 ? 'आज समाप्त' : `${days} दिन बाकी`),
  annPurgedNotice: (count) =>
    `15 दिन से पुरानी ${count} घोषणा${count === 1 ? '' : 'एँ'} डेटाबेस से स्थायी रूप से हटा दी गई।`,
  pinSetupBtn: 'पिन सेटअप',
  pinLockBtn: 'लॉक करें',
  pinLoginTab: 'यूज़रनेम और पिन',
  pinGoogleTab: 'Google साइन-इन',
  pinUsernameLabel: 'एडमिन यूज़रनेम',
  pinUsernamePh: 'जैसे: oswal_admin',
  pinCodeLabel: '6-अंकों का पिन',
  pinConfirmLabel: '6-अंकों के पिन की पुष्टि करें',
  pinUnlockBtn: 'एडमिन पैनल खोलें',
  pinVerifying: 'पिन जाँचा जा रहा है…',
  pinSaveBtn: 'यूज़रनेम और पिन सेव करें',
  pinSaving: 'सेव हो रहा है…',
  pinSavedMsg: 'एडमिन यूज़रनेम और 6-अंकों का पिन सुरक्षित सेव हो गया।',
  pinNotSetHint: 'अभी पिन सेट नहीं है। पहले एक बार Google से साइन इन करें, फिर एडमिन में पिन सेटअप चुनें।',
  pinWrongError: (remaining) => `गलत यूज़रनेम या 6-अंकों का पिन। ${remaining} प्रयास बाकी हैं।`,
  pinLockedError: (sec) => `कई बार गलत प्रयास हुआ। कृपया ${sec} सेकंड बाद प्रयास करें।`,
  pinVerifiedNeedGoogle:
    'पिन सत्यापित हो गया! कर्मचारियों के निजी रिकॉर्ड सुरक्षित रखने के लिए इस नए डिवाइस पर एक बार Google साइन-इन पूरा करें। आगे से केवल पिन से खुल जाएगा।',
  pinSetupTitle: 'एडमिन यूज़रनेम और 6-अंकों का पिन सेट करें',
  pinSetupDesc:
    'बार-बार Google साइन-इन पॉपअप के बिना जल्दी एडमिन खोलने के लिए यूज़रनेम और 6-अंकों का पिन सेट करें। केवल सुरक्षित हैश सेव होता है।',
  pinGoogleLinked: 'इस डिवाइस पर Gmail पहले से जुड़ा है — केवल यूज़रनेम और पिन डालकर खोलें।',
  pinGoogleNotLinked: 'इस डिवाइस पर अभी Gmail जुड़ा नहीं है (या साइन आउट हो गया है)।',
  pinSignOutGoogleBtn: 'Google खाता हटाएँ (इस डिवाइस से)',
  pinSignOutGoogleConfirm: 'इस डिवाइस से सेव किया हुआ Gmail लॉगिन हटाएँ? अगली बार Google से एक बार साइन-इन करना होगा।',
  settingsTab: 'सेटिंग्स',
  openMenuAria: 'एडमिन मेनू खोलें',
  closeMenuAria: 'एडमिन मेनू बंद करें',
  settingsDesc: 'अपना एडमिन यूज़रनेम, 6 अंकों का पिन और ईमेल सेटिंग्स बदलें।',
  pinSectionTitle: 'यूज़रनेम और 6-अंकों का पिन',
  pinSectionDesc: 'एडमिन पैनल खोलने के लिए नया यूज़रनेम और 6 अंकों का पिन सेट करें।',
  pinOldRevokedNote: 'नया पिन सेव करते ही पुराना पिन अपने आप बंद हो जाएगा।',
  emailSectionTitle: 'ईमेल और अकाउंट',
  emailSectionDesc: 'अपना अधिकृत साइन-इन ईमेल देखें और वैकल्पिक संपर्क ईमेल सेव करें।',
  authEmailLabel: 'अधिकृत Google साइन-इन ईमेल',
  authEmailNote: 'Google साइन-इन अकाउंट बदलने के लिए नीचे लॉगआउट करें। मुख्य एडमिन ईमेल बदलने के लिए डेटाबेस एक्सेस नियम अपडेट करने होते हैं।',
  contactEmailLabel: 'संपर्क / अलर्ट ईमेल',
  contactEmailPh: 'उदा. safety.admin@company.com',
  contactEmailSaveBtn: 'ईमेल सेव करें',
  contactEmailSaving: 'सेव हो रहा है…',
  contactEmailSaved: 'ईमेल अपडेट हो गया।',
  contactEmailInvalid: 'सही ईमेल पता दर्ज करें।',
  logoutBtn: 'लॉगआउट',
  pressBackAgainExit: 'बाहर निकलने के लिए फिर से बैक दबाएँ',
  annNotifNewLabel: 'नई घोषणा',
  annNotifViewBtn: 'देखें',
  annAlertStripTitle: 'नई घोषणा अलर्ट',
  annAlertStripDesc: 'एडमिन की नई सूचना पर नोटिफिकेशन और ध्वनि अलर्ट पाएँ।',
  annAlertEnableBtn: 'अलर्ट चालू करें',
  annAlertEnabledBadge: 'अलर्ट चालू',
  annAlertBlockedHint: 'ब्राउज़र सेटिंग में नोटिफिकेशन बंद हैं।',
  annAlertSoundOn: 'ध्वनि चालू',
  annAlertSoundOff: 'ध्वनि बंद',
  annAlertTestSoundBtn: 'ध्वनि जाँचें',
};

interface LanguageContextValue {
  lang: AppLang;
  t: Translations;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  t: EN,
  toggleLang: () => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<AppLang>(() => {
    try {
      return localStorage.getItem(LANG_KEY) === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  function toggleLang() {
    setLang((prev) => {
      const next: AppLang = prev === 'en' ? 'hi' : 'en';
      try {
        localStorage.setItem(LANG_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  return (
    <LanguageContext.Provider value={{ lang, t: lang === 'hi' ? HI : EN, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}
