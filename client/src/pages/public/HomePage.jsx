import { Link } from 'react-router-dom';
import { CalendarCheck2, CheckCircle, Clock, FileText, ShieldCheck, Users } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { POLICY_DEFAULTS } from '../../constants/mosqueContent';
import { Button, Card } from '../../components/common/UIPrimitives';

export default function HomePage() {
  const { t } = useLanguage();

  const highlights = [
    { icon: Clock, title: '30-Minute Appointments', desc: 'Single-booking slots configured by mosque administration in Asia/Karachi.' },
    { icon: CalendarCheck2, title: '15-Day Advance Rule', desc: 'Requested dates must be at least 15 calendar days ahead (exceptions by Admin).' },
    { icon: Users, title: 'Maximum 50 Guests', desc: 'Strict guest cap to preserve mosque sanctity and hall capacity.' },
    { icon: ShieldCheck, title: 'PKR 1,000 Booking Fee', desc: 'Non-refundable fee verified manually by an Admin within 48h of approval.' }
  ];

  const steps = [
    'Review official mosque Nikah instructions & requirements.',
    'Submit online application & place a 24-hour slot hold.',
    'Receive approval & submit PKR 1,000 payment proof within 48 hours.',
    'Upload 8 CNIC copies (4 groom side, 4 bride side) for verification.',
    'Attend ceremony & download verified certificate from your portal.'
  ];

  return (
    <div className="space-y-12 pb-12">
      <section className="bg-gradient-to-br from-mosque-emerald to-emerald-950 text-white py-16 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl grid gap-10 lg:grid-cols-2 items-center">
          <div className="space-y-5">
            <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-amber-200">
              {POLICY_DEFAULTS.mosqueName}
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{t.heroTitle}</h1>
            <p className="text-emerald-100 text-sm sm:text-base leading-relaxed">{t.heroSubtitle}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/apply"><Button variant="gold" size="lg">{t.ctaBook}</Button></Link>
              <Link to="/instructions">
                <Button variant="secondary" size="lg">{t.ctaInstructions}</Button>
              </Link>
              <Link to="/dashboard">
                <Button variant="ghost" size="lg" className="text-white hover:bg-white/10">{t.ctaTrack}</Button>
              </Link>
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 p-6 space-y-4">
            <h2 className="text-base font-semibold text-amber-200 flex items-center gap-2">
              <FileText className="h-5 w-5" /> End-to-End Digital Process
            </h2>
            <ol className="space-y-3 text-sm text-emerald-50">
              {steps.map((step, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-slate-950 text-xs font-bold">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title}>
                <Icon className="h-7 w-7 text-mosque-emerald mb-3" />
                <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <Card
          title="Before You Apply"
          subtitle="Confirmed mosque policies (SRS v1.1)"
          action={<Link to="/instructions"><Button size="sm" variant="secondary">Full Rules</Button></Link>}
        >
          <div className="grid gap-3 md:grid-cols-2 text-sm text-slate-700">
            <p className="flex items-start gap-2">
              <CheckCircle className="h-4 w-4 text-mosque-emerald shrink-0 mt-1" />
              <span>Applicants cannot reschedule bookings directly; applicant cancellation immediately releases the slot.</span>
            </p>
            <p className="flex items-start gap-2">
              <CheckCircle className="h-4 w-4 text-mosque-emerald shrink-0 mt-1" />
              <span>CNIC documents &amp; payment proofs are stored privately and restricted to authorized mosque staff.</span>
            </p>
          </div>
        </Card>
      </section>
    </div>
  );
}
