import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CarFront, ClipboardCheck, FileCheck2, Search, SlidersHorizontal, UserRound, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHero } from '../components/layout/PageHero.jsx';
import { display, recordColumns, recordEditing } from './records/recordConfig.js';
import { RecordActions } from '../components/records/RecordActions.jsx';
import { ParkingYardBoard } from '../components/records/ParkingYardBoard.jsx';
import { AcquisitionSellerOffers } from '../components/records/AcquisitionSellerOffers.jsx';
import { ReviewBlock, yesNo } from '../components/records/ReviewBlock.jsx';
import { VerificationRequestButton } from '../components/records/VerificationRequestButton.jsx';

export function Records({ title, endpoint, onAddSpace, canManageVehicles = false, canConfigureParking = false }) {
  const [selectedEnquiryId, setSelectedEnquiryId] = useState('');
  const closeSelectedEnquiry = useCallback(() => setSelectedEnquiryId(''), []);
  const [enquiryPage, setEnquiryPage] = useState(1);
  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiryFrom, setEnquiryFrom] = useState('');
  const [enquiryTo, setEnquiryTo] = useState('');
  const [debouncedEnquirySearch, setDebouncedEnquirySearch] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [tableStatus, setTableStatus] = useState('All statuses');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedEnquirySearch(enquirySearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [enquirySearch]);
  const enquiryDateRangeInvalid = Boolean(enquiryFrom && enquiryTo && enquiryFrom > enquiryTo);
  const q = useQuery({
    queryKey: [
      endpoint,
      endpoint === 'enquiries'
        ? { page: enquiryPage, search: debouncedEnquirySearch, from: enquiryFrom, to: enquiryTo }
        : null,
    ],
    queryFn: () =>
      api
        .get(`/${endpoint}`, {
          params: endpoint === 'parking/slots'
            ? { limit: 100 }
            : endpoint === 'enquiries'
              ? {
                  page: enquiryPage,
                  limit: 20,
                  ...(debouncedEnquirySearch ? { search: debouncedEnquirySearch } : {}),
                  ...(enquiryFrom ? { from: enquiryFrom } : {}),
                  ...(enquiryTo ? { to: enquiryTo } : {}),
                }
              : undefined,
        })
        .then((r) => r.data),
    retry: false,
    enabled: endpoint !== 'parking/slots' && !enquiryDateRangeInvalid,
  });
  const enquiryDetail = useQuery({
    queryKey: ['enquiry-review', selectedEnquiryId],
    queryFn: () => api.get(`/enquiries/${selectedEnquiryId}`).then((response) => response.data),
    enabled: endpoint === 'enquiries' && Boolean(selectedEnquiryId),
    retry: false,
  });
  const rows = Array.isArray(q.data) ? q.data : q.data?.items || [];
  const hasActions = Boolean(recordEditing[endpoint]) || endpoint === 'enquiries';
  const columns =
    endpoint === 'enquiries'
      ? [
          ...recordEditing.enquiries.fields.map(([key, label]) => [key, label]),
          ['vehicle', 'Vehicle enquiry raised for'],
        ]
      : endpoint === 'work-orders'
        ? [['vehicle', 'Vehicle'], ...recordEditing['work-orders'].fields.map(([key, label]) => [key, label])]
        : recordEditing[endpoint]?.fields.map(([key, label]) => [key, label]) ||
        recordColumns[endpoint] || [
          ['createdAt', 'Created'],
          ['status', 'Status'],
        ];
  const active = rows.filter((row) =>
    ['Open', 'Assigned', 'In Progress', 'Occupied', 'Reserved', 'Active'].includes(row.status)
  ).length;
  const statusOptions = [...new Set(rows.map((row) => row.status || row.lifecycle).filter(Boolean))].sort();
  const visibleRows = rows.filter((row) => {
    const recordText = JSON.stringify(row).toLowerCase();
    const status = row.status || row.lifecycle || '';
    return recordText.includes(tableSearch.trim().toLowerCase()) && (tableStatus === 'All statuses' || status === tableStatus);
  });
  if (endpoint === 'parking/slots')
    return (
      <ParkingYardBoard
        title={title}
        rows={rows}
        onAddSpace={onAddSpace}
        canConfigure={canConfigureParking}
      />
    );
  if (endpoint === 'enquiries')
    return <SellerEnquiryQueue rows={rows} total={q.data?.total ?? rows.length} newCount={q.data?.newCount ?? 0} page={q.data?.page || enquiryPage} pages={q.data?.pages || 1} loading={q.isLoading} error={q.error} rangeInvalid={enquiryDateRangeInvalid} search={enquirySearch} from={enquiryFrom} to={enquiryTo} onSearch={(value) => { setEnquirySearch(value); setEnquiryPage(1); }} onFrom={(value) => { setEnquiryFrom(value); setEnquiryPage(1); }} onTo={(value) => { setEnquiryTo(value); setEnquiryPage(1); }} onClearFilters={() => { setEnquirySearch(''); setDebouncedEnquirySearch(''); setEnquiryFrom(''); setEnquiryTo(''); setEnquiryPage(1); }} selectedId={selectedEnquiryId} onSelect={setSelectedEnquiryId} onPage={setEnquiryPage} detail={enquiryDetail} onClose={closeSelectedEnquiry} />;
  return (
    <>
      <PageHero
        eyebrow="Operational register"
        title={title}
        description="Review live dealership records, current workflow states, and authorised operational context."
      >
        <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right backdrop-blur">
          <p className="text-xs text-slate-200">Records shown</p>
          <p className="text-2xl font-bold">{q.data?.total ?? rows.length}</p>
        </div>
      </PageHero>
      {q.isLoading && <div className="card mt-6 p-6 text-slate-500">Loading live records…</div>}
      {q.isError && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
          {q.error?.response?.data?.error?.message || 'Unable to load records.'}
        </div>
      )}
      {!q.isLoading && !q.isError && (
        <>
          {endpoint === 'sales' && <AcquisitionSellerOffers />}
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="card p-4">
              <p className="text-xs font-bold uppercase tracking-[.1em] text-slate-500">Total records</p>
              <p className="mt-2 text-2xl font-bold text-navy">{q.data?.total ?? rows.length}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-bold uppercase tracking-[.1em] text-slate-500">Active now</p>
              <p className="mt-2 text-2xl font-bold text-navy">{active}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-bold uppercase tracking-[.1em] text-slate-500">Latest update</p>
              <p className="mt-2 text-base font-bold text-navy">
                {rows[0]?.updatedAt ? new Date(rows[0].updatedAt).toLocaleDateString() : '—'}
              </p>
            </div>
          </div>
          <div className="card mt-6 overflow-auto">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-bold text-navy">Authorised records</h2>
                <p className="mt-1 text-xs text-slate-500">Live data from your secured workspace</p>
              </div>
              <span className="rounded-full bg-[#eef7dc] px-3 py-1 text-xs font-semibold text-[#457412]">
                Live register
              </span>
            </div>
            <div className="record-table-toolbar">
              <label className="record-search"><Search size={17}/><input value={tableSearch} onChange={(event) => setTableSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}`} aria-label={`Search ${title.toLowerCase()}`}/></label>
              <label className="record-filter"><SlidersHorizontal size={16}/><select value={tableStatus} onChange={(event) => setTableStatus(event.target.value)} aria-label={`Filter ${title.toLowerCase()} by status`}><option>All statuses</option>{statusOptions.map((status) => <option key={status}>{status}</option>)}</select></label>
            </div>
            <div className="table-scroll overflow-x-auto"><table className="table">
              <thead>
                <tr>
                  {columns.map(([, label]) => (
                    <th key={label} scope="col">{label}</th>
                  ))}
                  {endpoint === 'enquiries' && <th scope="col">Review</th>}
                  {recordEditing[endpoint] && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {visibleRows.length ? (
                  visibleRows.map((row, index) => (
                    <tr key={row._id || index}>
                      {columns.map(([key]) => (
                        <td key={key}>
                          <span
                            className={
                              key === 'status' || key === 'lifecycle'
                                ? 'badge bg-slate-100 text-slate-700'
                                : ''
                            }
                          >
                            {endpoint === 'work-orders' && ['estimatedLabour', 'estimatedParts'].includes(key) && !Number(row[key])
                              ? 'Awaiting technician estimate'
                              : endpoint === 'inspections' &&
                            key === 'assignedTo' &&
                            typeof row[key] === 'object'
                              ? `${row[key].name || 'Employee'} · ${row[key].operationalProfile || row[key].role || 'Employee'}`
                              : endpoint === 'enquiries' && key === 'vehicle'
                                ? [
                                    row.vehicle?.registration || row.vehicle?.vehicleCode,
                                    [row.vehicle?.make, row.vehicle?.model, row.vehicle?.variant]
                                      .filter(Boolean)
                                      .join(' '),
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || '—'
                                : display(row[key])}
                          </span>
                        </td>
                      ))}
                      {endpoint === 'enquiries' && (
                        <td>
                          <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setSelectedEnquiryId(row._id)}>
                            Review
                          </button>
                        </td>
                      )}
                      {recordEditing[endpoint] && (
                        <td>
                          <RecordActions
                            endpoint={endpoint}
                            row={row}
                            canManageVehicles={canManageVehicles}
                          />
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={columns.length + (endpoint === 'enquiries' ? 2 : hasActions ? 1 : 0)}
                      className="py-14 text-center text-slate-500"
                    >
                      <p className="font-semibold text-navy">{rows.length ? 'No matching records' : 'No records yet'}</p>
                      <p className="mt-1 text-sm">{rows.length ? 'Try a different search term or status.' : 'New authorised records will appear here as workflow activity begins.'}</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table></div>
            {q.data?.pages > 1 && (
              <p className="border-t px-5 py-3 text-sm text-slate-500">
                Page {q.data.page} of {q.data.pages} · {q.data.total} records
              </p>
            )}
          </div>
          {selectedEnquiryId && (
            <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-label="Seller enquiry review">
              <section className="card max-h-[90vh] w-full max-w-3xl overflow-auto p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[.12em] text-sky">Protected seller review</p>
                    <h2 className="mt-1 text-xl font-bold text-navy">{enquiryDetail.data?.enquiry?.enquiryCode || 'Seller enquiry'}</h2>
                  </div>
                  <button className="icon-btn" onClick={() => setSelectedEnquiryId('')} aria-label="Close review"><X size={17} /></button>
                </div>
                {enquiryDetail.isLoading && <p className="mt-6 text-sm text-slate-500">Loading submitted details…</p>}
                {enquiryDetail.isError && <p className="mt-6 text-sm text-red-700">{errorMessage(enquiryDetail.error, 'Unable to load this enquiry.')}</p>}
                {enquiryDetail.data && (() => {
                  const { enquiry } = enquiryDetail.data;
                  const submission = enquiry.publicSubmission;
                  return <div className="mt-6 grid gap-4 text-sm md:grid-cols-2">
                    <ReviewBlock title="Seller" items={[["Name", enquiry.person?.name], ["Phone", enquiry.person?.phone], ["Email", enquiry.person?.email], ["Seller ID", enquiry.person?.customerReference]]} />
                    <ReviewBlock title="Vehicle" items={[["Registration", enquiry.vehicle?.registration], ["Vehicle", [enquiry.vehicle?.make, enquiry.vehicle?.model].filter(Boolean).join(' ')], ["Year", enquiry.vehicle?.year], ["Odometer", enquiry.vehicle?.odometer ? `${enquiry.vehicle.odometer.toLocaleString()} km` : '—']]} />
                    <ReviewBlock title="Address" items={[["Address", submission?.address ? [submission.address.line1, submission.address.locality, submission.address.city, submission.address.state, submission.address.postalCode].filter(Boolean).join(', ') : '—'], ["Nearest location", [submission?.nearestLocation?.city, submission?.nearestLocation?.state].filter(Boolean).join(', ')]]} />
                    <ReviewBlock title="Declarations" items={[["Owner count", submission?.ownerCount], ["First owner", yesNo(submission?.isFirstOwner)], ["RC available", yesNo(submission?.rcAvailable)], ["Insurance renewal", submission?.insuranceRenewalDate ? new Date(submission.insuranceRenewalDate).toLocaleDateString() : '—'], ["Active loan / hypothecation", yesNo(submission?.hasActiveLoan)], ["Loan provider", submission?.loanProvider], ["Proof status", submission?.proofStatus || 'Not requested']]} />
                    {submission?.customFields?.length ? <ReviewBlock title="Additional submitted details" items={submission.customFields.map((field) => [field.label, typeof field.value === 'boolean' ? yesNo(field.value) : String(field.value)])} /> : null}
                    {enquiryDetail.data.verification?.declaration && <ReviewBlock title="Private verification details" items={[["Loan / hypothecation", yesNo(enquiryDetail.data.verification.declaration.hasLoan)], ["Loan provider", enquiryDetail.data.verification.declaration.loanProvider], ["Loan reference", enquiryDetail.data.verification.declaration.loanReference], ["Outstanding amount", enquiryDetail.data.verification.declaration.outstandingAmount ? `₹${Number(enquiryDetail.data.verification.declaration.outstandingAmount).toLocaleString('en-IN')}` : '—'], ["Previous owners", enquiryDetail.data.verification.declaration.previousOwners?.length ? enquiryDetail.data.verification.declaration.previousOwners.map((owner, index) => `Owner ${index + 1}: ${[owner.name, owner.phone, owner.address].filter(Boolean).join(' · ')}`).join('\n') : 'None provided']]} />}
                    {enquiryDetail.data.documents?.length ? <PrivateDocumentReview enquiryId={enquiry._id} documents={enquiryDetail.data.documents} /> : null}
                    <div className="md:col-span-2 rounded-xl bg-slate-50 p-4"><p className="font-semibold text-navy">Accident or major repair declaration</p><p className="mt-2 whitespace-pre-wrap text-slate-600">{enquiry.declaredAccidentHistory || 'None provided'}</p></div>
                    <VerificationRequestButton enquiry={enquiry}/>
                  </div>;
                })()}
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}

function PrivateDocumentReview({ enquiryId, documents }) {
  const queryClient = useQueryClient();
  const [mismatch, setMismatch] = useState(null);
  const [reason, setReason] = useState('');
  const review = useMutation({ mutationFn: ({ id, status, reason }) => api.patch(`/documents/${id}/review`, { status, reason }), onSuccess: () => { setMismatch(null); setReason(''); queryClient.invalidateQueries({ queryKey: ['enquiry-review', enquiryId] }); } });
  return <section className="rounded-xl border border-slate-200 p-4"><div><h3 className="font-bold text-navy">Submitted files</h3><p className="mt-1 text-xs text-slate-500">Verify each file or ask the seller to correct it.</p></div><div className="mt-3 divide-y divide-slate-100">{documents.map((document) => <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={document._id}><div><p className="font-semibold text-slate-700">{document.category}</p><p className="mt-1 text-xs text-slate-500">{document.originalName || 'Submitted file'} · {document.status || 'Submitted'}{document.reviewReason ? ` · ${document.reviewReason}` : ''}</p></div><div className="flex flex-wrap gap-2"><a className="btn-secondary px-3 py-1.5 text-xs" href={`/api/v1/documents/${document._id}/file`}>Open file</a><button className="btn-primary px-3 py-1.5 text-xs" type="button" disabled={review.isPending || document.status === 'Verified'} onClick={() => review.mutate({ id: document._id, status: 'Verified' })}>{document.status === 'Verified' ? 'Verified' : 'Verify'}</button><button className="btn-secondary px-3 py-1.5 text-xs text-red-700" type="button" disabled={review.isPending || ['Verified', 'Mismatch'].includes(document.status)} onClick={() => setMismatch(document)}>{document.status === 'Mismatch' ? 'Correction sent' : 'Mismatch'}</button></div></div>)}</div>{review.isError && <p className="mt-3 text-sm text-red-700">{review.error.response?.data?.error?.message || 'Unable to save verification.'}</p>}{mismatch && <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4"><p className="font-bold text-red-800">Request a correction for {mismatch.category}</p><p className="mt-1 text-sm text-red-700">Explain exactly what needs to change.</p><textarea className="field mt-3 min-h-24" value={reason} onChange={(event) => setReason(event.target.value)} maxLength="2000" placeholder="Example: The RC owner name does not match the seller identity. Please upload the current RC book."/><div className="mt-3 flex justify-end gap-2"><button className="btn-secondary px-3 py-2 text-xs" type="button" onClick={() => { setMismatch(null); setReason(''); }}>Cancel</button><button className="btn-primary bg-red-600 px-3 py-2 text-xs hover:bg-red-700" type="button" disabled={review.isPending || reason.trim().length < 3} onClick={() => review.mutate({ id: mismatch._id, status: 'Mismatch', reason: reason.trim() })}>{review.isPending ? 'Sending…' : 'Send correction request'}</button></div></div>}</section>;
}

function SellerEnquiryQueue({ rows, total, newCount, page, pages, loading, error, rangeInvalid, search, from, to, onSearch, onFrom, onTo, onClearFilters, selectedId, onSelect, onPage, detail, onClose }) {
  const count = (status) => rows.filter((row) => row.publicSubmission?.proofStatus === status).length;
  return <>
    <PageHero eyebrow="Seller acquisition" title="Seller enquiries" description="Review customer details, verify proof, and move only trusted vehicles into physical intake.">
      <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Open seller cases</p><p className="text-2xl font-bold">{total}</p></div>
    </PageHero>
    <div className="mt-6 grid gap-4 sm:grid-cols-4"><Metric label="Total enquiries" value={total}/><Metric label="New in last 24 hours" value={newCount}/><Metric label="Documents requested" value={count('Requested')}/><Metric label="Proof submitted" value={count('Submitted')}/></div>
    <section className="card mt-6 p-4">
      <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_repeat(2,minmax(150px,200px))_auto] md:items-end">
        <label className="block text-xs font-semibold text-slate-600">Search seller, vehicle, or enquiry
          <span className="relative mt-1 block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input className="field pl-9" type="search" value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Name, phone, registration…" aria-label="Search seller enquiries"/></span>
        </label>
        <label className="block text-xs font-semibold text-slate-600">From
          <input className="field mt-1" type="date" value={from} onChange={(event) => onFrom(event.target.value)} aria-label="Filter enquiries from date"/>
        </label>
        <label className="block text-xs font-semibold text-slate-600">To
          <input className="field mt-1" type="date" value={to} onChange={(event) => onTo(event.target.value)} aria-label="Filter enquiries to date"/>
        </label>
        <button className="btn-secondary h-10 px-3 text-xs" type="button" onClick={onClearFilters} disabled={!search && !from && !to}>Clear filters</button>
      </div>
      {rangeInvalid && <p className="mt-3 text-sm text-red-700" role="alert">From date must be on or before the To date.</p>}
    </section>
    {loading && !rangeInvalid && <div className="card mt-4 p-6 text-slate-500">Loading seller enquiries…</div>}
    {error && !rangeInvalid && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">{error.response?.data?.error?.message || 'Unable to load seller enquiries.'}</div>}
    {!loading && !error && !rangeInvalid && <section className="card mt-4 overflow-hidden"><div className="overflow-x-auto"><table className="table min-w-[1000px]"><thead><tr><th>Seller</th><th>Vehicle</th><th>Location</th><th>Received</th><th>Document status</th><th className="text-right">Action</th></tr></thead><tbody>{rows.length ? rows.map((enquiry) => { const vehicle = enquiry.vehicle || {}; const seller = enquiry.person || {}; const proof = enquiry.publicSubmission?.proofStatus || 'Not Requested'; const receivedAt = enquiry.receivedAt || enquiry.createdAt; return <tr key={enquiry._id}><td><p className="font-semibold text-navy">{seller.name || 'Unnamed seller'}</p><p className="mt-1 text-xs text-slate-500">{seller.phone || 'No mobile'}<br/>{seller.email || 'No email'}</p></td><td><p className="font-semibold text-navy">{vehicle.registration || vehicle.vehicleCode || 'Registration pending'}</p><p className="mt-1 text-xs text-slate-500">{[vehicle.year, vehicle.make, vehicle.model, vehicle.fuelType].filter(Boolean).join(' · ') || 'Vehicle details pending'}</p></td><td className="text-sm text-slate-600">{enquiry.publicSubmission?.nearestLocation?.city || '—'}</td><td className="text-sm text-slate-600">{receivedAt ? <><time dateTime={new Date(receivedAt).toISOString()}>{new Date(receivedAt).toLocaleString()}</time>{enquiry.isNew && <span className="ml-2 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">New</span>}</> : '—'}</td><td><span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${proofStyle(proof)}`}>{proofLabel(proof)}</span></td><td className="text-right"><button className="btn-primary px-3 py-2 text-xs" onClick={() => onSelect(enquiry._id)}>Open case</button></td></tr>; }) : <tr><td className="py-14 text-center text-slate-500" colSpan="6">{total ? 'No enquiries match these filters.' : 'No seller enquiries yet.'}</td></tr>}</tbody></table></div>{pages > 1 && <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-sm"><span className="text-slate-500">Page {page} of {pages} · {total} enquiries</span><div className="flex gap-2"><button className="btn-secondary px-3 py-1.5 text-xs" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</button><button className="btn-secondary px-3 py-1.5 text-xs" disabled={page === pages} onClick={() => onPage(page + 1)}>Next</button></div></div>}</section>}
    {selectedId && <SellerReviewDrawer detail={detail} onClose={onClose}/>}
  </>;
}

function Metric({ label, value }) { return <div className="card p-5"><p className="text-xs font-bold uppercase tracking-[.1em] text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold text-navy">{value}</p></div>; }
function SectionHeading({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#f3e8c8] text-[#765500]">
        <Icon size={17} />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-[#242321]">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
  );
}
function DetailValue({ label, value }) {
  return (
    <div className="min-w-0 rounded-lg border border-[#eee8dc] bg-[#fbfaf7] p-3">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-[#3a3834]">{value ?? '—'}</dd>
    </div>
  );
}
function proofLabel(status) { return ({ 'Not Requested': 'Not requested', Requested: 'Waiting for seller', Submitted: 'Documents received', Verified: 'Documents verified', Mismatch: 'Correction required', 'On Hold': 'On hold', Rejected: 'Rejected' })[status] || status || 'Not requested'; }
function proofStyle(status) { return ({ 'Not Requested': 'bg-amber-50 text-amber-800', Requested: 'bg-sky-50 text-sky-800', Submitted: 'bg-indigo-50 text-indigo-800', Verified: 'bg-emerald-50 text-emerald-800', Mismatch: 'bg-red-50 text-red-700', 'On Hold': 'bg-slate-100 text-slate-700', Rejected: 'bg-red-50 text-red-700' })[status] || 'bg-slate-100 text-slate-700'; }
function SellerEnquiryCard({ enquiry, onOpen }) { const vehicle = enquiry.vehicle || {}; const seller = enquiry.person || {}; const proof = enquiry.publicSubmission?.proofStatus || 'Not Requested'; return <article className="card border-l-4 border-l-sky-500 p-5 transition hover:shadow-md"><div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between"><div className="grid flex-1 gap-5 sm:grid-cols-3"><div><p className="text-xs font-bold uppercase tracking-[.1em] text-slate-500">Seller</p><p className="mt-1 font-bold text-navy">{seller.name || 'Unnamed seller'}</p><p className="mt-1 text-sm text-slate-500">{seller.phone || 'No mobile'} · {seller.email || 'No email'}</p></div><div><p className="text-xs font-bold uppercase tracking-[.1em] text-slate-500">Vehicle</p><p className="mt-1 font-bold text-navy">{vehicle.registration || vehicle.vehicleCode || 'Registration pending'}</p><p className="mt-1 text-sm text-slate-500">{[vehicle.year, vehicle.make, vehicle.model, vehicle.fuelType].filter(Boolean).join(' · ') || 'Vehicle details pending'}</p></div><div><p className="text-xs font-bold uppercase tracking-[.1em] text-slate-500">Verification</p><span className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-bold ${proofStyle(proof)}`}>{proofLabel(proof)}</span><p className="mt-2 text-xs text-slate-500">Received {enquiry.createdAt ? new Date(enquiry.createdAt).toLocaleDateString() : 'today'}</p></div></div><button className="btn-primary whitespace-nowrap px-4 py-2.5" onClick={onOpen}>Open case</button></div></article>; }

function SellerReviewDrawer({ detail, onClose }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const enquiry = detail.data?.enquiry;
  const submission = enquiry?.publicSubmission || {};
  const documents = detail.data?.documents || [];

  return createPortal(
    <div className="fixed inset-0 z-[120] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Close seller enquiry review"
      />
      <section
        className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#f6f3ec] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="seller-review-title"
        tabIndex={-1}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b-2 border-[#d4a72c] bg-[#fbf8f0] px-5 py-4 text-[#242321] sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[.14em] text-[#765500]">Seller enquiry</p>
            <h2 id="seller-review-title" className="mt-1 truncate text-xl font-bold text-[#242321]">
              {enquiry?.enquiryCode || 'Review enquiry'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {enquiry
                ? enquiry.receivedAt
                  ? `Received ${new Date(enquiry.receivedAt).toLocaleString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}`
                  : 'Seller and vehicle details'
                : 'Loading seller and vehicle details…'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {enquiry && (
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${proofStyle(submission.proofStatus)}`}>
                {proofLabel(submission.proofStatus)}
              </span>
            )}
            <button className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[#ded8cc] text-[#3a3834] transition hover:bg-white" type="button" onClick={onClose} aria-label="Close seller case">
              <X size={18} />
            </button>
          </div>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {detail.isLoading && <p className="py-8 text-sm text-slate-500">Loading seller case…</p>}
          {detail.isError && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {detail.error.response?.data?.error?.message || 'Unable to load this seller case.'}
            </p>
          )}
          {!detail.isLoading && !detail.isError && !enquiry && (
            <p className="py-8 text-sm text-slate-500">Seller enquiry details are unavailable.</p>
          )}
          {enquiry && (
            <>
              <section className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#e5d7b5] border-t-4 border-t-[#d4a72c] bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-2 text-[#765500]">
                    <UserRound size={17} />
                    <p className="text-xs font-bold uppercase tracking-[.1em]">Seller</p>
                  </div>
                  <p className="mt-3 truncate text-lg font-bold text-[#242321]">{enquiry.person?.name || 'Name not provided'}</p>
                  <div className="mt-2 space-y-1 text-sm text-slate-600">
                    <p>{enquiry.person?.phone || 'Phone not provided'}</p>
                    <p className="break-all">{enquiry.person?.email || 'Email not provided'}</p>
                  </div>
                </div>
                <div className="rounded-xl border border-[#dbe5ed] border-t-4 border-t-[#6b91ad] bg-[#f2f6f9] p-4 shadow-sm">
                  <div className="flex items-center gap-2 text-[#416782]">
                    <CarFront size={18} />
                    <p className="text-xs font-bold uppercase tracking-[.1em]">Vehicle submitted</p>
                  </div>
                  <p className="mt-3 text-lg font-bold text-[#242321]">{enquiry.vehicle?.registration || 'Registration not provided'}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Year</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-700">{enquiry.vehicle?.year || '—'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Make</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-700">{enquiry.vehicle?.make || '—'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Model</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-700">{enquiry.vehicle?.model || '—'}</p>
                    </div>
                  </div>
                </div>
              </section>
              <div>
                <VerificationRequestButton enquiry={enquiry} />
              </div>
              <section className="overflow-hidden rounded-xl border border-[#e1ddd3] bg-white shadow-sm">
                <div className="border-b border-[#e8e3d8] bg-[#fbf8f0] px-4 py-3">
                  <SectionHeading icon={CarFront} title="Submitted vehicle details" subtitle="Specifications provided with the enquiry" />
                </div>
                <dl className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
                  <DetailValue label="Fuel type" value={enquiry.vehicle?.fuelType} />
                  <DetailValue label="Transmission" value={enquiry.vehicle?.transmission} />
                  <DetailValue label="Odometer" value={enquiry.vehicle?.odometer ? `${enquiry.vehicle.odometer.toLocaleString()} km` : undefined} />
                  <DetailValue label="Vehicle code" value={enquiry.vehicle?.vehicleCode} />
                  <DetailValue label="Insurance expiry" value={submission.insuranceRenewalDate ? new Date(submission.insuranceRenewalDate).toLocaleDateString() : undefined} />
                  <DetailValue label="Initial condition" value={enquiry.initialCondition} />
                </dl>
              </section>
              <section className="overflow-hidden rounded-xl border border-[#e1ddd3] bg-white shadow-sm">
                <div className="border-b border-[#e8e3d8] bg-[#fbf8f0] px-4 py-3">
                  <SectionHeading icon={ClipboardCheck} title="Seller declarations" subtitle="Ownership, condition, and location" />
                </div>
                <dl className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
                  <DetailValue label="Nearest location" value={[submission.nearestLocation?.city, submission.nearestLocation?.state].filter(Boolean).join(', ')} />
                  <DetailValue label="Owner count" value={submission.ownerCount} />
                  <DetailValue label="First owner" value={yesNo(submission.isFirstOwner)} />
                  <DetailValue label="RC available" value={yesNo(submission.rcAvailable)} />
                  <DetailValue label="Active loan" value={yesNo(submission.hasActiveLoan)} />
                  <DetailValue label="Loan provider" value={submission.loanProvider} />
                  <DetailValue label="Accident / repair history" value={enquiry.declaredAccidentHistory || 'Not provided'} />
                </dl>
              </section>
              {submission.address && (
                <section className="overflow-hidden rounded-xl border border-[#e1ddd3] bg-white shadow-sm">
                  <div className="border-b border-[#e8e3d8] bg-[#fbf8f0] px-4 py-3">
                    <SectionHeading icon={UserRound} title="Seller address" />
                  </div>
                  <p className="px-4 pb-4 text-sm leading-6 text-slate-600">
                    {[submission.address.line1, submission.address.locality, submission.address.city, submission.address.state, submission.address.postalCode]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </section>
              )}
              {detail.data.verification?.declaration && (
                <section className="overflow-hidden rounded-xl border border-[#e1ddd3] bg-white shadow-sm">
                  <div className="border-b border-[#e8e3d8] bg-[#fbf8f0] px-4 py-3">
                    <SectionHeading icon={ClipboardCheck} title="Additional verification details" />
                  </div>
                  <dl className="grid grid-cols-2 gap-2 p-3">
                    <DetailValue label="Active loan" value={yesNo(detail.data.verification.declaration.hasLoan)} />
                    <DetailValue label="Loan provider" value={detail.data.verification.declaration.loanProvider} />
                    <DetailValue label="Loan reference" value={detail.data.verification.declaration.loanReference} />
                    <DetailValue label="Previous owners" value={detail.data.verification.declaration.previousOwners?.length
                      ? detail.data.verification.declaration.previousOwners.map((owner, index) =>
                          `Owner ${index + 1}: ${[owner.name, owner.phone].filter(Boolean).join(' · ')}`
                        ).join('\n')
                      : 'None provided'} />
                  </dl>
                </section>
              )}
              <section className="overflow-hidden rounded-xl border border-[#e1ddd3] bg-white shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-[#e8e3d8] bg-[#fbf8f0] px-4 py-3">
                  <SectionHeading icon={FileCheck2} title="Proof documents" subtitle="For identity and ownership checks" />
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {documents.length} received
                  </span>
                </div>
                <div className="p-3">
                  {documents.length
                    ? <PrivateDocumentReview enquiryId={enquiry._id} documents={documents} />
                    : <div className="rounded-lg border border-dashed border-[#d9d2c2] bg-[#faf8f3] p-4">
                        <p className="font-semibold text-slate-700">No documents received</p>
                        <p className="mt-1 text-sm leading-5 text-slate-500">
                          {submission.proofStatus === 'Requested'
                            ? 'The request has been sent. Uploaded files will appear here.'
                            : 'Send a document request to start verification.'}
                        </p>
                      </div>}
                </div>
              </section>
            </>
          )}
        </div>
      </section>
    </div>,
    document.body
  );
}
