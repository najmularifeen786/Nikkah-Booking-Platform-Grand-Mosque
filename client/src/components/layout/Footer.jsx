import { Link } from 'react-router-dom';
import { POLICY_DEFAULTS } from '../../constants/mosqueContent';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white mt-16">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{POLICY_DEFAULTS.mosqueName}</h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Official Nikah Booking &amp; Management Portal. All dates and deadlines operate in{' '}
              <strong>{POLICY_DEFAULTS.timezone}</strong> timezone.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Quick Links</h4>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
              <li><Link to="/instructions" className="hover:text-mosque-emerald">Mosque Nikah Instructions</Link></li>
              <li><Link to="/apply" className="hover:text-mosque-emerald">Online Application &amp; Slot Booking</Link></li>
              <li><Link to="/faqs" className="hover:text-mosque-emerald">Approved FAQs</Link></li>
              <li><Link to="/contact" className="hover:text-mosque-emerald">Mosque Support &amp; Contact</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Policy Notice</h4>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Standard slot: 30 min • Minimum advance: 15 calendar days • Max guests: 50 • Booking fee: PKR 1,000
              (non-refundable). Public wording &amp; contact channels pending final mosque sign-off (O-12, O-15).
            </p>
          </div>
        </div>
        <div className="mt-8 border-t border-slate-100 pt-4 text-xs text-slate-400 flex flex-wrap justify-between gap-2">
          <span>&copy; {new Date().getFullYear()} {POLICY_DEFAULTS.mosqueName}</span>
          <span>SRS v1.1 Compliant MERN Architecture</span>
        </div>
      </div>
    </footer>
  );
}
