import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHero } from '../components/layout/PageHero.jsx';
import { OperationalListFilters } from '../components/ui/OperationalListFilters.jsx';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

export function PricingListing() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [listingFilter, setListingFilter] = useState('All listing statuses');
  const candidates = useQuery({ queryKey: ['pricing-candidates'], queryFn: () => api.get('/pricing-candidates').then((r) => r.data), retry: false });
  const ready = (candidates.data || []).filter((item) => item.eligible);
  const listingStatus = (item) => item.acquisition.pricing?.finalListingPrice
    ? item.vehicle?.publicListing?.status || 'Draft'
    : 'Not priced';
  const listingOptions = [...new Set((candidates.data || []).map(listingStatus))].sort();
  const visibleCandidates = (candidates.data || []).filter((item) =>
    JSON.stringify(item).toLowerCase().includes(search.trim().toLowerCase()) &&
    (listingFilter === 'All listing statuses' || listingStatus(item) === listingFilter)
  );
  return <>
    <PageHero eyebrow="Manager / Dealer Admin pricing control" title="Pricing & Listing" description="Set the final price and publish the vehicle to ecommerce here. Track buyer deals in Sales; a vehicle is marked Sold only after the sale is closed.">
      <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Ready to price</p><p className="text-2xl font-bold">{ready.length}</p></div>
    </PageHero>
    <section className="card mt-6 overflow-hidden">
      <div className="border-b px-6 py-5"><h2 className="font-bold text-navy">Final pricing register</h2><p className="mt-1 text-sm text-slate-500">Purchase price + recorded workshop costs = total investment. A Dealership Manager or Dealer Admin can approve/edit the final price after reviewing the technician estimate.</p></div>
      <OperationalListFilters search={search} onSearch={setSearch} filters={[{ label: 'Filter listing cases by status', value: listingFilter, defaultValue: 'All listing statuses', options: listingOptions, onChange: setListingFilter }]} onClear={() => { setSearch(''); setListingFilter('All listing statuses'); }} />
      {candidates.isLoading ? <p className="p-8 text-slate-500">Loading pricing cases…</p> : candidates.isError ? <p className="p-8 text-red-700">Unable to load pricing cases.</p> : <div className="overflow-x-auto"><table className="table min-w-[1320px]"><thead><tr><th>Vehicle</th><th>Purchase</th><th>Refurbishment actuals</th><th>Total investment</th><th>Technician final-value estimate</th><th>Final quality</th><th>Listing price</th><th className="w-[240px] min-w-[240px] text-center">Action</th></tr></thead><tbody>{visibleCandidates.length ? visibleCandidates.map((item) => <tr key={item.acquisition._id}><td><strong>{item.vehicle?.registration || item.vehicle?.vehicleCode || 'Vehicle'}</strong><p className="mt-1 text-xs text-slate-500">{[item.vehicle?.year, item.vehicle?.make, item.vehicle?.model].filter(Boolean).join(' · ')}</p></td><td>{money(item.acquisition.agreedPrice || item.acquisition.proposedPrice)}</td><td><p>Labour {money(item.refurbishment.labour)} · Parts {money(item.refurbishment.parts)}</p><p className="mt-1 text-xs text-slate-500">Other {money(item.refurbishment.other)}</p></td><td className="font-semibold text-navy">{money(item.totalInvestment)}</td><td>{item.technicianFinalValueEstimate ? <strong>{money(item.technicianFinalValueEstimate)}</strong> : <span className="text-xs text-slate-500">Not submitted</span>}</td><td><span className={`badge ${item.qualityStatus === 'Pass' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{item.qualityStatus}</span></td><td>{item.acquisition.pricing?.finalListingPrice ? <><strong>{money(item.acquisition.pricing.finalListingPrice)}</strong><p className="mt-1 text-xs text-slate-500">Minimum {money(item.acquisition.pricing.minimumNegotiablePrice)}</p></> : 'Not set'}</td><td className="w-[240px] min-w-[240px] align-middle text-center">{item.acquisition.pricing?.finalListingPrice ? <ListingControls item={item} onChanged={() => qc.invalidateQueries({ queryKey: ['pricing-candidates'] })}/> : item.eligible ? <button className="btn-primary px-3 py-2 text-xs" onClick={() => setSelected(item)}>Set final price</button> : <span className="text-xs text-slate-500">Complete handover and pass QA first</span>}</td></tr>) : <tr><td colSpan="8" className="p-10 text-center text-slate-500">{(candidates.data || []).length ? 'No pricing cases match your search and filters.' : 'No purchased vehicles are ready for pricing.'}</td></tr>}</tbody></table></div>}
    </section>
    {selected && <PricingModal item={selected} close={() => setSelected(null)} onSaved={() => { qc.invalidateQueries({ queryKey: ['pricing-candidates'] }); setSelected(null); }} />}
  </>;
}

function PricingModal({ item, close, onSaved }) {
  const [form, setForm] = useState({ targetMargin: String(item.acquisition.pricing?.targetMargin || ''), marketAdjustment: String(item.acquisition.pricing?.marketAdjustment || 0), finalListingPrice: String(item.acquisition.pricing?.finalListingPrice || item.technicianFinalValueEstimate || ''), minimumNegotiablePrice: String(item.acquisition.pricing?.minimumNegotiablePrice || '') });
  const [error, setError] = useState('');
  const mutation = useMutation({ mutationFn: () => api.patch(`/acquisitions/${item.acquisition._id}/pricing`, Object.fromEntries(Object.entries(form).map(([key, value]) => [key, Number(value)]))), onSuccess: onSaved, onError: (e) => setError(e.response?.data?.error?.message || 'Unable to save final pricing.') });
  const recommendation = Number(item.totalInvestment) + Number(form.targetMargin || 0) + Number(form.marketAdjustment || 0);
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"><section className="mx-auto my-8 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="bg-gradient-to-r from-navy to-[#135584] px-6 py-5 text-white"><button className="float-right rounded-lg bg-white/15 p-2" onClick={close}><X size={20}/></button><p className="text-xs font-bold uppercase tracking-[.14em] text-[#cceb71]">Manager / Dealer Admin final review</p><h2 className="mt-1 text-2xl font-bold">Price {item.vehicle?.registration || 'vehicle'} for listing</h2><p className="mt-1 text-sm text-slate-200">Final QA passed. Review the technician’s value estimate, then set or edit the ecommerce starting price.</p></header><form className="space-y-5 p-6" onSubmit={(e) => { e.preventDefault(); setError(''); mutation.mutate(); }}><div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3"><p><span className="block text-xs font-bold uppercase text-slate-500">Total investment</span><strong className="text-xl text-navy">{money(item.totalInvestment)}</strong></p><p><span className="block text-xs font-bold uppercase text-slate-500">Workshop costs</span><strong className="text-xl text-navy">{money(item.refurbishment.total)}</strong></p><p><span className="block text-xs font-bold uppercase text-slate-500">Technician final-value estimate</span><strong className="text-xl text-navy">{item.technicianFinalValueEstimate ? money(item.technicianFinalValueEstimate) : 'Not submitted'}</strong></p></div><div className="grid gap-4 sm:grid-cols-2"><Label label="Target profit / margin (₹)"><input className="field mt-2" type="number" min="0" value={form.targetMargin} onChange={(e) => setForm({...form, targetMargin: e.target.value})}/></Label><Label label="Market adjustment (₹)"><input className="field mt-2" type="number" value={form.marketAdjustment} onChange={(e) => setForm({...form, marketAdjustment: e.target.value})}/></Label><Label label="Final listing price (₹)"><input className="field mt-2" type="number" min="1" required value={form.finalListingPrice} placeholder={`Recommended ${money(recommendation)}`} onChange={(e) => setForm({...form, finalListingPrice: e.target.value})}/></Label><Label label="Minimum negotiable price (₹)"><input className="field mt-2" type="number" min="1" required value={form.minimumNegotiablePrice} onChange={(e) => setForm({...form, minimumNegotiablePrice: e.target.value})}/></Label></div><p className="rounded-lg bg-sky/10 px-4 py-3 text-sm text-sky-900">Suggested listing price from investment + target profit + market adjustment: <strong>{money(recommendation)}</strong></p>{error && <p className="text-sm text-red-700">{error}</p>}<div className="flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={close}>Cancel</button><button className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save final listing price'}</button></div></form></section></div>;
}
function Label({ label, children }) { return <label className="label">{label}{children}</label>; }

function ListingControls({ item, onChanged }) {
  const currentStatus = item.vehicle?.publicListing?.status || 'Draft';
  const [status, setStatus] = useState(currentStatus);
  useEffect(() => setStatus(currentStatus), [currentStatus]);
  const [error, setError] = useState('');
  const mutation = useMutation({
    mutationFn: (nextStatus) => api.patch(`/vehicles/${item.vehicle._id}/public-listing`, { status: nextStatus, price: item.acquisition.pricing.finalListingPrice }),
    onSuccess: () => { setError(''); onChanged(); },
    onError: (requestError) => setError(requestError.response?.data?.error?.message || 'Unable to update ecommerce listing.'),
  });
  if (currentStatus === 'Sold') return <span className="badge w-fit bg-slate-100 text-slate-700">Sold via completed sale</span>;
  const readyForSale = item.vehicle?.lifecycle === 'Ready for Sale';
  return <div className="mx-auto grid w-full max-w-[220px] justify-items-stretch gap-2 text-left">
    <span className={`badge mx-auto w-fit ${currentStatus === 'Published' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}>{currentStatus}</span>
    {currentStatus !== 'Published' && <button type="button" className="btn-primary w-full whitespace-nowrap px-3 py-2 text-xs text-center" onClick={() => { setError(''); mutation.mutate('Published'); }} disabled={mutation.isPending || !readyForSale}>{mutation.isPending ? 'Publishing…' : 'Publish to ecommerce'}</button>}
    {currentStatus !== 'Published' && !readyForSale && <p className="text-xs text-slate-500">Vehicle must be sale-ready before publishing.</p>}
    <select className="field px-2 py-1 text-xs" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Change listing status">
      {currentStatus === 'Published' && <option value="Published">Published</option>}
      <option value="Draft">Draft</option>
      <option value="Paused">Paused</option>
      <option value="Reserved">Reserved</option>
      <option value="Withdrawn">Withdrawn</option>
    </select>
    <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => { setError(''); mutation.mutate(status); }} disabled={mutation.isPending || status === currentStatus}>{mutation.isPending ? 'Updating…' : 'Save status'}</button>
    {error && <p className="text-xs text-red-700">{error}</p>}
  </div>;
}
