import { useCallback, useEffect, useState } from 'react';
import { adminService } from '../../services/domainServices';
import { Alert, Button, Card, EmptyState, LoadingState, StatusBadge } from '../../components/common/UIPrimitives';

export default function AdminKnowledgeEscalationsPage() {
  const [knowledge, setKnowledge] = useState([]);
  const [escalations, setEscalations] = useState([]);
  const [form, setForm] = useState({ category: 'General', language: 'en', question: '', answer: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [message, setMessage] = useState(null);
  const [workingId, setWorkingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [kbRes, escRes] = await Promise.all([adminService.getKnowledge(), adminService.getEscalations()]);
      setKnowledge(kbRes.entries || []);
      setEscalations(escRes.escalations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addEntry = async (e) => {
    e.preventDefault();
    setActionError(null);
    setMessage(null);
    setWorkingId('new-entry');
    try {
      await adminService.createKnowledge(form);
      setForm({ category: 'General', language: 'en', question: '', answer: '' });
      setMessage('Approved FAQ entry published. The public assistant can now retrieve it.');
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWorkingId(null);
    }
  };

  const toggleKnowledge = async (entry) => {
    setWorkingId(entry._id);
    setActionError(null);
    setMessage(null);
    try {
      await adminService.updateKnowledge(entry._id, { isActive: !entry.isActive });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWorkingId(null);
    }
  };

  const updateEscalation = async (escalation, status) => {
    setWorkingId(escalation._id);
    setActionError(null);
    setMessage(null);
    try {
      await adminService.updateEscalation(escalation._id, { status });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWorkingId(null);
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <Alert type="error" onRetry={load}>{error}</Alert>;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Approved Chatbot Knowledge &amp; Escalations</h1>
      {actionError && <Alert type="error">{actionError}</Alert>}
      {message && <Alert type="success">{message}</Alert>}
      <Alert type="info">
        Only active entries written and published by Admin are used by the public FAQ page and assistant.
        Unsupported questions are not guessed; they can be sent here for human follow-up.
      </Alert>

      <Card title="Add Approved FAQ Entry">
        <form onSubmit={addEntry} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="Instructions">Instructions</option>
              <option value="BookingPolicy">BookingPolicy</option>
              <option value="Payments">Payments</option>
              <option value="Documents">Documents</option>
              <option value="General">General</option>
            </select>
            <select
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="en">English</option>
              <option value="ur">Urdu</option>
              <option value="roman-ur">Roman Urdu</option>
            </select>
          </div>
          <input
            type="text"
            required
            placeholder="Approved Question"
            value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={3}
            required
            placeholder="Approved Mosque Answer"
            value={form.answer}
            onChange={(e) => setForm({ ...form, answer: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" loading={workingId === 'new-entry'} disabled={Boolean(workingId)}>Publish Approved Entry</Button>
        </form>
      </Card>

      <Card title="Approved Knowledge Base Entries">
        <div className="space-y-2 text-xs">
          {knowledge.length === 0 && (
            <EmptyState title="No approved FAQ entries yet" description="Add mosque-approved answers above to enable public FAQ answers." />
          )}
          {knowledge.map((k) => (
            <div key={k._id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2">
              <div>
                <p className="font-semibold">{k.question} ({k.language})</p>
                <p className="text-slate-600">{k.answer}</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={Boolean(workingId)}
                loading={workingId === k._id}
                onClick={() => toggleKnowledge(k)}
              >
                {k.isActive ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Human Support Escalations">
        <div className="space-y-2 text-xs">
          {escalations.length === 0 && (
            <EmptyState title="No support escalations" description="Questions that are not covered by approved content will appear here." />
          )}
          {escalations.map((esc) => (
            <div key={esc._id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
              <div>
                <p className="font-semibold">{esc.question}</p>
                <p className="text-slate-600">Contact: {esc.userContact || '—'} • App: {esc.applicationCode || '—'}</p>
                {esc.conversationSummary && <p className="mt-1 whitespace-pre-line text-slate-500">{esc.conversationSummary}</p>}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge value={esc.status} />
                {esc.status === 'Open' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={Boolean(workingId)}
                    loading={workingId === esc._id}
                    onClick={() => updateEscalation(esc, 'InProgress')}
                  >
                    Mark In Progress
                  </Button>
                )}
                {esc.status !== 'Resolved' && (
                  <Button
                    size="sm"
                    disabled={Boolean(workingId)}
                    loading={workingId === esc._id}
                    onClick={() => updateEscalation(esc, 'Resolved')}
                  >
                    Resolve
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
