import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { publicService } from '../../services/domainServices';
import { useLanguage } from '../../context/LanguageContext';
import { Alert, Card, EmptyState, LoadingState } from '../../components/common/UIPrimitives';

export default function FaqsPage() {
  const { lang } = useLanguage();
  const [faqs, setFaqs] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await publicService.getFaqs(lang);
      setFaqs(res.faqs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    loadFaqs();
  }, [loadFaqs]);

  const filtered = faqs.filter(
    (f) =>
      f.question.toLowerCase().includes(query.toLowerCase()) ||
      f.answer.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Frequently Asked Questions</h1>
        <p className="mt-1 text-sm text-slate-600">
          Answered strictly from mosque-approved knowledge sources.
        </p>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search approved FAQs..."
          aria-label="Search approved FAQs"
          className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-4 py-2 text-sm"
        />
      </div>

      {loading && <LoadingState message="Loading mosque-approved FAQs..." />}
      {error && (
        <Alert type="error" title="Could not load FAQs" onRetry={loadFaqs}>
          {error}
        </Alert>
      )}
      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          title="No matching FAQs found"
          description="Use the Mosque FAQ Assistant at the bottom-right corner to ask a question or escalate to human support."
        />
      )}
      {!loading && !error && filtered.length > 0 && (
        <div className="space-y-4">
          {filtered.map((item) => (
            <Card key={item._id} title={item.question} subtitle={item.category}>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{item.answer}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
