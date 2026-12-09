import { useState } from 'react';
import { Download } from 'lucide-react';
import { adminService } from '../../services/domainServices';
import { Alert, Button, Card } from '../../components/common/UIPrimitives';

const reportFields = [
  ['applications', 'Total applications submitted'],
  ['approved', 'Applications approved'],
  ['rejected', 'Applications rejected'],
  ['expired', 'Applications expired'],
  ['cancelled', 'Applications cancelled'],
  ['verifiedPayments', 'Payments verified'],
  ['pendingPayments', 'Payments awaiting review or submission'],
  ['rescheduled', 'Bookings rescheduled'],
  ['completedNikah', 'Nikah ceremonies completed'],
  ['certificatesPending', 'Certificates awaiting arrival']
];

export default function AdminReportsAuditPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);

  const runReport = async () => {
    setError(null);
    if (!from || !to) {
      setError('Select both a start date and an end date.');
      return;
    }
    try {
      const [repRes, logRes] = await Promise.all([
        adminService.getReports(from, to),
        adminService.getAuditLogs({ from, to })
      ]);
      setReport(repRes.report);
      setLogs(logRes.logs || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExport = async (format) => {
    setError(null);
    if (!from || !to) {
      setError('Select both a start date and an end date before exporting.');
      return;
    }
    try {
      const blob = await adminService.exportReport(from, to, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nikah-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Reports &amp; Audit History</h1>
      {error && <Alert type="error">{error}</Alert>}
      <Card title="Date-Range Report & Safe Export (CNICs Restricted)">
        <div className="flex flex-wrap items-end gap-3">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <Button onClick={runReport}>Generate Report</Button>
          <Button variant="secondary" onClick={() => handleExport('csv')}><Download className="h-4 w-4" /> CSV</Button>
          <Button variant="secondary" onClick={() => handleExport('pdf')}><Download className="h-4 w-4" /> PDF</Button>
        </div>
        {report && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Report Summary: {from} to {to}
            </h3>
            <ul className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
              {reportFields.map(([key, label]) => (
                <li key={key}>
                  <strong>{label}:</strong> {report[key] ?? 0}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card title="Recent Audit History">
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">Run report to load matching audit history.</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {logs.map((l) => (
              <li key={l._id} className="border-b border-slate-100 pb-1.5">
                <strong>{l.action}</strong> ({l.domain}) — {l.actorRole} • {l.reason || '—'}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
