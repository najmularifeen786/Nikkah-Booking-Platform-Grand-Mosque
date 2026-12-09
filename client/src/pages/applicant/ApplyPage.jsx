import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { applicationService, publicService } from '../../services/domainServices';
import { POLICY_DEFAULTS } from '../../constants/mosqueContent';
import { isDateWithinAdvanceRule } from '../../utils/dateTime';
import SlotPicker from '../../components/booking/SlotPicker';
import { Alert, Button, Card, FormField } from '../../components/common/UIPrimitives';

const CNIC_REGEX = /^\d{5}-\d{7}-\d{1}$/;
const MOBILE_REGEX = /^03\d{9}$/;

export default function ApplyPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const resubmitId = searchParams.get('resubmit');
  const [form, setForm] = useState({
    applicantFullName: '',
    applicantCnic: '',
    address: '',
    residencyStatus: 'Resident',
    guestCount: 25,
    mobileNumber: '',
    email: '',
    brideName: '',
    groomName: '',
    brideMaritalStatus: 'Unmarried',
    groomMaritalStatus: 'Unmarried',
    recommendedBy: '',
    consentAccepted: false
  });
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingCorrection, setLoadingCorrection] = useState(Boolean(resubmitId));
  const [policy, setPolicy] = useState(null);
  const [policyError, setPolicyError] = useState(null);
  const [policyLoading, setPolicyLoading] = useState(true);

  const loadPolicy = async () => {
    setPolicyLoading(true);
    setPolicyError(null);
    try {
      const result = await publicService.getBookingPolicy();
      setPolicy(result.policy);
    } catch (err) {
      setPolicyError(err.message);
    } finally {
      setPolicyLoading(false);
    }
  };

  useEffect(() => {
    loadPolicy();
  }, []);

  useEffect(() => {
    if (!resubmitId) return;
    let active = true;
    applicationService.getById(resubmitId).then((res) => {
      if (!active) return;
      const application = res.application;
      setForm({
        applicantFullName: application.applicantFullName || '',
        applicantCnic: application.applicantCnic || '',
        address: application.address || '',
        residencyStatus: application.residencyStatus || 'Resident',
        guestCount: application.guestCount || 1,
        mobileNumber: application.mobileNumber || '',
        email: application.email || '',
        brideName: application.brideName || '',
        groomName: application.groomName || '',
        brideMaritalStatus: application.brideMaritalStatus || 'Unmarried',
        groomMaritalStatus: application.groomMaritalStatus || 'Unmarried',
        recommendedBy: application.recommendedBy || '',
        consentAccepted: true
      });
      setSelectedDate(application.requestedDate);
      setSelectedSlot({ startTime: application.slotStartTime, endTime: application.slotEndTime });
      setLoadingCorrection(false);
    }).catch((err) => {
      if (!active) return;
      setSubmitError(err.message);
      setLoadingCorrection(false);
    });
    return () => { active = false; };
  }, [resubmitId]);

  const validate = () => {
    const errs = {};
    const minAdvanceDays = policy.minAdvanceDays;
    if (!form.applicantFullName.trim()) errs.applicantFullName = 'Applicant full name is required.';
    if (!CNIC_REGEX.test(form.applicantCnic.trim())) {
      errs.applicantCnic = 'CNIC must follow XXXXX-XXXXXXX-X format.';
    }
    if (!form.address.trim()) errs.address = 'Address is required.';
    if (!MOBILE_REGEX.test(form.mobileNumber.trim())) {
      errs.mobileNumber = 'Mobile number must be 11 digits starting with 03.';
    }
    const guests = Number(form.guestCount);
    if (!Number.isInteger(guests) || guests < 1 || guests > policy.maxGuests) {
      errs.guestCount = `Guest count must be between 1 and ${policy.maxGuests}.`;
    }
    if (!form.brideName.trim()) errs.brideName = 'Bride name is required.';
    if (!form.groomName.trim()) errs.groomName = 'Groom name is required.';
    if (!selectedDate || (!resubmitId && !isDateWithinAdvanceRule(selectedDate, minAdvanceDays))) {
      errs.slot = `Select a valid date at least ${minAdvanceDays} calendar days ahead.`;
    } else if (!selectedSlot) {
      errs.slot = 'Please select an available 30-minute time slot.';
    }
    if (!form.consentAccepted) {
      errs.consentAccepted = 'You must agree to the mosque Nikah rules and booking policy.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);
    if (!policy) {
      setSubmitError('Booking policy could not be loaded. Please retry before submitting.');
      return;
    }
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        guestCount: Number(form.guestCount),
        requestedDate: selectedDate,
        slotStartTime: selectedSlot.startTime,
        slotEndTime: selectedSlot.endTime,
        consentPolicyVersion: policy.policyVersion
      };
      const res = resubmitId
        ? await applicationService.resubmit(resubmitId, payload)
        : await applicationService.create(payload);
      navigate(`/applications/${res.application._id}`);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {resubmitId ? 'Correct and Resubmit Application' : 'Online Nikah Application'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {resubmitId
            ? 'Correct the requested details and resubmit before the existing 24-hour slot hold expires. Your selected slot cannot be changed.'
            : <>Submitting places a <strong>24-hour temporary hold</strong> on your selected 30-minute slot while mosque staff review your application.</>}
        </p>
      </div>

      {loadingCorrection && <Alert type="info">Loading the application for correction…</Alert>}
      {policyLoading && <Alert type="info">Loading current booking policy…</Alert>}
      {policyError && <Alert type="error" title="Unable to load current booking policy" onRetry={loadPolicy}>{policyError}</Alert>}
      <Alert type="info" title="Fee & Form Baseline Notice">
        Current booking fee:{' '}
        <strong>{policy ? `PKR ${policy.currentFeeAmount.toLocaleString()}` : 'Loading…'}</strong> (non-refundable).
        Exact field wording/mandatory email &amp; recommender entry rules remain subject to final paper-form sign-off (O-09).
      </Alert>

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {submitError && <Alert type="error" title="Submission Failed">{submitError}</Alert>}

        <Card title="1. Applicant & Contact Information">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="applicantFullName" label="Applicant Full Name (Parent/Guardian)" required error={fieldErrors.applicantFullName}>
              <input
                id="applicantFullName"
                type="text"
                value={form.applicantFullName}
                onChange={(e) => setForm({ ...form, applicantFullName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="applicantCnic" label="Applicant CNIC" required hint="Format: 35202-1234567-1" error={fieldErrors.applicantCnic}>
              <input
                id="applicantCnic"
                type="text"
                placeholder="35202-1234567-1"
                value={form.applicantCnic}
                onChange={(e) => setForm({ ...form, applicantCnic: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="mobileNumber" label="Mobile Number" required hint="Format: 03001234567" error={fieldErrors.mobileNumber}>
              <input
                id="mobileNumber"
                type="tel"
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="email" label="Email Address" hint="For email notifications if enabled">
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField id="address" label="Residential Address" required error={fieldErrors.address}>
                <input
                  id="address"
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </FormField>
            </div>
            <FormField id="residencyStatus" label="Residency Category (Paper Form)" required>
              <select
                id="residencyStatus"
                value={form.residencyStatus}
                onChange={(e) => setForm({ ...form, residencyStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Resident">Resident (Bahria Town Lahore)</option>
                <option value="NonResident">Non-Resident</option>
              </select>
            </FormField>
            <FormField id="guestCount" label={`Expected Guest Count (1–${policy?.maxGuests ?? POLICY_DEFAULTS.maxGuests})`} required error={fieldErrors.guestCount}>
              <input
                id="guestCount"
                type="number"
                min={1}
                max={policy?.maxGuests ?? POLICY_DEFAULTS.maxGuests}
                value={form.guestCount}
                onChange={(e) => setForm({ ...form, guestCount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
          </div>
        </Card>

        <Card title="2. Bride & Groom Disclosure">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="groomName" label="Groom Full Name" required error={fieldErrors.groomName}>
              <input
                id="groomName"
                type="text"
                value={form.groomName}
                onChange={(e) => setForm({ ...form, groomName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="groomMaritalStatus" label="Groom Marital Status" required>
              <select
                id="groomMaritalStatus"
                value={form.groomMaritalStatus}
                onChange={(e) => setForm({ ...form, groomMaritalStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Unmarried">Unmarried</option>
                <option value="Married">Married</option>
                <option value="Divorced">Divorced</option>
                <option value="Widowed">Widowed</option>
              </select>
            </FormField>
            <FormField id="brideName" label="Bride Full Name" required error={fieldErrors.brideName}>
              <input
                id="brideName"
                type="text"
                value={form.brideName}
                onChange={(e) => setForm({ ...form, brideName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="brideMaritalStatus" label="Bride Marital Status" required>
              <select
                id="brideMaritalStatus"
                value={form.brideMaritalStatus}
                onChange={(e) => setForm({ ...form, brideMaritalStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Unmarried">Unmarried</option>
                <option value="Divorced">Divorced</option>
                <option value="Widowed">Widowed</option>
              </select>
            </FormField>
            <div className="sm:col-span-2">
              <FormField id="recommendedBy" label="Recommended By (Optional / Pending O-09)">
                <input
                  id="recommendedBy"
                  type="text"
                  value={form.recommendedBy}
                  onChange={(e) => setForm({ ...form, recommendedBy: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </FormField>
            </div>
          </div>
        </Card>

        <Card title="3. Nikah Date & 30-Minute Slot Selection">
          {resubmitId
            ? <p className="text-sm text-slate-700">{selectedDate || '—'} • {selectedSlot?.startTime || '—'}–{selectedSlot?.endTime || '—'} (unchanged)</p>
            : <SlotPicker
                selectedDate={selectedDate}
                selectedSlot={selectedSlot}
                onSelectDate={setSelectedDate}
                onSelectSlot={setSelectedSlot}
                minAdvanceDays={policy?.minAdvanceDays ?? POLICY_DEFAULTS.minAdvanceDays}
              />}
          {fieldErrors.slot && <p className="mt-2 text-xs text-red-600 font-medium">{fieldErrors.slot}</p>}
        </Card>

        <Card title="4. Declaration & Consent">
          <label className="flex items-start gap-3 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.consentAccepted}
              onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-mosque-emerald"
            />
            <span>
              I confirm that both families mutually consent, all information is accurate, I accept the mosque Nikah rules
              (including the {policy?.maxGuests ?? POLICY_DEFAULTS.maxGuests}-guest cap and the applicable non-refundable booking fee),
              and consent to receiving application updates.
            </span>
          </label>
          {fieldErrors.consentAccepted && (
            <p className="mt-2 text-xs text-red-600 font-medium">{fieldErrors.consentAccepted}</p>
          )}

          <div className="mt-6 flex justify-end">
            <Button type="submit" size="lg" loading={submitting} disabled={loadingCorrection || policyLoading || !policy}>
              {resubmitId ? 'Resubmit Corrections' : 'Submit Application & Hold Slot (24h)'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
}
