export const POLICY_DEFAULTS = {
  mosqueName: import.meta.env.VITE_MOSQUE_NAME || 'Grand Jame Masjid Bahria Town Lahore',
  timezone: 'Asia/Karachi',
  slotDurationMinutes: 30,
  minAdvanceDays: 15,
  holdHours: 24,
  paymentDeadlineHours: 48,
  maxGuests: 50,
  initialFeePkr: 1000,
  policyVersion: 'SRS-v1.1-DRAFT'
};

// Source: SRS Section 4 — Pending final mosque administration sign-off (Open Item O-15)
export const SOURCE_INSTRUCTIONS = [
  'Respect the sanctity and etiquette of the mosque at all times.',
  'Application is submitted by the bride’s or groom’s parent, as stated in the mosque instruction sheet.',
  'Nikah is not conducted without family and mutual consent.',
  'Eight identity-card (CNIC) copies are required before Nikah: four from the groom’s side and four from the bride’s side.',
  'Appropriate dress and stated modesty/head-covering requirements apply to all attendees.',
  'If prayer time occurs, attendees should perform wudu and pray in congregation.',
  'Separate seating and arrangements are provided for men and women.',
  'Only the authorized Khateeb/Imam or designated person may conduct the Nikah.',
  'Bride and groom must disclose their marital status.',
  'Applicant must state expected guest count and keep attendance limited (maximum 50 guests).',
  'Photography/videography restrictions apply: limited photography at Nikah document signing is permitted; together photography/videography of bride and groom is prohibited.',
  'No food, drink, flowers, or items likely to dirty the mosque hall are permitted.',
  'Children who may cause disturbance should be managed/avoided; modesty, cleanliness, and bag restrictions apply.',
  'After Nikah, men should avoid the ladies’ area.',
  'Applicant should contact the Khateeb/authorized registrar several days before Nikah regarding the Nikah Nama and official registration documents.'
];

// Source: SRS Section 11 — BrideSide2 remains OPEN (O-01)
export const DOCUMENT_SLOTS = [
  { key: 'GroomSide1', side: 'Groom', defaultLabel: 'Groom CNIC', openNote: null },
  { key: 'GroomSide2', side: 'Groom', defaultLabel: "Groom's Father CNIC", openNote: null },
  { key: 'GroomSide3', side: 'Groom', defaultLabel: 'Groom Witness 1 CNIC', openNote: 'O-02: Confirm distinct witness rule' },
  { key: 'GroomSide4', side: 'Groom', defaultLabel: 'Groom Witness 2 CNIC', openNote: 'O-02: Confirm distinct witness rule' },
  { key: 'BrideSide1', side: 'Bride', defaultLabel: 'Bride CNIC', openNote: null },
  {
    key: 'BrideSide2',
    side: 'Bride',
    defaultLabel: "Bride's Father / Wali / Guardian CNIC",
    openNote: 'OPEN (O-01): Exact relationship label pending mosque confirmation'
  },
  { key: 'BrideSide3', side: 'Bride', defaultLabel: 'Bride Witness 1 CNIC', openNote: 'O-02: Confirm distinct witness rule' },
  { key: 'BrideSide4', side: 'Bride', defaultLabel: 'Bride Witness 2 CNIC', openNote: 'O-02: Confirm distinct witness rule' }
];

export const STATE_BADGE_MAP = {
  // Application
  Draft: 'bg-slate-100 text-slate-700',
  PendingApproval: 'bg-amber-100 text-amber-800',
  ChangesRequested: 'bg-orange-100 text-orange-800',
  Rejected: 'bg-red-100 text-red-800',
  Approved: 'bg-emerald-100 text-emerald-800',
  Cancelled: 'bg-rose-100 text-rose-800',
  Expired: 'bg-zinc-200 text-zinc-700',
  // Payment
  NotDue: 'bg-slate-100 text-slate-600',
  AwaitingPayment: 'bg-amber-100 text-amber-800',
  ProofSubmitted: 'bg-blue-100 text-blue-800',
  UnderReview: 'bg-indigo-100 text-indigo-800',
  Verified: 'bg-emerald-100 text-emerald-800',
  // Booking
  Held: 'bg-amber-100 text-amber-800',
  Confirmed: 'bg-emerald-100 text-emerald-800',
  CancelledByApplicant: 'bg-rose-100 text-rose-800',
  CancelledByMosque: 'bg-red-100 text-red-800',
  Rescheduled: 'bg-purple-100 text-purple-800',
  Completed: 'bg-teal-100 text-teal-800',
  NoShow: 'bg-red-100 text-red-800',
  // Documents
  NotStarted: 'bg-slate-100 text-slate-600',
  InProgress: 'bg-blue-100 text-blue-800',
  UnderReview: 'bg-indigo-100 text-indigo-800',
  ChangesRequested: 'bg-orange-100 text-orange-800',
  PartiallyUploaded: 'bg-blue-100 text-blue-800',
  Required: 'bg-slate-100 text-slate-600',
  Uploaded: 'bg-blue-100 text-blue-800',
  Submitted: 'bg-blue-100 text-blue-800',
  Verified: 'bg-emerald-100 text-emerald-800',
  Complete: 'bg-emerald-100 text-emerald-800',
  Rejected: 'bg-red-100 text-red-800',
  // Ceremony
  Scheduled: 'bg-sky-100 text-sky-800',
  NotScheduled: 'bg-slate-100 text-slate-600',
  Arrived: 'bg-indigo-100 text-indigo-800',
  Conducted: 'bg-emerald-100 text-emerald-800',
  NoShow: 'bg-red-100 text-red-800',
  Cancelled: 'bg-rose-100 text-rose-800',
  // Certificate
  NotIssued: 'bg-slate-100 text-slate-600',
  Ready: 'bg-amber-100 text-amber-800',
  Pending: 'bg-amber-100 text-amber-800',
  Collected: 'bg-teal-100 text-teal-800',
  Delivered: 'bg-teal-100 text-teal-800'
};

export const TRANSLATIONS = {
  en: {
    brand: 'Grand Jame Masjid Bahria Town Lahore',
    subtitle: 'Nikah Booking & Management System',
    navHome: 'Home',
    navInstructions: 'Instructions & Rules',
    navFaqs: 'FAQs',
    navContact: 'Contact',
    navApply: 'Book Nikah',
    navDashboard: 'My Applications',
    navAdmin: 'Admin Portal',
    navLogin: 'Sign In',
    navRegister: 'Register',
    navLogout: 'Sign Out',
    heroTitle: 'Official Online Nikah Booking Portal',
    heroSubtitle:
      'Review approved mosque guidelines, check real-time 30-minute appointment availability, submit your Nikah application, and track verification securely.',
    ctaBook: 'Book Nikah Now',
    ctaInstructions: 'Read Mosque Instructions',
    ctaTrack: 'Track Application',
    langSwitch: 'اردو'
  },
  ur: {
    brand: 'گرینڈ جامع مسجد بحریہ ٹاؤن لاہور',
    subtitle: 'نکاح بکنگ اور مینجمنٹ سسٹم',
    navHome: 'صفحہ اول',
    navInstructions: 'ہدایات و قواعد',
    navFaqs: 'عمومی سوالات',
    navContact: 'رابطہ',
    navApply: 'نکاح بک کریں',
    navDashboard: 'میری درخواستیں',
    navAdmin: 'ایڈمن پورٹل',
    navLogin: 'لاگ ان',
    navRegister: 'رجسٹریشن',
    navLogout: 'لاگ آؤٹ',
    heroTitle: 'سرکاری آن لائن نکاح بکنگ پورٹل',
    heroSubtitle:
      'مسجد کی منظور شدہ ہدایات پڑھیں، 30 منٹ کے دستیاب اوقات دیکھیں، درخواست جمع کروائیں اور تصدیق کی صورتحال آن لائن چیک کریں۔',
    ctaBook: 'ابھی نکاح بک کریں',
    ctaInstructions: 'مسجد کی ہدایات پڑھیں',
    ctaTrack: 'درخواست ٹریک کریں',
    langSwitch: 'English'
  }
};
