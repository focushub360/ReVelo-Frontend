import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHero } from '../components/layout/PageHero.jsx';
import '../styles/Dashboard.css';
const money = (v) => v == null ? '—' : `₹${Number(v).toLocaleString('en-IN')}`;
const Badge = ({ children, green = false }) => <span className={`badge ${green ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}>{children}</span>;

export function DealerOversight({ managerMode = false }) {
  const [id, setId] = useState('');
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('All stages');
  const list = useQuery({ queryKey: ['dealer-oversight'], queryFn: () => api.get('/dealer-oversight').then((r) => r.data), retry: false });
  const detail = useQuery({ queryKey: ['dealer-case', id], queryFn: () => api.get(`/dealer-oversight/${id}`).then((r) => r.data), enabled: Boolean(id), retry: false });
  const cases = list.data || [];
  const caseStage = (item) => {
    if (!item.intake) return 'Awaiting intake';
    if (!item.technicalReport) return 'Technical review';
    if (!item.acquisition) return 'Manager decision';
    if (!item.workOrder || item.workOrder.status !== 'Completed') return 'Refurbishment';
    if (!item.acquisition?.pricing?.finalListingPrice) return 'Final pricing';
    return 'Ready for sale';
  };
  const filteredCases = cases.filter((item) => {
    const vehicle = item.enquiry?.vehicle || {}; const seller = item.enquiry?.person || {};
    const match = `${vehicle.registration || ''} ${vehicle.vehicleCode || ''} ${vehicle.make || ''} ${vehicle.model || ''} ${seller.name || ''} ${seller.phone || ''}`.toLowerCase().includes(search.trim().toLowerCase());
    return match && (stage === 'All stages' || caseStage(item) === stage);
  });
  return (
    <div className="operations-dashboard operations-dashboard-manager">
      <PageHero
        eyebrow={managerMode ? 'Dealership operations' : 'Dealership control'}
        title={managerMode ? 'Operations Overview' : 'Dealer Oversight'}
        description={
          managerMode
            ? 'Control seller cases, advisor intake, technical reports, purchase decisions, and refurbishment progress.'
            : 'Audit every seller vehicle from first enquiry through final pricing and ecommerce readiness.'
        }
      >
        <div className="dashboard-context">
          <p>Seller cases</p>
          <strong>{cases.length}</strong>
        </div>
      </PageHero>
      <section className="card oversight-table mt-5 overflow-hidden">
        <div className="oversight-table-heading">
          <div>
            <p className="dashboard-section-eyebrow">Seller pipeline</p>
            <h2>Vehicle cases</h2>
          </div>
          <span>{filteredCases.length} of {cases.length} cases</span>
        </div>
        <div className="oversight-table-toolbar">
          <label className="record-search"><Search size={17}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search seller, registration, make or model" aria-label="Search vehicle cases"/></label>
          <label className="record-filter"><SlidersHorizontal size={16}/><select value={stage} onChange={(event) => setStage(event.target.value)} aria-label="Filter vehicle cases by stage"><option>All stages</option>{['Awaiting intake','Technical review','Manager decision','Refurbishment','Final pricing','Ready for sale'].map((option) => <option key={option}>{option}</option>)}</select></label>
        </div>
        {list.isLoading ? (
          <p className="p-6 text-slate-500">Loading workflow…</p>
        ) : (
          <div className="table-scroll overflow-x-auto">
            <table className="table min-w-[1200px]">
              <thead>
                <tr>
                  <th>Seller / Vehicle</th>
                  <th>Service Advisor</th>
                  <th>Senior Technician</th>
                  <th>Manager decision</th>
                  <th>Refurbishment</th>
                  <th>Final price</th>
                  <th className="text-right">Case</th>
                </tr>
              </thead>
              <tbody>
                {filteredCases.length ? (
                  filteredCases.map((item) => {
                    const v = item.enquiry.vehicle || {};
                    const p = item.enquiry.person || {};
                    const price = item.acquisition?.pricing?.finalListingPrice;
                    return (
                      <tr key={item.enquiry._id}>
                        <td>
                          <p className="font-bold text-navy">{v.registration || v.vehicleCode || 'Vehicle'}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {p.name || 'Seller'} · {p.phone || 'No mobile'}
                            <br />
                            {[v.make, v.model].filter(Boolean).join(' ')}
                          </p>
                        </td>
                        <td><Badge green={Boolean(item.intake)}>{item.intake?.status || 'Pending'}</Badge></td>
                        <td>
                          <Badge green={item.technicalReport?.status === 'Submitted'}>
                            {item.technicalReport?.recommendation || item.technicalReport?.status || 'Pending'}
                          </Badge>
                        </td>
                        <td><Badge>{item.acquisition?.status || 'Awaiting'}</Badge></td>
                        <td>
                          <Badge green={item.workOrder?.status === 'Completed'}>
                            {item.workOrder?.status || 'Not started'}
                          </Badge>
                        </td>
                        <td>
                          {price ? (
                            <>
                              <strong className="text-navy">{money(price)}</strong>
                              <p className="mt-1 text-xs text-emerald-700">Price ready</p>
                            </>
                          ) : (
                            <span className="text-xs text-slate-500">Awaiting final QA / pricing</span>
                          )}
                        </td>
                        <td className="text-right">
                          <button
                            className="btn-primary px-3 py-2 text-xs"
                            onClick={() => setId(item.enquiry._id)}
                          >
                            View complete case
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr><td colSpan="7" className="p-10 text-center text-slate-500"><p className="font-semibold text-navy">{cases.length ? 'No matching vehicle cases' : 'No seller cases yet'}</p><p className="mt-1 text-sm">{cases.length ? 'Try a different search or workflow stage.' : 'Seller enquiries will appear here once they enter the dealership workflow.'}</p></td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {id && <Case query={detail} close={() => setId('')} />}
    </div>
  );
}

function Case({ query, close }) {
  if (query.isLoading) return <Modal close={close}><p className="p-8 text-slate-500">Loading complete vehicle case…</p></Modal>;
  if (query.isError) return <Modal close={close}><p className="p-8 text-red-700">Unable to load this case.</p></Modal>;
  const d = query.data, seller = d.enquiry.person || {}, vehicle = d.enquiry.vehicle || {}, intake = d.intake, report = d.reports?.[0], acquisition = d.acquisition, payment = acquisition?.payments?.[0];
  return <Modal close={close}><header className="bg-gradient-to-r from-navy to-[#135584] px-6 py-5 text-white"><p className="text-xs font-bold uppercase tracking-[.14em] text-[#cceb71]">Dealer complete vehicle case</p><h2 className="mt-1 text-2xl font-bold">{vehicle.registration || 'Vehicle'}</h2><p className="mt-1 text-sm text-slate-200">{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' · ')}</p></header><div className="space-y-5 p-6"><div className="grid gap-4 md:grid-cols-3"><Card title="Seller"><p>{seller.name || '—'}</p><p className="mt-1 text-slate-500">{seller.phone || '—'}<br/>{seller.email || '—'}</p></Card><Card title="Service Advisor intake"><p>{intake?.advisor?.name || 'Pending'}</p><p className="mt-1 text-slate-500">Parking: {intake?.parkingSlot?.code || '—'}<br/>Road test: {intake?.roadTest ? `${intake.roadTest.durationMinutes || 0} min` : '—'}</p></Card><Card title="Senior Technician report"><p>{report?.recommendation || 'Pending'}</p><p className="mt-1 text-slate-500">{report?.findings?.length || 0} findings</p></Card></div><Card title="Verified seller documents"><div className="flex flex-wrap gap-2">{d.documents?.length ? d.documents.map((doc) => <a key={doc._id} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-sky/10" href={`/api/v1/documents/${doc._id}/file`} target="_blank" rel="noreferrer">{doc.category} · {doc.status}</a>) : 'No documents available.'}</div></Card><Card title="Service Advisor verification, location, and photos"><p>{intake?.advisorNotes || 'No advisor notes.'}</p>{intake?.liveLocation && <p className="mt-2 text-slate-500">Location: {intake.liveLocation.latitude?.toFixed(6)}, {intake.liveLocation.longitude?.toFixed(6)}</p>}<div className="mt-3 flex flex-wrap gap-2">{intake?.photos?.length ? intake.photos.map((photo, index) => <a key={`${photo.storageKey}-${index}`} className="rounded-full bg-sky/10 px-3 py-1 text-xs font-semibold text-sky hover:underline" href={`/api/v1/vehicle-intakes/${intake._id}/photos/${index}/file`} target="_blank" rel="noreferrer">{photo.category} · {photo.originalName}</a>) : 'No intake photos uploaded.'}</div></Card><Card title="Senior Technician detailed findings"><p className="font-semibold">{report?.recommendation || 'Pending technical report'}</p><p className="mt-1 text-slate-600">{report?.diagnostics?.notes || 'No technical summary.'}</p><div className="mt-3 space-y-2">{report?.findings?.map((finding) => <div className="rounded-lg bg-slate-50 p-3" key={finding._id || finding.title}><strong>{finding.title}</strong> · {finding.result} · {finding.severity || '—'} · {money(finding.estimatedRepairCost)}<p className="mt-1 text-slate-600">{finding.notes || finding.recommendedAction || 'No additional note'}</p></div>)}</div></Card><Card title="Manager negotiation & purchase"><div className="grid gap-3 sm:grid-cols-2"><Info label="Purchase status" value={acquisition?.status || 'Awaiting technical report'}/><Info label="Proposed / final price" value={`${money(acquisition?.proposedPrice)} / ${money(acquisition?.agreedPrice)}`}/><Info label="Payment method" value={payment?.method || 'Not recorded'}/><Info label="Payment reference" value={payment?.reference || payment?.proofReference || 'Not recorded'}/><Info label="Purchase date" value={acquisition?.purchaseDate ? new Date(acquisition.purchaseDate).toLocaleDateString() : 'Not purchased'}/><Info label="Negotiation status" value={acquisition?.status === 'Approved for Negotiation' ? 'Seller contact / offer in progress' : acquisition?.status || 'Not started'}/></div></Card><Card title="Refurbishment"><div className="space-y-2">{d.workOrders?.length ? d.workOrders.map((work) => <p key={work._id}><strong>{work.title}</strong> · {work.status} · {work.priority}</p>) : 'No refurbishment work order yet.'}</div></Card><Card title="Pricing & listing"><div className="grid gap-3 sm:grid-cols-2"><Info label="Final listing price" value={acquisition?.pricing?.finalListingPrice ? money(acquisition.pricing.finalListingPrice) : 'Awaiting final QA / manager pricing'}/><Info label="Minimum negotiable price" value={acquisition?.pricing?.minimumNegotiablePrice ? money(acquisition.pricing.minimumNegotiablePrice) : 'Not set'}/><Info label="Target margin" value={acquisition?.pricing?.finalListingPrice ? money(acquisition.pricing.targetMargin) : 'Not set'}/><Info label="Pricing status" value={acquisition?.pricing?.finalisedAt ? `Finalised ${new Date(acquisition.pricing.finalisedAt).toLocaleDateString()}` : 'Not finalised'}/></div></Card></div></Modal>;
}
function Modal({ children, close }) { return <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"><section className="mx-auto my-4 w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl"><button className="absolute right-8 top-8 z-10 rounded-lg bg-white/15 p-2 text-white" onClick={close}><X size={20}/></button>{children}</section></div>; }
function Card({ title, children }) { return <section className="rounded-xl border border-slate-200 p-4 text-sm"><h3 className="font-bold text-navy">{title}</h3><div className="mt-2 text-slate-700">{children}</div></section>; }
function Info({ label, value }) { return <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 font-semibold text-navy">{value}</p></div>; }
