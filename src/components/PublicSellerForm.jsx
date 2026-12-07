import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, LockKeyhole, X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import '../styles/publicSellerForm.css';

const contactKeys = new Set(['name', 'phone', 'email', 'line1', 'locality', 'city', 'state', 'postalCode']);
const vehicleKeys = new Set(['registration', 'make', 'model', 'year', 'fuelType', 'transmission', 'odometer', 'expectedPrice']);
const steps = [
  { title: 'Your details', copy: 'Tell us where your car is and how we can contact you.' },
  { title: 'Car details', copy: 'Share a few details about the vehicle you want to sell.' },
  { title: 'Ownership', copy: 'Add any final information and confirm your enquiry.' },
];

export default function PublicSellerForm() {
  const config = useQuery({ queryKey: ['public-sell-form'], queryFn: () => api.get('/public/sell-locations').then((response) => response.data), retry: false });
  const [step, setStep] = useState(0); const [locationId, setLocationId] = useState(''); const [answers, setAnswers] = useState({}); const [consent, setConsent] = useState(false); const [website, setWebsite] = useState(''); const [notice, setNotice] = useState(null); const [submission, setSubmission] = useState(null);
  const submissionStarted = useRef(false);
  const showNotice = (message) => setNotice({ message });
  useEffect(() => { document.title = 'Sell Your Used Car | ReVelo'; return () => { document.title = 'ReVelo'; }; }, []);
  const fields = config.data?.fields || []; const locations = config.data?.locations || [];
  const groups = useMemo(() => [
    fields.filter((field) => contactKeys.has(field.key)),
    fields.filter((field) => vehicleKeys.has(field.key)),
    fields.filter((field) => !contactKeys.has(field.key) && !vehicleKeys.has(field.key)),
  ], [fields]);
  const submit = useMutation({ mutationFn: () => api.post('/public/seller-enquiries', { locationId, answers, consentToContact: consent, website }), onSuccess: ({ data }) => setSubmission(data), onError: (requestError) => showNotice(requestError.response?.data?.error?.message || 'We could not submit your enquiry. Please try again.'), onSettled: () => { submissionStarted.current = false; } });
  const update = (key, value) => { setNotice(null); setAnswers((current) => ({ ...current, [key]: value })); };
  const updateLocation = (value) => { setNotice(null); setLocationId(value); };
  const validateStep = () => {
    if (step === 0 && !locationId) { showNotice('Choose your nearest location to continue.'); return false; }
    const invalidField = groups[step].find((field) => validateField(field, answers[field.key]));
    if (invalidField) { showNotice(validateField(invalidField, answers[invalidField.key])); return false; }
    return true;
  };
  const next = () => { if (!validateStep()) return; setNotice(null); setStep((current) => Math.min(current + 1, 2)); };
  const finish = (event) => { event.preventDefault(); if (submissionStarted.current || submit.isPending || submission) return; if (!validateStep()) return; if (!consent) return showNotice('Please confirm your consent before submitting.'); submissionStarted.current = true; submit.mutate(); };
  if (submission) return <ThankYou submission={submission} />;
  return (
    <main className="seller-form-page">
      <SellerFormHeader />
      <section className="seller-form-shell">
        <div className="seller-form-intro">
          <p className="seller-form-eyebrow">REVELO SELLER ENQUIRY</p>
          <h1>Tell us about your car.</h1>
          <p>Complete three short sections. Your entries stay here as you move between steps.</p>
        </div>
        {config.isLoading && <div className="seller-form-state" role="status">Loading the enquiry form…</div>}
        {config.isError && <div className="seller-form-state is-error" role="alert">The form is temporarily unavailable. Please try again later.</div>}
        {!config.isLoading && !config.isError && (
          <>
            <Progress current={step} onChange={(nextStep) => { setNotice(null); setStep(nextStep); }} />
            <form noValidate className="seller-form-card" onSubmit={finish}>
              <div className="seller-form-heading">
                <p>STEP {step + 1} OF 3</p>
                <h2>{steps[step].title}</h2>
                <span>{steps[step].copy}</span>
              </div>
              {notice && <FormNotice notice={notice} onClose={() => setNotice(null)} />}
              {step === 0 && <LocationPicker locations={locations} locationId={locationId} setLocationId={updateLocation} />}
              <div className="seller-form-fields">
                {groups[step].map((field) => (
                  <DynamicField key={field._id || field.key} field={field} value={answers[field.key]} onChange={update} />
                ))}
              </div>
              {step === 2 && (
                <div className="seller-form-declaration">
                  <div className="seller-form-proof-note">
                    <LockKeyhole size={16} />
                    <p>Any required proof will be requested later through a secure private step. Do not upload documents here.</p>
                  </div>
                  <label className="seller-form-consent">
                    <input type="checkbox" checked={consent} onChange={(event) => { setNotice(null); setConsent(event.target.checked); }} />
                    <span>I confirm these details are accurate to the best of my knowledge and consent to ReVelo contacting me.</span>
                  </label>
                </div>
              )}
              <input className="seller-form-honeypot" tabIndex="-1" autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} aria-hidden="true" />
              <div className="seller-form-actions">
                {step ? (
                  <button className="seller-form-back" type="button" onClick={() => { setNotice(null); setStep((current) => current - 1); }}>
                    <ArrowLeft size={16} /> Back
                  </button>
                ) : (
                  <Link className="seller-form-back" to="/sell-your-car">
                    <ArrowLeft size={16} /> Back to overview
                  </Link>
                )}
                {step < 2 ? (
                  <button className="seller-form-continue" type="button" onClick={next}>Continue <ArrowRight size={17} /></button>
                ) : (
                  <button className="seller-form-continue" disabled={submit.isPending || !locations.length}>
                    {submit.isPending ? 'Submitting…' : <>Submit enquiry <ArrowRight size={17} /></>}
                  </button>
                )}
              </div>
            </form>
          </>
        )}
      </section>
      <footer className="seller-form-footer">ReVelo · Used car selling enquiry</footer>
    </main>
  );
}
function SellerFormHeader() {
  return (
    <header className="seller-form-header">
      <Link to="/" className="seller-form-brand" aria-label="ReVelo home"><span>R</span>ReVelo</Link>
      <p>Sell your used car</p>
      <Link to="/sell-your-car" className="seller-form-help">Need help?</Link>
    </header>
  );
}
function Progress({ current, onChange }) {
  return (
    <ol className="seller-form-accordion" aria-label="Enquiry steps">
      {steps.map((item, index) => {
        const status = index < current ? 'is-complete' : index === current ? 'is-current' : 'is-upcoming';
        return (
          <li className={status} key={item.title}>
            <button type="button" className="seller-form-step" onClick={() => onChange(index)} disabled={index > current} aria-current={index === current ? 'step' : undefined}>
              <span className="seller-form-step-number">{index < current ? <Check size={15} /> : index + 1}</span>
              <strong>{item.title}</strong>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function LocationPicker({ locations, locationId, setLocationId }) {
  const selected = locations.find((location) => location.id === locationId);
  return (
    <div className="seller-form-location">
      <label className="seller-form-field">
        <span>Nearest ReVelo location <b>*</b></span>
        <select className="seller-form-control" value={locationId} onChange={(event) => setLocationId(event.target.value)} required>
          <option value="">Select a location</option>
          {locations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}
        </select>
      </label>
      <p className="seller-form-location-hint" aria-live="polite">{selected ? `Your enquiry will be routed to the team serving ${selected.label}.` : 'Choose the location nearest to you.'}</p>
      {!locations.length && <p className="seller-form-location-error">No public location is currently available.</p>}
    </div>
  );
}
function validateField(field, value) {
  const text = String(value ?? '').trim();
  if (field.required && !text) return `${field.label} is required.`;
  if (!text) return '';
  if (field.key === 'email' || field.type === 'email') {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text) ? '' : 'Enter a valid email address.';
  }
  if (field.type === 'tel' || /phone|mobile/i.test(field.key)) {
    const digits = text.replace(/\D/g, '');
    return /^\+?[0-9\s()-]+$/.test(text) && digits.length >= 7 && digits.length <= 15 ? '' : 'Enter a valid phone number with 7 to 15 digits.';
  }
  if (field.key === 'postalCode' && !/^\d{6}$/.test(text)) return 'Enter a valid 6-digit pincode.';
  if (field.key === 'registration' && !/[a-z0-9]/i.test(text)) return 'Enter a valid vehicle registration number.';
  if (field.type === 'number') {
    const number = Number(text);
    if (!Number.isFinite(number)) return `Enter a valid ${field.label.toLowerCase()}.`;
    if (['odometer', 'expectedPrice'].includes(field.key) && number < 0) return `${field.label} cannot be negative.`;
    if (field.key === 'year' && (!Number.isInteger(number) || number < 1900 || number > new Date().getFullYear() + 1)) return 'Enter a valid vehicle year.';
  }
  if (field.type === 'date' && Number.isNaN(Date.parse(text))) return `Enter a valid ${field.label.toLowerCase()}.`;
  if (field.type === 'select' && !(field.options || []).includes(text)) return `Choose a valid option for ${field.label.toLowerCase()}.`;
  return '';
}
function DynamicField({ field, value, onChange }) {
  const common = {
    className: 'seller-form-control',
    required: field.required,
    value: value ?? '',
    onChange: (event) => onChange(field.key, event.target.value),
  };
  const labelClass = `seller-form-field ${field.key === 'registration' || field.type === 'textarea' ? 'is-wide' : ''}`;
  return (
    <label className={labelClass}>
      <span>{field.label} {field.required && <b>*</b>}</span>
      {field.type === 'textarea' ? (
        <textarea {...common} />
      ) : field.type === 'select' ? (
        <select {...common}>
          <option value="">Select…</option>
          {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : field.type === 'boolean' ? (
        <select
          className="seller-form-control"
          required={field.required}
          value={value === undefined ? '' : String(value)}
          onChange={(event) => onChange(field.key, event.target.value === '' ? '' : event.target.value === 'true')}
        >
          <option value="">Select…</option>
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      ) : (
        <input {...common} type={field.type} />
      )}
    </label>
  );
}

function ThankYou({ submission }) {
  return (
    <main className="seller-form-page">
      <SellerFormHeader />
      <section className="seller-form-shell seller-form-shell-success">
        <article className="seller-form-success">
          <span className="seller-form-success-icon"><CheckCircle2 size={30} /></span>
          <p className="seller-form-eyebrow">ENQUIRY RECEIVED</p>
          <h1>Thanks — we have your details.</h1>
          <p className="seller-form-success-message">{submission.message}</p>
          <div className="seller-form-references">
            <div><span>Seller ID</span><strong>{submission.sellerReference}</strong></div>
            <div><span>Enquiry reference</span><strong>{submission.enquiryReference}</strong></div>
          </div>
          <p className="seller-form-next-step">Your chosen ReVelo location will review the enquiry and contact you about the next step.</p>
          <Link className="seller-form-continue" to="/sell-your-car">Back to sell your car <ArrowRight size={17} /></Link>
        </article>
      </section>
    </main>
  );
}
function FormNotice({ notice, onClose }) {
  return (
    <div className="seller-form-notice is-error" role="alert">
      <AlertCircle size={17} />
      <span>{notice.message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={onClose}><X size={16} /></button>
    </div>
  );
}
