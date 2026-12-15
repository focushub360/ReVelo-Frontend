import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock3, Mail } from 'lucide-react';
import { api } from '../../lib/api.js';

export function VerificationRequestButton({ enquiry }) {
  const [message, setMessage] = useState('');
  const queryClient = useQueryClient();
  const request = useMutation({
    mutationFn: () => api.post(`/enquiries/${enquiry._id}/request-verification`, { message: message || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enquiry-review', enquiry._id] });
      queryClient.invalidateQueries({ queryKey: ['enquiries'] });
    },
  });
  const status = enquiry.publicSubmission?.proofStatus || 'Not Requested';

  if (request.isSuccess || status === 'Requested') {
    return (
      <StatusSummary
        icon={Clock3}
        title="Waiting for seller"
        detail={`A secure upload request ${request.isSuccess ? 'was sent' : 'has been sent'} to ${enquiry.person?.email || 'the seller'}.`}
        tone="blue"
      >
        {request.data?.verificationUrl && (
          <a className="mt-2 inline-block text-sm font-semibold underline" href={request.data.verificationUrl} target="_blank" rel="noreferrer">
            Open local verification link
          </a>
        )}
      </StatusSummary>
    );
  }
  if (status === 'Submitted') {
    return <StatusSummary icon={Mail} title="Documents received" detail="Review the submitted files in this case." tone="amber" />;
  }
  if (status === 'Verified') {
    return <StatusSummary icon={CheckCircle2} title="Verification complete" detail="Continue with the physical intake workflow." tone="green" />;
  }
  if (status === 'Mismatch' || status === 'Rejected') {
    return (
      <StatusSummary
        icon={AlertCircle}
        title={status === 'Mismatch' ? 'Correction required' : 'Verification rejected'}
        detail="Review the document status and reason in this case."
        tone="red"
      />
    );
  }
  if (status === 'On Hold') {
    return <StatusSummary icon={Clock3} title="Verification on hold" detail="Review the case before continuing." tone="amber" />;
  }

  return (
    <div className="rounded-lg border border-[#e8dfc9] bg-[#fffdf8] p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-navy">Request proof documents</p>
          <p className="mt-1 text-sm leading-5 text-slate-600">
            Send a secure 7-day upload link to <span className="font-medium text-slate-700">{enquiry.person?.email || 'the seller'}</span>.
            This does not commit you to a purchase.
          </p>
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-medium text-slate-500">Add a personal note (optional)</summary>
            <textarea
              className="field mt-2 min-h-16"
              aria-label="Optional message to the seller"
              maxLength="1000"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Optional message to include in the request."
            />
          </details>
          {!enquiry.person?.email && <p className="mt-2 text-xs text-red-700">A seller email is required to send this request.</p>}
          {request.isError && (
            <p className="mt-2 text-xs text-red-700" role="alert">
              {request.error.response?.data?.error?.message || 'Unable to send the document request.'}
            </p>
          )}
        </div>
        <button
          className="btn-primary shrink-0 px-4 py-2.5"
          type="button"
          disabled={request.isPending || !enquiry.person?.email}
          onClick={() => request.mutate()}
        >
          <Mail size={16} />
          {request.isPending ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </div>
  );
}

function StatusSummary({ icon: Icon, title, detail, tone, children }) {
  const tones = {
    blue: 'text-blue-700',
    amber: 'text-amber-700',
    green: 'text-emerald-700',
    red: 'text-red-700',
  };
  return (
    <div className={`flex items-start gap-3 ${tones[tone]}`}>
      <Icon className="mt-0.5 shrink-0" size={18} />
      <div>
        <p className="font-bold">{title}</p>
        <p className="mt-0.5 text-sm text-slate-600">{detail}</p>
        {children}
      </div>
    </div>
  );
}
