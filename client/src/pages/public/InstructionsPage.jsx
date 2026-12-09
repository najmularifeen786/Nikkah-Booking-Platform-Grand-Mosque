import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { publicService } from '../../services/domainServices';
import { SOURCE_INSTRUCTIONS } from '../../constants/mosqueContent';
import { Alert, Button, Card } from '../../components/common/UIPrimitives';

export default function InstructionsPage() {
  const [instructions, setInstructions] = useState(SOURCE_INSTRUCTIONS);
  const [policyNote, setPolicyNote] = useState(null);

  useEffect(() => {
    publicService
      .getContent()
      .then((res) => {
        if (res.instructions?.length) setInstructions(res.instructions);
        setPolicyNote(res.approvalNotice || null);
      })
      .catch(() => {
        // Retain SRS-documented baseline instructions if backend is not yet started
      });
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Approved Mosque Nikah Instructions</h1>
        <p className="mt-1 text-sm text-slate-600">
          Based on the mosque’s official Nikah Instructions &amp; Application Form (SRS Section 4).
        </p>
      </div>

      <Alert type="warning" title="Mosque Administration Confirmation Notice (O-15)">
        {policyNote ||
          'Exact public wording for dress, photography, bags, children, and gender-area rules must receive final mosque administration sign-off prior to production launch.'}
      </Alert>

      <Card title="Mandatory Etiquette & Conditions">
        <ol className="space-y-3 list-decimal pl-5 text-sm text-slate-800 leading-relaxed">
          {instructions.map((rule, idx) => (
            <li key={idx}>{rule}</li>
          ))}
        </ol>
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap gap-3">
          <Link to="/apply"><Button>Proceed to Application</Button></Link>
          <Link to="/faqs"><Button variant="secondary">View FAQs</Button></Link>
        </div>
      </Card>
    </div>
  );
}
