import { Mail, MapPin, Phone } from 'lucide-react';
import { POLICY_DEFAULTS } from '../../constants/mosqueContent';
import { Alert, Card } from '../../components/common/UIPrimitives';

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Contact &amp; Mosque Support</h1>

      <Alert type="info" title="Support Channel Configuration Pending (O-12)">
        Official WhatsApp support number, email sender identity, and office timings will be populated once confirmed
        by mosque administration.
      </Alert>

      <div className="grid gap-5 md:grid-cols-3">
        <Card>
          <MapPin className="h-6 w-6 text-mosque-emerald mb-2" />
          <h2 className="text-sm font-semibold text-slate-900">Location</h2>
          <p className="mt-1 text-xs text-slate-600">{POLICY_DEFAULTS.mosqueName}</p>
        </Card>
        <Card>
          <Phone className="h-6 w-6 text-mosque-emerald mb-2" />
          <h2 className="text-sm font-semibold text-slate-900">WhatsApp / Phone Support</h2>
          <p className="mt-1 text-xs text-slate-600">[TO BE CONFIRMED: Official Mosque Support Number]</p>
        </Card>
        <Card>
          <Mail className="h-6 w-6 text-mosque-emerald mb-2" />
          <h2 className="text-sm font-semibold text-slate-900">Official Email</h2>
          <p className="mt-1 text-xs text-slate-600">[TO BE CONFIRMED: Official Mosque Email]</p>
        </Card>
      </div>
    </div>
  );
}
