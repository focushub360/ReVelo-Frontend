import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { PageHero } from '../layout/PageHero.jsx';

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export function RefurbishmentManagerWorkspace({ handoverOnly = false }) {
  if (!handoverOnly) return <ActiveRefurbishmentPage />;
  if (handoverOnly) return <CompletedHandoversPage />;
  const [selected, setSelected] = useState(null); const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then(r => r.data), retry: false }); const slots = useQuery({ queryKey: ['selling-slots'], queryFn: () => api.get('/parking/slots', { params: { limit: 100 } }).then(r => r.data), retry: false }); const rows = orders.data?.items || []; const handovers = rows.filter(x => x.status === 'Completed' && x.technicianCompletion?.readyForManager); const sellingSlots = (slots.data?.items || []).filter((x) => x.parkingLot && x.layout?.x != null && x.type === 'selling' && x.status === 'Available' && x.enabled !== false);
  return <><PageHero eyebrow="Manager workshop control" title="Refurbishment Progress" description="Review completed technician handovers, allocate a selling slot, then send the vehicle to final quality control."><div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Handovers awaiting action</p><p className="text-2xl font-bold">{handovers.length}</p></div></PageHero><section className="card mt-6 overflow-hidden"><div className="border-b border-emerald-100 bg-emerald-50 px-6 py-4"><h2 className="font-bold text-emerald-900">Completed handovers awaiting selling-slot allocation</h2><p className="mt-1 text-sm text-emerald-800">A vehicle is not ready for ecommerce yet. Review the completed work, move it to a Selling Slot, then complete final quality control.</p></div>{handovers.length ? handovers.map(x => <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5" key={x._id}><div><p className="font-bold text-navy">{x.vehicle?.registration || 'Vehicle'} · {x.title}</p><p className="mt-1 text-sm text-slate-600">{x.technicianCompletion.workCompleted}</p><p className="mt-1 text-xs text-slate-500">Technician: {x.assignedTo?.name || '—'} · Submitted {new Date(x.technicianCompletion.submittedAt).toLocaleString()}</p></div><button className="btn-primary" onClick={() => setSelected(x)}>Review & allocate slot</button></div>) : <p className="p-8 text-center text-slate-500">No completed technician handovers awaiting action.</p>}</section><section className="card mt-6 overflow-hidden"><div className="border-b px-6 py-4"><h2 className="font-bold text-navy">All refurbishment jobs</h2></div><div className="overflow-x-auto"><table className="table min-w-[800px]"><thead><tr><th>Vehicle / repair</th><th>Technician</th><th>Total estimate</th><th>Status</th></tr></thead><tbody>{rows.map(x => <tr key={x._id}><td><strong>{x.vehicle?.registration || 'Vehicle'} · {x.title}</strong><p className="mt-1 text-xs text-slate-500">{x.description || '—'}</p></td><td>{x.assignedTo?.name || '—'}</td><td>{x.technicianEstimate?.submittedAt ? money(Number(x.estimatedLabour) + Number(x.estimatedParts)) : 'Awaiting estimate'}</td><td><span className="badge bg-slate-100 text-slate-700">{x.status}</span></td></tr>)}</tbody></table></div></section>{selected && <Handover order={selected} slots={sellingSlots} close={() => setSelected(null)} />}</>;
}
function ActiveRefurbishmentPage() {
  const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then((r) => r.data), retry: false });
  const plots = useQuery({ queryKey: ['active-stage-plots'], queryFn: () => api.get('/parking/slots', { params: { limit: 100 } }).then((r) => r.data.items || r.data), retry: false });
  const rows = (orders.data?.items || []).filter((order) => order.status !== 'Completed');
  const drawnPlots = (plots.data || []).filter((plot) => plot.parkingLot && plot.layout?.x != null);
  const workshopPlots = drawnPlots.filter((plot) => plot.type === 'workshop' && plot.status === 'Available' && plot.enabled !== false);
  return <>
    <PageHero eyebrow="Manager workshop control" title="Refurbishment Progress" description="Review active technician estimates and assign each vehicle to a drawn workshop plot before work begins.">
      <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Active jobs</p><p className="text-2xl font-bold">{rows.length}</p></div>
    </PageHero>
    <section className="card mt-6 overflow-hidden">
      <div className="border-b px-6 py-4"><h2 className="font-bold text-navy">Active refurbishment jobs</h2></div>
      {plots.isError && <p className="border-b bg-red-50 px-6 py-3 text-sm text-red-700">{plots.error?.response?.data?.error?.message || 'Unable to load yard plots.'}</p>}
      <div className="overflow-x-auto">
        <table className="table min-w-[1000px]">
          <thead><tr><th>Vehicle / repair</th><th>Technician</th><th>Total estimate</th><th>Status</th><th>Workshop plot</th></tr></thead>
          <tbody>{rows.length ? rows.map((order) => (
            <tr key={order._id}>
              <td><strong>{order.vehicle?.registration || 'Vehicle'} · {order.title}</strong><p className="mt-1 text-xs text-slate-500">{order.description || '—'}</p></td>
              <td>{order.assignedTo?.name || '—'}</td>
              <td>{order.technicianEstimate?.submittedAt ? money(Number(order.estimatedLabour) + Number(order.estimatedParts)) : 'Awaiting estimate'}</td>
              <td><span className="badge bg-slate-100 text-slate-700">{order.status}</span></td>
              <td><WorkshopPlotMove order={order} plots={drawnPlots} availablePlots={workshopPlots} loading={plots.isLoading} /></td>
            </tr>
          )) : <tr><td colSpan="5" className="p-10 text-center text-slate-500">No active refurbishment jobs.</td></tr>}</tbody>
        </table>
      </div>
    </section>
  </>;
}

function WorkshopPlotMove({ order, plots, availablePlots, loading }) {
  const qc = useQueryClient();
  const [slot, setSlot] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const vehicleId = order.vehicle?._id || order.vehicle;
  const currentPlot = plots.find((plot) => String(plot.activeVehicle?._id || plot.activeVehicle || '') === String(vehicleId || ''));
  const move = useMutation({
    mutationFn: () => {
      const details = {
        vehicle: vehicleId,
        reason: 'Refurbishment stage: physically confirmed move to workshop plot',
        destinationType: 'workshop',
        physicalConfirmation: true,
      };
      return currentPlot
        ? api.post('/parking/relocate', { ...details, to: slot })
        : api.post('/parking/confirm', { ...details, slot });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['active-stage-plots'] });
      qc.invalidateQueries({ queryKey: ['parking-layout'] });
      qc.invalidateQueries({ queryKey: ['parking/slots'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setConfirmed(false);
      setSlot('');
    },
  });
  if (loading) return <span className="text-xs text-slate-500">Loading plots…</span>;
  if (currentPlot?.type === 'workshop') return <span className="text-sm font-semibold text-emerald-700">{currentPlot.code} · Workshop</span>;
  if (!availablePlots.length) return <span className="text-xs text-amber-800">Draw an available workshop plot first.</span>;
  return <div className="min-w-[220px] space-y-2">
    <select className="field" aria-label={`Workshop plot for ${order.vehicle?.registration || 'vehicle'}`} value={slot} onChange={(event) => { setSlot(event.target.value); setConfirmed(false); }}>
      <option value="">Select workshop plot…</option>
      {availablePlots.map((plot) => <option value={plot._id} key={plot._id}>{plot.code} · {plot.layout?.label || 'Workshop'}</option>)}
    </select>
    <label className="flex items-start gap-2 text-xs text-slate-600">
      <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
      I confirm the vehicle is physically at this plot.
    </label>
    <button className="btn-secondary px-3 py-2 text-xs" disabled={!slot || !confirmed || move.isPending} onClick={() => move.mutate()}>
      {move.isPending ? 'Recording move…' : 'Confirm workshop move'}
    </button>
    {move.isError && <p className="text-xs text-red-700">{move.error?.response?.data?.error?.message || 'Unable to record workshop move.'}</p>}
  </div>;
}
function CompletedHandoversPage() { const [selected, setSelected] = useState(null); const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then(r => r.data), retry: false }); const slots = useQuery({ queryKey: ['selling-slots'], queryFn: () => api.get('/parking/slots', { params: { limit: 100 } }).then(r => r.data), retry: false }); const handovers = (orders.data?.items || []).filter(x => x.status === 'Completed' && x.technicianCompletion?.readyForManager); const sellingSlots = (slots.data?.items || []).filter((x) => x.parkingLot && x.layout?.x != null && x.type === 'selling' && x.status === 'Available' && x.enabled !== false); return <><PageHero eyebrow="Manager handover control" title="Completed Handovers" description="Review completed work, move it to a drawn Selling plot, then complete final quality control."><div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Handovers</p><p className="text-2xl font-bold">{handovers.length}</p></div></PageHero><section className="card mt-6 overflow-hidden"><div className="border-b border-emerald-100 bg-emerald-50 px-6 py-4"><h2 className="font-bold text-emerald-900">Completed handovers awaiting selling-plot allocation</h2><p className="mt-1 text-sm text-emerald-800">Allocate a drawn Selling plot, then complete the final quality check before pricing.</p></div>{handovers.length ? handovers.map(x => { const done = x.managerHandover?.qualityStatus === 'Passed'; const allocated = Boolean(x.managerHandover?.sellingSlot); return <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5" key={x._id}><div><p className="font-bold text-navy">{x.vehicle?.registration || 'Vehicle'} · {x.title}</p><p className="mt-1 text-sm text-slate-600">{x.technicianCompletion.workCompleted}</p><p className="mt-1 text-xs text-slate-500">Technician: {x.assignedTo?.name || '—'} · Submitted {new Date(x.technicianCompletion.submittedAt).toLocaleString()}</p></div>{done ? <button className="btn-secondary opacity-60" disabled>Handover completed</button> : <button className="btn-primary" onClick={() => setSelected(x)}>{allocated ? 'Complete final quality' : 'Review & allocate plot'}</button>}</div>; }) : <p className="p-8 text-center text-slate-500">No completed technician handovers awaiting action.</p>}</section>{selected && <Handover order={selected} slots={sellingSlots} close={() => setSelected(null)}/>}</>; }
function Handover({ order, slots, close }) {
  const qc = useQueryClient();
  const [slot, setSlot] = useState('');
  const [allocated, setAllocated] = useState(Boolean(order.managerHandover?.sellingSlot));
  const [checks, setChecks] = useState({ roadworthy: false, repairs: false, finish: false, documents: false });
  const move = useMutation({
    mutationFn: () => api.post('/parking/relocate', { vehicle: order.vehicle?._id || order.vehicle, to: slot, reason: 'Refurbishment completed: manager allocated selling plot', destinationType: 'selling', physicalConfirmation: true }),
    onSuccess: async () => { await api.post(`/work-orders/${order._id}/manager-handover`, { phase: 'allocated' }); qc.invalidateQueries({ queryKey: ['selling-slots'] }); qc.invalidateQueries({ queryKey: ['active-stage-plots'] }); qc.invalidateQueries({ queryKey: ['parking-layout'] }); qc.invalidateQueries({ queryKey: ['work-orders'] }); setAllocated(true); },
  });
  const finalQa = useMutation({
    mutationFn: async () => {
      const quality = await api.post('/quality-checks', { vehicle: order.vehicle?._id || order.vehicle, checks: [
        { title: 'Roadworthiness and safety check' }, { title: 'Approved refurbishment work completed' }, { title: 'Exterior and interior presentation' }, { title: 'Keys, RC and handover items checked' },
      ] });
      const completed = quality.data;
      const qualityChecks = completed.checks.map((check) => ({ ...check, passed: true }));
      await api.patch(`/quality-checks/${completed._id}`, { checks: qualityChecks });
      await api.post(`/quality-checks/${completed._id}/decision`, { passed: true, note: 'Final quality control completed by Dealership Manager after refurbishment handover.' });
      return api.post(`/work-orders/${order._id}/manager-handover`, { phase: 'quality-passed' });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['work-orders'] }); qc.invalidateQueries({ queryKey: ['pricing-candidates'] }); close(); },
  });
  const allChecked = Object.values(checks).every(Boolean);
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4"><section className="mx-auto my-6 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="flex justify-between bg-navy px-6 py-5 text-white"><div><p className="text-xs font-bold uppercase tracking-widest text-[#cceb71]">Manager handover review</p><h2 className="mt-1 text-2xl font-bold">{order.vehicle?.registration} · {order.title}</h2></div><button onClick={close}><X/></button></header><div className="space-y-5 p-6"><section className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-500">Completed work</p><p className="mt-2 font-semibold text-navy">{order.technicianCompletion?.workCompleted}</p><p className="mt-2 text-sm text-slate-600">{order.technicianCompletion?.completionNotes}</p></section><div className="grid gap-4 sm:grid-cols-3"><Info label="Technician" value={order.assignedTo?.name}/><Info label="Repair total" value={money(Number(order.estimatedLabour)+Number(order.estimatedParts))}/><Info label="Submitted" value={new Date(order.technicianCompletion?.submittedAt).toLocaleString()}/></div>{!allocated ? <section className="rounded-xl border border-sky/20 bg-sky/5 p-5"><div className="flex items-center gap-2 font-bold text-navy"><MapPin size={18}/> Allocate selling slot</div><p className="mt-1 text-sm text-slate-600">This releases the vehicle’s existing inspection/workshop slot and occupies the selected Selling Slot.</p><select className="field mt-4" value={slot} onChange={e => setSlot(e.target.value)}><option value="">Select available selling slot…</option>{slots.map(x => <option value={x._id} key={x._id}>{x.code} · {x.zone}</option>)}</select><button className="btn-approve mt-4" disabled={!slot || move.isPending} onClick={() => move.mutate()}>{move.isPending ? 'Moving…' : 'Move to selling slot'}</button>{move.isError && <p className="mt-2 text-sm text-red-700">{move.error.response?.data?.error?.message || 'Unable to move vehicle. Create a Selling Slot first.'}</p>}</section> : <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5"><h3 className="font-bold text-emerald-900">Final quality check</h3><p className="mt-1 text-sm text-emerald-800">Confirm each item only after you physically verify the vehicle. Passing this unlocks Final Pricing.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{Object.entries({ roadworthy: 'Roadworthy and safety verified', repairs: 'All approved repairs completed', finish: 'Interior and exterior finish acceptable', documents: 'Keys and handover items verified' }).map(([key, label]) => <label className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-navy" key={key}><input type="checkbox" checked={checks[key]} onChange={(e) => setChecks({ ...checks, [key]: e.target.checked })}/>{label}</label>)}</div><button className="btn-approve mt-5" disabled={!allChecked || finalQa.isPending} onClick={() => finalQa.mutate()}>{finalQa.isPending ? 'Recording quality check…' : 'Pass final quality check & unlock pricing'}</button>{finalQa.isError && <p className="mt-2 text-sm text-red-700">{finalQa.error.response?.data?.error?.message || 'Unable to record final quality check.'}</p>}</section>}</div></section></div>;
}
function Info({label,value}) { return <div><p className="text-xs font-bold uppercase text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-navy">{value || '—'}</p></div>; }
