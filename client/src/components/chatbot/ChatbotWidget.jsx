import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send, ShieldAlert, X } from 'lucide-react';
import { chatbotService } from '../../services/domainServices';
import { Alert, Button } from '../common/UIPrimitives';

export default function ChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Assalam-o-Alaikum. Ask me about mosque Nikah rules, required documents, fees, or booking schedules (English, Urdu, or Roman Urdu). I only answer from mosque-approved content.'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showEscalation, setShowEscalation] = useState(false);
  const [escContact, setEscContact] = useState('');
  const [escAppCode, setEscAppCode] = useState('');
  const [escStatus, setEscStatus] = useState(null);
  const [escalating, setEscalating] = useState(false);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    const updated = [...messages, { sender: 'user', text: trimmed }];
    setMessages(updated);
    setInput('');
    setLoading(true);
    try {
      const res = await chatbotService.ask({ message: trimmed });
      setMessages([
        ...updated,
        {
          sender: 'bot',
          text: res.answer,
          links: res.links || [],
          needsEscalation: res.needsEscalation
        }
      ]);
      if (res.needsEscalation) setShowEscalation(true);
    } catch (err) {
      setMessages([
        ...updated,
        {
          sender: 'bot',
          text: `Chatbot service unavailable (${err.message}). Please use human support escalation below.`,
          needsEscalation: true
        }
      ]);
      setShowEscalation(true);
    } finally {
      setLoading(false);
    }
  };

  const handleEscalate = async (e) => {
    e.preventDefault();
    setEscStatus(null);
    setEscalating(true);
    const lastQuestion = [...messages].reverse().find((m) => m.sender === 'user')?.text || 'General inquiry';
    try {
      await chatbotService.escalate({
        question: lastQuestion,
        conversationSummary: messages.slice(-6).map((m) => `${m.sender}: ${m.text}`).join('\n').slice(0, 2500),
        userContact: escContact,
        applicationCode: escAppCode || undefined
      });
      setEscStatus({ type: 'success', msg: 'Your request was saved for mosque staff follow-up.' });
      setShowEscalation(false);
    } catch (err) {
      setEscStatus({ type: 'error', msg: err.message });
    } finally {
      setEscalating(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open && (
        <Button onClick={() => setOpen(true)} className="rounded-full shadow-lg px-4 py-3">
          <MessageCircle className="h-5 w-5" />
          <span className="hidden sm:inline">Mosque FAQ Assistant</span>
        </Button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Mosque AI FAQ Assistant"
          className="w-[92vw] max-w-sm rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        >
          <div className="bg-mosque-emerald text-white px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Mosque FAQ Assistant</p>
              <p className="text-[11px] text-emerald-100">Approved mosque answers • English • اردو • Roman Urdu</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="rounded-lg p-1 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="bg-amber-50 border-b border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Do not share CNIC numbers, images, or payment proofs here. AI cannot approve or modify bookings.</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-slate-50">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3 py-2 text-xs leading-relaxed max-w-[88%] ${
                  m.sender === 'user'
                    ? 'ml-auto bg-mosque-emerald text-white'
                    : 'mr-auto bg-white border border-slate-200 text-slate-800'
                }`}
              >
                <p className="whitespace-pre-line">{m.text}</p>
                {m.links?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.links.map((lnk) => (
                      <Link key={lnk.to} to={lnk.to} className="underline font-medium text-mosque-emerald">
                        {lnk.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {escStatus && <Alert type={escStatus.type}>{escStatus.msg}</Alert>}

            {showEscalation && (
              <form onSubmit={handleEscalate} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-800">Escalate to Mosque Staff</p>
                <input
                  type="text"
                  required
                  maxLength={254}
                  placeholder="Your mobile/WhatsApp or email *"
                  value={escContact}
                  onChange={(e) => setEscContact(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Application code (optional)"
                  value={escAppCode}
                  onChange={(e) => setEscAppCode(e.target.value)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setShowEscalation(false)}>Cancel</Button>
                  <Button size="sm" type="submit" loading={escalating}>Send to Support</Button>
                </div>
              </form>
            )}
          </div>

          <div className="border-t border-slate-200 bg-white p-2.5 space-y-2">
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={500}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question..."
                aria-label="Ask a mosque Nikah question"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <Button size="sm" type="submit" loading={loading} aria-label="Send message">
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
            <div className="flex justify-between items-center text-[11px] text-slate-500 px-1">
              <button
                type="button"
                onClick={() => setShowEscalation(true)}
                className="text-mosque-emerald hover:underline font-medium"
              >
                Need human support? Escalate
              </button>
              <Link to="/faqs" className="hover:underline">View all FAQs</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
