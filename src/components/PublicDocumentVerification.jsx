import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, FileCheck2, FileText, LockKeyhole, Plus, ShieldCheck, Upload } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import reveloLogo from '../assets/revelo-logo.png';

const emptyOwner = () => ({ name: '', phone: '', address: '' });
const isDocumentUsable = (document) =>
  document && ['Submitted', 'Under Review', 'Verified'].includes(document.status);
const initialDetails = () => ({
  hasLoan: false,
  loanProvider: '',
  loanReference: '',
  outstandingAmount: '',
  previousOwners: [emptyOwner()],
});

export default function PublicDocumentVerification() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const completedFromUrl = params.get('complete') === '1';
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState({});
  const [details, setDetails] = useState(initialDetails);
  const [loadedDetails, setLoadedDetails] = useState(false);
  const [detailsSubmitted, setDetailsSubmitted] = useState(false);

  const request = useQuery({
    queryKey: ['public-verification', token],
    queryFn: () => api.get(`/public/verification/${token}`).then((response) => response.data),
    enabled: Boolean(token),
    retry: false,
  });

  const upload = useMutation({
    mutationFn: ({ category, file, expiryDate }) => {
      const data = new FormData();
      data.append('category', category);
      data.append('file', file);
      data.append('consent', 'true');
      if (expiryDate) data.append('expiryDate', expiryDate);
      return api.post(`/public/verification/${token}/documents`, data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['public-verification', token] }),
  });

  const saveDetails = useMutation({
    mutationFn: () =>
      api.put(`/public/verification/${token}/details`, {
        ...details,
        outstandingAmount: details.outstandingAmount === '' ? null : Number(details.outstandingAmount),
      }),
    onSuccess: () => {
      setDetailsSubmitted(true);
      queryClient.invalidateQueries({ queryKey: ['public-verification', token] });
    },
  });

  const submitVerification = useMutation({
    mutationFn: () => api.post(`/public/verification/${token}/complete`),
    onSuccess: () => navigate('/verify-documents?complete=1', { replace: true }),
  });

  useEffect(() => {
    const declaration = request.data?.request?.declaration;
    if (!declaration || loadedDetails) return;

    setDetails({
      hasLoan: Boolean(declaration.hasLoan),
      loanProvider: declaration.loanProvider || '',
      loanReference: declaration.loanReference || '',
      outstandingAmount: declaration.outstandingAmount ?? '',
      previousOwners: declaration.previousOwners?.length
        ? declaration.previousOwners.map((owner) => ({
            name: owner.name || '',
            phone: owner.phone || '',
            address: owner.address || '',
          }))
        : [emptyOwner()],
    });
    setDetailsSubmitted(Boolean(declaration.submittedAt));
    setLoadedDetails(true);
  }, [request.data, loadedDetails]);

  const requirements = request.data?.request?.requirements || [];
  const documents = request.data?.documents || [];
  const latestDocuments = new Map();
  documents.forEach((document) => {
    if (!latestDocuments.has(document.category)) latestDocuments.set(document.category, document);
  });
  const completedCount = requirements.filter((requirement) => {
    const latest = latestDocuments.get(requirement.category);
    return isDocumentUsable(latest);
  }).length;
  const missingRequired = requirements.filter((requirement) => {
    if (requirement.required === false) return false;
    const latest = latestDocuments.get(requirement.category);
    return !isDocumentUsable(latest);
  });
  const hasSellerDetails = details.hasLoan || details.previousOwners.some((owner) =>
    (owner.name || '').trim() || (owner.phone || '').trim() || (owner.address || '').trim()
  );
  const sellerDetailsNeedSave = hasSellerDetails && !detailsSubmitted;
  const updateUpload = (category, key, value) =>
    setUploads((current) => ({ ...current, [category]: { ...current[category], [key]: value } }));
  const updateDetails = (key, value) => {
    setDetailsSubmitted(false);
    setDetails((current) => ({ ...current, [key]: value }));
  };
  const updateOwner = (index, key, value) => {
    setDetailsSubmitted(false);
    setDetails((current) => ({
      ...current,
      previousOwners: current.previousOwners.map((owner, ownerIndex) =>
        ownerIndex === index ? { ...owner, [key]: value } : owner
      ),
    }));
  };

  if (completedFromUrl || request.data?.completed) {
    return (
      <Page>
        <section className="mx-auto mt-12 max-w-2xl rounded-2xl border border-emerald-200 bg-white p-7 text-center shadow-sm">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 size={34} />
          </span>
          <p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-[#765500]">Verification submitted</p>
          <h1 className="mt-2 text-2xl font-bold text-[#242321]">Thank you. You’re all done.</h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-600">
            Your documents and details have been sent securely. The verification link is now closed, and the
            dealership team will review your submission.
          </p>
          <p className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#f3e8c8] px-4 py-2 text-sm font-semibold text-[#765500]">
            <LockKeyhole size={16} />
            You may close this page.
          </p>
        </section>
      </Page>
    );
  }

  if (request.isLoading) {
    return (
      <Page>
        <section className="mt-8 rounded-2xl border border-[#e8e3d8] bg-white p-8 text-slate-600 shadow-sm">
          Opening your secure verification request…
        </section>
      </Page>
    );
  }

  if (request.isError || !token) {
    return (
      <Page>
        <section className="mt-8 rounded-2xl border border-[#e8e3d8] bg-white p-8 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-1 shrink-0 text-[#a34c3b]" />
            <div>
              <h1 className="text-xl font-bold text-[#242321]">This link is unavailable</h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                The verification link may be invalid or expired. Please contact the ReVelo team that sent the email.
              </p>
            </div>
          </div>
        </section>
      </Page>
    );
  }

  const expiresAt = new Date(request.data.request.expiresAt);

  return (
    <Page>
      <section className="mt-8 rounded-2xl border border-[#e5d7b5] bg-[#fffdf8] p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#765500]">Seller verification</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#242321]">
              Verify your vehicle
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Upload the requested documents and share any applicable ownership or loan details.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#f3e8c8] px-3 py-2 text-sm font-semibold text-[#765500]">
            <LockKeyhole size={16} />
            Link expires {expiresAt.toLocaleDateString()}
          </div>
        </div>
        <div className="mt-6 grid gap-3 border-t border-[#e8e3d8] pt-5">
          <ProgressItem
            icon={FileCheck2}
            label="Requested documents"
            value={`${completedCount} of ${requirements.length} uploaded`}
          />
          <ProgressItem
            icon={ShieldCheck}
            label="Seller details"
            value={detailsSubmitted ? 'Saved securely' : 'Optional unless they apply'}
          />
        </div>
      </section>

      <div className="mt-6 grid items-start gap-6">
        <section className="rounded-2xl border border-[#e8e3d8] bg-white p-5 shadow-sm">
          <SectionTitle
            icon={FileText}
            title="Your documents"
            description="Upload each item separately. PDF, JPEG, or PNG files up to 10 MB."
          />
          <div className="mt-5 grid gap-4">
            {requirements.length ? (
              requirements.map((requirement) => {
                const previous = latestDocuments.get(requirement.category);
                return (
                  <DocumentCard
                    key={requirement.category}
                    requirement={requirement}
                    submitted={Boolean(isDocumentUsable(previous))}
                    correctionReason={
                      previous && !isDocumentUsable(previous)
                        ? previous.reviewReason || 'Please upload a replacement document.'
                        : ''
                    }
                    value={uploads[requirement.category] || {}}
                    onChange={(key, value) => updateUpload(requirement.category, key, value)}
                    onUpload={() =>
                      upload.mutate({
                        category: requirement.category,
                        ...(uploads[requirement.category] || {}),
                      })
                    }
                    uploading={upload.isPending && upload.variables?.category === requirement.category}
                    error={
                      upload.isError && upload.variables?.category === requirement.category
                        ? upload.error.response?.data?.error?.message || 'Upload failed. Please try again.'
                        : ''
                    }
                  />
                );
              })
            ) : (
              <p className="rounded-xl border border-dashed border-[#d8d2c4] bg-[#fbf8f0] p-5 text-sm text-slate-600">
                No documents are listed for this request. Please contact the dealership that sent the link.
              </p>
            )}
          </div>
        </section>

        <aside className="grid gap-5">
          <section className="rounded-2xl border border-[#e8e3d8] bg-white p-5 shadow-sm">
            <SectionTitle
              icon={ShieldCheck}
              title="Seller details"
              description="Only complete the sections that apply to this vehicle."
            />
            <div className="mt-5 rounded-xl border border-[#dbe5ed] bg-[#f5f8fa] p-4">
              <p className="text-sm font-semibold text-[#416782]">
                Your documents are stored privately and used only for vehicle verification. Aadhaar is requested
                on this secure page, not on the public form.
              </p>
            </div>

            <div className="mt-6">
              <p className="text-sm font-bold text-[#242321]">Active loan or hypothecation?</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {[
                  { value: true, label: 'Yes, there is a loan' },
                  { value: false, label: 'No active loan' },
                ].map((option) => (
                  <label
                    key={option.label}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm ${
                      details.hasLoan === option.value
                        ? 'border-[#d4a72c] bg-[#fffaf0] text-[#765500]'
                        : 'border-[#e8e3d8] bg-white text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="hasLoan"
                      className="mt-0.5 accent-[#b8892f]"
                      checked={details.hasLoan === option.value}
                      onChange={() => updateDetails('hasLoan', option.value)}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {details.hasLoan && (
              <div className="mt-4 grid gap-4">
                <Field
                  label="Loan provider or bank"
                  value={details.loanProvider}
                  onChange={(value) => updateDetails('loanProvider', value)}
                />
                <Field
                  label="Loan account or reference number"
                  value={details.loanReference}
                  onChange={(value) => updateDetails('loanReference', value)}
                />
                <Field
                  label="Outstanding amount (if known)"
                  type="number"
                  value={details.outstandingAmount}
                  onChange={(value) => updateDetails('outstandingAmount', value)}
                />
              </div>
            )}

            <div className="mt-7 border-t border-[#e8e3d8] pt-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#242321]">Previous owners</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Optional. Add owners before the current registered seller.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary shrink-0 px-3 py-2 text-xs"
                  onClick={() =>
                    updateDetails('previousOwners', [...details.previousOwners, emptyOwner()])
                  }
                >
                  <Plus size={15} />
                  Add owner
                </button>
              </div>
              <div className="mt-4 grid gap-3">
                {details.previousOwners.map((owner, index) => (
                  <div className="rounded-xl border border-[#e8e3d8] bg-[#fbf8f0] p-4" key={index}>
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#765500]">
                      Previous owner {index + 1}
                    </p>
                    <div className="grid gap-3">
                      <Field
                        label="Full name"
                        value={owner.name}
                        onChange={(value) => updateOwner(index, 'name', value)}
                      />
                      <Field
                        label="Mobile number"
                        type="tel"
                        value={owner.phone}
                        onChange={(value) => updateOwner(index, 'phone', value)}
                      />
                      <Field
                        label="Address"
                        value={owner.address}
                        onChange={(value) => updateOwner(index, 'address', value)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {saveDetails.isError && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
                {saveDetails.error.response?.data?.error?.message || 'Details could not be saved.'}
              </p>
            )}
            {detailsSubmitted && (
              <p className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">
                <CheckCircle2 size={17} />
                Details saved securely.
              </p>
            )}
            <button
              className="btn-primary mt-5 w-full justify-center px-5 py-3"
              disabled={saveDetails.isPending || detailsSubmitted}
              onClick={() => saveDetails.mutate()}
            >
              {saveDetails.isPending ? 'Saving details…' : detailsSubmitted ? 'Details saved' : 'Save seller details'}
            </button>
          </section>
        </aside>
      </div>

      <section className="mt-6 flex flex-col gap-4 rounded-2xl border border-[#e5d7b5] bg-[#fffdf8] p-5 shadow-sm">
        <div>
          <h2 className="font-bold text-[#242321]">Ready to submit?</h2>
          <p className="mt-1 text-sm text-slate-600">
            {missingRequired.length
              ? `Upload the remaining required documents: ${missingRequired.map((item) => item.category).join(', ')}.`
              : sellerDetailsNeedSave
                ? 'Save the seller details you entered before submitting.'
              : 'Your required documents are complete. Submit them securely for review.'}
          </p>
          {submitVerification.isError && (
            <p className="mt-2 text-sm text-red-700" role="alert">
              {submitVerification.error.response?.data?.error?.message || 'Submission failed. Please try again.'}
            </p>
          )}
        </div>
        <button
          className="btn-primary shrink-0 justify-center px-5 py-3"
          disabled={missingRequired.length > 0 || sellerDetailsNeedSave || submitVerification.isPending}
          onClick={() => submitVerification.mutate()}
        >
          {submitVerification.isPending ? 'Submitting…' : 'Submit for verification'}
        </button>
      </section>

      <p className="pb-8 pt-5 text-center text-xs text-slate-500">
        Need help with this request? Contact the dealership that sent the email.
      </p>
    </Page>
  );
}

function Page({ children }) {
  return (
    <main className="public-verification-page min-h-screen bg-[#f7f4ec] px-4 py-6">
      <div className="mx-auto w-full max-w-[440px]">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={reveloLogo} alt="ReVelo" className="h-10 w-10 object-contain" />
            <span className="text-lg font-bold text-[#242321]">ReVelo</span>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#d8d2c4] bg-white px-3 py-2 text-xs font-semibold text-[#765500]">
            <LockKeyhole size={14} />
            Secure upload
          </span>
        </header>
        {children}
      </div>
    </main>
  );
}

function ProgressItem({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#f3e8c8] text-[#765500]">
        <Icon size={17} />
      </span>
      <span>
        <span className="block text-xs text-slate-500">{label}</span>
        <span className="mt-0.5 block text-sm font-semibold text-[#242321]">{value}</span>
      </span>
    </div>
  );
}

function SectionTitle({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#f3e8c8] text-[#765500]">
        <Icon size={17} />
      </span>
      <div>
        <h2 className="text-lg font-bold text-[#242321]">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function Field({ label, type = 'text', value, onChange }) {
  return (
    <label className="block text-xs font-semibold text-slate-600">
      {label}
      <input
        className="field mt-2 w-full"
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function DocumentCard({ requirement, submitted, correctionReason, value, onChange, onUpload, uploading, error }) {
  return (
    <article className="rounded-xl border border-[#dbe5ed] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold text-[#242321]">{requirement.category}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">{requirement.description}</p>
        </div>
        {submitted ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
            <CheckCircle2 size={14} />
            Uploaded
          </span>
        ) : (
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
              correctionReason
                ? 'bg-red-50 text-red-700'
                : requirement.required === false
                  ? 'bg-slate-100 text-slate-600'
                  : 'bg-[#fff4df] text-[#8b5a0a]'
            }`}
          >
            {correctionReason ? 'Correction needed' : requirement.required === false ? 'Optional' : 'Required'}
          </span>
        )}
      </div>

      {correctionReason && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">
          <strong>Correction needed:</strong> {correctionReason}
        </p>
      )}

      {!submitted && (
        <div className="mt-4 grid gap-3">
          <label className="block min-w-0 text-xs font-semibold text-slate-600">
            Choose {requirement.category}
            <span className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-[#cfc7b8] bg-[#fffdf8] px-3 text-sm font-medium text-[#765500] hover:border-[#d4a72c]">
              <Upload size={16} className="shrink-0" />
              <span className="truncate">{value.file?.name || 'Choose a file'}</span>
            </span>
            <input
              className="sr-only"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={(event) => onChange('file', event.target.files?.[0] || null)}
            />
          </label>
          {requirement.requiresExpiry ? (
            <label className="block text-xs font-semibold text-slate-600">
              Expiry date
              <input
                className="field mt-2 w-full"
                type="date"
                value={value.expiryDate || ''}
                onChange={(event) => onChange('expiryDate', event.target.value)}
              />
            </label>
          ) : (
            <div />
          )}
          <button
            className="btn-primary min-h-11 justify-center px-4 py-2.5"
            type="button"
            disabled={!value.file || uploading}
            onClick={onUpload}
          >
            {uploading ? 'Uploading…' : correctionReason ? 'Replace file' : 'Upload'}
          </button>
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
