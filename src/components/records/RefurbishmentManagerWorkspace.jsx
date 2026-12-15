import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { PageHero } from '../layout/PageHero.jsx';
import { QuickAdd } from './QuickAdd.jsx';
import { OperationalListFilters } from '../ui/OperationalListFilters.jsx';

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export function RefurbishmentManagerWorkspace({ handoverOnly = false }) {
  if (!handoverOnly) return <ActiveRefurbishmentPage />;
  if (handoverOnly) return <CompletedHandoversPage />;
  const [selected, setSelected] = useState(null); const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then(r => r.data), retry: false }); const slots = useQuery({ queryKey: ['selling-slots'], queryFn: () => api.get('/parking/slots', { params: { limit: 100 } }).then(r => r.data), retry: false }); const rows = orders.data?.items || []; const handovers = rows.filter(x => x.status === 'Completed' && x.technicianCompletion?.readyForManager); const sellingSlots = (slots.data?.items || []).filter((x) => x.parkingLot && x.layout?.x != null && x.type === 'selling' && x.status === 'Available' && x.enabled !== false);
  return <><PageHero eyebrow="Manager workshop control" title="Refurbishment Progress" description="Review completed technician handovers, allocate a selling slot, then send the vehicle to final quality control."><div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Handovers awaiting action</p><p className="text-2xl font-bold">{handovers.length}</p></div></PageHero><section className="card mt-6 overflow-hidden"><div className="border-b border-emerald-100 bg-emerald-50 px-6 py-4"><h2 className="font-bold text-emerald-900">Completed handovers awaiting selling-slot allocation</h2><p className="mt-1 text-sm text-emerald-800">A vehicle is not ready for ecommerce yet. Review the completed work, move it to a Selling Slot, then complete final quality control.</p></div>{handovers.length ? handovers.map(x => <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5" key={x._id}><div><p className="font-bold text-navy">{x.vehicle?.registration || 'Vehicle'} · {x.title}</p><p className="mt-1 text-sm text-slate-600">{x.technicianCompletion.workCompleted}</p><p className="mt-1 text-xs text-slate-500">Technician: {x.assignedTo?.name || '—'} · Submitted {new Date(x.technicianCompletion.submittedAt).toLocaleString()}</p></div><button className="btn-primary" onClick={() => setSelected(x)}>Review & allocate slot</button></div>) : <p className="p-8 text-center text-slate-500">No completed technician handovers awaiting action.</p>}</section><section className="card mt-6 overflow-hidden"><div className="border-b px-6 py-4"><h2 className="font-bold text-navy">All refurbishment jobs</h2></div><div className="overflow-x-auto"><table className="table min-w-[800px]"><thead><tr><th>Vehicle / repair</th><th>Technician</th><th>Total estimate</th><th>Status</th></tr></thead><tbody>{rows.map(x => <tr key={x._id}><td><strong>{x.vehicle?.registration || 'Vehicle'} · {x.title}</strong><p className="mt-1 text-xs text-slate-500">{x.description || '—'}</p></td><td>{x.assignedTo?.name || '—'}</td><td>{x.technicianEstimate?.submittedAt ? money(Number(x.estimatedLabour) + Number(x.estimatedParts)) : 'Awaiting estimate'}</td><td><span className="badge bg-slate-100 text-slate-700">{x.status}</span></td></tr>)}</tbody></table></div></section>{selected && <Handover order={selected} slots={sellingSlots} close={() => setSelected(null)} />}</>;
}
function ActiveRefurbishmentPage() {
  const [reviewing, setReviewing] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState('active');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then((r) => r.data), retry: false });
  const plots = useQuery({ queryKey: ['active-stage-plots'], queryFn: () => api.get('/parking/slots', { params: { limit: 100 } }).then((r) => r.data.items || r.data), retry: false });
  const allRows = orders.data?.items || [];
  const activeRows = allRows.filter((order) => order.status !== 'Completed');
  const rows = view === 'history' ? allRows : activeRows;
  const statusOptions = [...new Set(rows.map((order) => order.status).filter(Boolean))].sort();
  const visibleRows = rows.filter((order) =>
    JSON.stringify(order).toLowerCase().includes(search.trim().toLowerCase()) &&
    (statusFilter === 'All statuses' || order.status === statusFilter)
  );
  const drawnPlots = (plots.data || []).filter((plot) => plot.parkingLot && plot.layout?.x != null);
  const workshopPlots = drawnPlots.filter((plot) => plot.type === 'workshop' && plot.status === 'Available' && plot.enabled !== false);
  return <>
    <PageHero eyebrow="Manager workshop control" title="Refurbishment Progress" description="Assign the refurbishment technician, review the repair estimate, then move approved work onto a workshop plot.">
      <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">{view === 'history' ? 'Jobs in history' : 'Active jobs'}</p><p className="text-2xl font-bold">{view === 'history' ? allRows.length : activeRows.length}</p></div>
    </PageHero>
    <section className="card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4">
        <h2 className="font-bold text-navy">{view === 'history' ? 'Refurbishment job history' : 'Active refurbishment jobs'}</h2>
        <button className="btn-primary" onClick={() => setAdding(true)}>Create refurbishment job</button>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
        <button className={`rounded-lg px-4 py-2 text-sm font-bold ${view === 'active' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setView('active'); setStatusFilter('All statuses'); }}>Active jobs ({activeRows.length})</button>
        <button className={`rounded-lg px-4 py-2 text-sm font-bold ${view === 'history' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setView('history'); setStatusFilter('All statuses'); }}>Created & completed history ({allRows.length})</button>
      </div>
      <OperationalListFilters
        search={search}
        onSearch={setSearch}
        filters={[{ label: 'Filter refurbishment jobs by status', value: statusFilter, defaultValue: 'All statuses', options: statusOptions, onChange: setStatusFilter }]}
        onClear={() => { setSearch(''); setStatusFilter('All statuses'); }}
      />
      {plots.isError && <p className="border-b bg-red-50 px-6 py-3 text-sm text-red-700">{plots.error?.response?.data?.error?.message || 'Unable to load yard plots.'}</p>}
      {view === 'active' ? <div className="overflow-x-auto">
        <table className="table min-w-[1000px]">
          <thead><tr><th>Vehicle / repair</th><th>Technician</th><th>Total estimate</th><th>Status</th><th>Estimate review</th><th>Workshop plot</th></tr></thead>
          <tbody>{visibleRows.length ? visibleRows.map((order) => (
            <tr key={order._id}>
              <td><strong>{order.vehicle?.registration || 'Vehicle'} · {order.title}</strong><p className="mt-1 text-xs text-slate-500">{order.description || '—'}</p></td>
              <td>{order.assignedTo?.name || '—'}</td>
              <td>{order.technicianEstimate?.submittedAt ? money(Number(order.estimatedLabour) + Number(order.estimatedParts)) : 'Awaiting estimate'}</td>
              <td><span className="badge bg-slate-100 text-slate-700">{order.status}</span></td>
              <td><div className="flex flex-col items-start gap-2">{order.status === 'Estimate Submitted' ? <button className="btn-primary px-3 py-2 text-xs" onClick={() => setReviewing(order)}>Review estimate</button> : order.managerEstimateReview?.decision === 'Approved' ? <span className="text-sm font-semibold text-emerald-700">Approved</span> : <span className="text-xs text-slate-500">{order.managerEstimateReview?.decision || 'Awaiting technician'}</span>}{['Open', 'Assigned'].includes(order.status) && <button className="btn-secondary px-3 py-2 text-xs" onClick={() => setAssigning(order)}>{order.assignedTo ? 'Change technician' : 'Assign technician'}</button>}</div></td>
              <td>{['Manager Approved', 'In Progress'].includes(order.status) ? <WorkshopPlotMove order={order} plots={drawnPlots} availablePlots={workshopPlots} loading={plots.isLoading} /> : <span className="text-xs text-slate-500">Approve estimate first</span>}</td>
            </tr>
          )) : <tr><td colSpan="6" className="p-10 text-center text-slate-500">{rows.length ? 'No refurbishment jobs match your search and filters.' : 'No active refurbishment jobs.'}</td></tr>}</tbody>
        </table>
      </div> : <div className="overflow-x-auto">
        <table className="table min-w-[1000px]">
          <thead><tr><th>Vehicle / repair</th><th>Technician</th><th>Total estimate</th><th>Status</th><th>Created</th><th>Technician handover</th></tr></thead>
          <tbody>{visibleRows.length ? visibleRows.map((order) => (
            <tr key={order._id}>
              <td><strong>{order.vehicle?.registration || 'Vehicle'} · {order.title}</strong><p className="mt-1 text-xs text-slate-500">{order.description || '—'}</p></td>
              <td>{order.assignedTo?.name || '—'}</td>
              <td>{order.technicianEstimate?.submittedAt ? money(Number(order.estimatedLabour) + Number(order.estimatedParts)) : 'Awaiting estimate'}</td>
              <td><span className="badge bg-slate-100 text-slate-700">{order.status}</span></td>
              <td>{order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</td>
              <td>{order.technicianCompletion?.submittedAt ? new Date(order.technicianCompletion.submittedAt).toLocaleString() : order.status === 'Completed' ? 'Completed; no handover report' : 'Not completed'}</td>
            </tr>
          )) : <tr><td colSpan="6" className="p-10 text-center text-slate-500">{allRows.length ? 'No refurbishment history matches your search and filters.' : 'No refurbishment jobs have been created yet.'}</td></tr>}</tbody>
        </table>
      </div>}
    </section>
    {reviewing && <EstimateReview order={reviewing} close={() => setReviewing(null)} />}
    {assigning && <AssignTechnician order={assigning} close={() => setAssigning(null)} />}
    {adding && <QuickAdd endpoint="work-orders" close={() => { setAdding(false); orders.refetch(); }} />}
  </>;
}

function AssignTechnician({ order, close }) {
  const qc = useQueryClient();
  const technicians = useQuery({
    queryKey: ['refurbishment-technicians'],
    queryFn: () => api.get('/refurbishment-technicians').then((response) => response.data),
    retry: false,
  });
  const [assignedTo, setAssignedTo] = useState(order.assignedTo?._id || '');
  const assignment = useMutation({
    mutationFn: () => api.patch(`/work-orders/${order._id}/assignment`, { assignedTo }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      close();
    },
  });
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"><form className="card w-full max-w-lg p-6" onSubmit={(event) => { event.preventDefault(); assignment.mutate(); }}>
    <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-wide text-sky">Workshop assignment</p><h2 className="mt-1 text-xl font-bold text-navy">{order.vehicle?.registration || 'Vehicle'} · {order.title}</h2></div><button type="button" className="icon-btn" onClick={close} aria-label="Close"><X size={18}/></button></div>
    <label className="label mt-5">Refurbishment Technician<select className="field mt-2" required value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)} disabled={technicians.isLoading || technicians.isError}><option value="">{technicians.isLoading ? 'Loading technicians…' : 'Select technician…'}</option>{(technicians.data || []).map((technician) => <option value={technician._id} key={technician._id}>{technician.name} · {technician.email}</option>)}</select></label>
    {technicians.isError && <p className="mt-2 text-sm text-red-700">{technicians.error.response?.data?.error?.message || 'Unable to load refurbishment technicians.'}</p>}
    {assignment.isError && <p className="mt-2 text-sm text-red-700">{assignment.error.response?.data?.error?.message || 'Unable to assign technician.'}</p>}
    <div className="mt-5 flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={close}>Cancel</button><button className="btn-primary" disabled={!assignedTo || assignment.isPending || technicians.isLoading}>{assignment.isPending ? 'Assigning…' : 'Assign job'}</button></div>
  </form></div>;
}

function EstimateReview({ order, close }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const review = useMutation({
    mutationFn: (decision) => api.post(`/work-orders/${order._id}/estimate-review`, { decision, reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      close();
    },
  });
  const estimate = order.technicianEstimate || {};
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"><section className="mx-auto my-6 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
    <header className="flex items-start justify-between bg-gradient-to-r from-navy to-[#135584] px-6 py-5 text-white"><div><p className="text-xs font-bold uppercase tracking-[.14em] text-[#cceb71]">Manager estimate review</p><h2 className="mt-1 text-2xl font-bold">{order.vehicle?.registration || 'Vehicle'} · {order.title}</h2><p className="mt-1 text-sm text-slate-200">Approve the repair plan or return it to the technician with a revision reason.</p></div><button className="rounded-lg bg-white/15 p-2" onClick={close}><X size={20}/></button></header>
    <div className="grid gap-5 p-6 sm:grid-cols-2">
      <Info label="Technician diagnosis" value={estimate.diagnosis}/>
      <Info label="Repair plan" value={estimate.repairPlan}/>
      <Info label="Parts required" value={estimate.partsRequired}/>
      <Info label="Safety / additional observations" value={estimate.safetyNotes}/>
      <Info label="Estimated labour" value={money(order.estimatedLabour)}/>
      <Info label="Estimated parts" value={money(order.estimatedParts)}/>
      <Info label="Estimated completion time" value={`${estimate.estimatedDays ?? '—'} days`}/>
      <Info label="Total repair estimate" value={money(Number(order.estimatedLabour) + Number(order.estimatedParts))}/>
      <label className="text-sm font-bold text-slate-700 sm:col-span-2">Manager note<textarea className="field mt-2 min-h-20" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required when requesting a revision; optional when approving."/></label>
      {review.isError && <p className="text-sm text-red-700 sm:col-span-2">{review.error.response?.data?.error?.message || 'Unable to save estimate review.'}</p>}
      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4 sm:col-span-2"><button className="btn-secondary" onClick={close}>Close</button><button className="btn-secondary" disabled={!reason.trim() || review.isPending} onClick={() => review.mutate('request-revision')}>Request revision</button><button className="btn-primary" disabled={review.isPending} onClick={() => review.mutate('approve')}>{review.isPending ? 'Saving…' : 'Approve estimate'}</button></div>
    </div>
  </section></div>;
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
function CompletedHandoversPage() {
  const [selected, setSelected] = useState(null);
  const [reviewing, setReviewing] = useState(null);
  const [view, setView] = useState('action');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then((response) => response.data), retry: false });
  const parkingLots = useQuery({ queryKey: ['parking-lots'], queryFn: () => api.get('/parking/lots').then((response) => response.data), retry: false });
  const lots = parkingLots.data || [];
  const preferredLot = lots.find((lot) => lot.name?.trim().toLowerCase().replace(/\s+/g, '-') === 'selling-yard');
  const savedLotPlots = useQuery({
    queryKey: ['selling-slots', lots.map((lot) => String(lot._id))],
    queryFn: async () => {
      const layouts = await Promise.all(lots.map((lot) =>
        api.get('/parking/layout', { params: { lotId: lot._id } })
      ));
      return layouts.flatMap((response) => response.data.slots || []);
    },
    enabled: lots.length > 0,
    retry: false,
  });
  const completedOrders = (orders.data?.items || []).filter((order) => order.status === 'Completed');
  const handoverStatus = (order) => {
    if (!order.technicianCompletion?.readyForManager) return 'Handover details missing';
    if (order.managerHandover?.qualityStatus === 'Passed') return 'Quality passed';
    if (order.managerHandover?.sellingSlot) return 'Quality check pending';
    return 'Awaiting plot allocation';
  };
  const statusOptions = view === 'history'
    ? [...new Set(completedOrders.map(handoverStatus))].sort()
    : ['Awaiting plot allocation', 'Quality check pending', 'Handover details missing'];
  const matchesFilters = (order) =>
    JSON.stringify(order).toLowerCase().includes(search.trim().toLowerCase()) &&
    (statusFilter === 'All statuses' || handoverStatus(order) === statusFilter);
  const handovers = completedOrders.filter((order) =>
    order.technicianCompletion?.readyForManager &&
    order.managerHandover?.qualityStatus !== 'Passed' &&
    matchesFilters(order)
  );
  const missingHandoverDetails = completedOrders.filter((order) =>
    !order.technicianCompletion?.readyForManager && matchesFilters(order)
  );
  const historyRows = completedOrders.filter(matchesFilters);
  const managerActionCount = completedOrders.filter((order) =>
    order.managerHandover?.qualityStatus !== 'Passed'
  ).length;
  const sellingSlots = (savedLotPlots.data || []).filter((slot) =>
    slot.parkingLot && slot.layout?.x != null && slot.type === 'selling' &&
    slot.status === 'Available' && slot.enabled !== false
  );
  const preferredSlot = sellingSlots
    .filter((slot) => preferredLot && String(slot.parkingLot?._id || slot.parkingLot) === String(preferredLot._id))
    .sort((a, b) => a.code.localeCompare(b.code))[0];
  return <>
    <PageHero eyebrow="Manager handover control" title="Completed Handovers" description="Review completed work, move it to a drawn Selling plot, then complete final quality control.">
      <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Completed jobs needing action</p><p className="text-2xl font-bold">{managerActionCount}</p></div>
    </PageHero>
    {(parkingLots.isError || savedLotPlots.isError) && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{parkingLots.error?.response?.data?.error?.message || savedLotPlots.error?.response?.data?.error?.message || 'Unable to load available selling plots.'}</p>}
    <div className="mt-6 flex flex-wrap gap-2">
      <button className={`rounded-lg px-4 py-2 text-sm font-bold ${view === 'action' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setView('action'); setStatusFilter('All statuses'); }}>Needs manager action</button>
      <button className={`rounded-lg px-4 py-2 text-sm font-bold ${view === 'history' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setView('history'); setStatusFilter('All statuses'); }}>Refurbishment history ({completedOrders.length})</button>
    </div>
    <section className="card mt-3 overflow-hidden">
      <OperationalListFilters
        search={search}
        onSearch={setSearch}
        filters={[{ label: 'Filter refurbishment by status', value: statusFilter, defaultValue: 'All statuses', options: statusOptions, onChange: setStatusFilter }]}
        onClear={() => { setSearch(''); setStatusFilter('All statuses'); }}
      />
      {view === 'history' ? (
        <div className="overflow-x-auto">
          <table className="table min-w-[1000px]">
            <thead><tr><th>Vehicle / repair</th><th>Technician</th><th>Work completed</th><th>Test results</th><th>Final condition</th><th>Final value estimate</th><th>Manager status</th><th>Submitted</th></tr></thead>
            <tbody>{historyRows.length ? historyRows.map((order) => (
              <tr key={order._id}>
                <td><strong>{order.vehicle?.registration || 'Vehicle'} · {order.title}</strong><p className="mt-1 text-xs text-slate-500">{order.description || '—'}</p></td>
                <td>{order.assignedTo?.name || '—'}</td>
                <td className="max-w-xs whitespace-normal">{order.technicianCompletion?.workCompleted || 'Not recorded'}</td>
                <td className="max-w-xs whitespace-normal">{order.technicianCompletion?.testResults || 'Not recorded'}</td>
                <td className="max-w-xs whitespace-normal">{order.technicianCompletion?.finalCondition || 'Not recorded'}</td>
                <td>{order.technicianCompletion?.finalValueEstimate ? money(order.technicianCompletion.finalValueEstimate) : '—'}</td>
                <td><span className="badge bg-slate-100 text-slate-700">{handoverStatus(order)}</span></td>
                <td>{order.technicianCompletion?.submittedAt ? new Date(order.technicianCompletion.submittedAt).toLocaleString() : '—'}</td>
              </tr>
            )) : <tr><td colSpan="8" className="p-10 text-center text-slate-500">{completedOrders.length ? 'No refurbishment history matches your search and filters.' : 'No completed refurbishment jobs yet.'}</td></tr>}</tbody>
          </table>
        </div>
      ) : <>
      <section className="overflow-hidden">
      <div className="border-b border-emerald-100 bg-emerald-50 px-6 py-4"><h2 className="font-bold text-emerald-900">Completed handovers awaiting selling-plot allocation</h2><p className="mt-1 text-sm text-emerald-800">Allocate a drawn Selling plot, then complete the final quality check before pricing.</p></div>
      {handovers.length ? handovers.map((order) => {
        const allocated = Boolean(order.managerHandover?.sellingSlot);
        return <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5" key={order._id}>
          <div>
            <p className="font-bold text-navy">{order.vehicle?.registration || 'Vehicle'} · {order.title}</p>
            <p className="mt-1 text-sm text-slate-600">{order.technicianCompletion.workCompleted}</p>
            <p className="mt-1 text-sm text-slate-600"><span className="font-semibold text-navy">Test results:</span> {order.technicianCompletion.testResults || 'Not recorded'}</p>
            <p className="mt-1 text-sm text-slate-600"><span className="font-semibold text-navy">Final condition:</span> {order.technicianCompletion.finalCondition || 'Not recorded'}</p>
            <p className="mt-1 text-sm font-semibold text-navy">Technician final-value estimate: {money(order.technicianCompletion.finalValueEstimate)}</p>
            <p className="mt-1 text-xs text-slate-500">Technician: {order.assignedTo?.name || '—'} · Submitted {new Date(order.technicianCompletion.submittedAt).toLocaleString()}</p>
          </div>
          <button className="btn-primary" onClick={() => setSelected(order)}>{allocated ? 'Complete final quality' : 'Review & allocate plot'}</button>
        </div>;
      }) : <p className="p-8 text-center text-slate-500">{completedOrders.length ? 'No handovers match your search and filters.' : 'No completed technician handovers awaiting action.'}</p>}
      </section>
    {missingHandoverDetails.length > 0 && <section className="mt-6 overflow-hidden rounded-xl border border-amber-200">
      <div className="border-b border-amber-200 bg-amber-50 px-6 py-4"><h2 className="font-bold text-amber-900">Completed jobs needing handover details</h2><p className="mt-1 text-sm text-amber-800">Older completed jobs may not have a technician completion report or final-value estimate. Review the repair estimate first; QA and pricing stay locked until the technician submits the missing handover.</p></div>
      {missingHandoverDetails.map((order) => {
        const estimateSubmitted = Boolean(order.technicianEstimate?.submittedAt);
        const estimateApproved = order.managerEstimateReview?.decision === 'Approved';
        return <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5" key={order._id}>
          <div>
            <p className="font-bold text-navy">{order.vehicle?.registration || 'Vehicle'} · {order.title}</p>
            <p className="mt-1 text-sm text-slate-600">Technician: {order.assignedTo?.name || 'Unassigned'} · Work order status: {order.status}</p>
            <p className="mt-1 text-sm font-semibold text-amber-800">{estimateApproved ? 'Manager approved; technician handover details are still needed.' : estimateSubmitted ? 'Technician estimate awaits manager review.' : 'No technician estimate is recorded for this completed job.'}</p>
          </div>
          {estimateSubmitted && !estimateApproved && <button className="btn-primary" onClick={() => setReviewing(order)}>Review repair estimate</button>}
        </div>;
      })}
    </section>}
      </>}
    </section>
    {selected && <Handover order={selected} slots={sellingSlots} plotsLoading={parkingLots.isLoading || savedLotPlots.isLoading} parkingLots={lots} preferredLotName={preferredLot?.name || 'selling-yard'} preferredSlotId={preferredSlot?._id} close={() => setSelected(null)} />}
    {reviewing && <EstimateReview order={reviewing} close={() => { setReviewing(null); orders.refetch(); }} />}
  </>;
}
function Handover({ order, slots, plotsLoading, parkingLots, preferredLotName, preferredSlotId, close }) {
  const qc = useQueryClient();
  const [slot, setSlot] = useState('');
  const [slotTouched, setSlotTouched] = useState(false);
  const [allocated, setAllocated] = useState(Boolean(order.managerHandover?.sellingSlot));
  const [checks, setChecks] = useState({ roadworthy: false, repairs: false, finish: false, documents: false });
  useEffect(() => {
    if (!slotTouched && preferredSlotId) setSlot(preferredSlotId);
  }, [preferredSlotId, slotTouched]);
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
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4"><section className="mx-auto my-6 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="flex justify-between bg-navy px-6 py-5 text-white"><div><p className="text-xs font-bold uppercase tracking-widest text-[#cceb71]">Manager handover review</p><h2 className="mt-1 text-2xl font-bold">{order.vehicle?.registration} · {order.title}</h2></div><button onClick={close}><X/></button></header><div className="space-y-5 p-6"><section className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase text-slate-500">Completed work</p><p className="mt-2 font-semibold text-navy">{order.technicianCompletion?.workCompleted}</p><p className="mt-4 text-xs font-bold uppercase text-slate-500">Tests performed and results</p><p className="mt-2 text-sm text-slate-600">{order.technicianCompletion?.testResults || 'Not recorded'}</p><p className="mt-4 text-xs font-bold uppercase text-slate-500">Final vehicle condition</p><p className="mt-2 text-sm text-slate-600">{order.technicianCompletion?.finalCondition || 'Not recorded'}</p><p className="mt-4 text-xs font-bold uppercase text-slate-500">Additional handover notes</p><p className="mt-2 text-sm text-slate-600">{order.technicianCompletion?.completionNotes}</p></section><div className="grid gap-4 sm:grid-cols-3"><Info label="Technician" value={order.assignedTo?.name}/><Info label="Repair total" value={money(Number(order.estimatedLabour)+Number(order.estimatedParts))}/><Info label="Submitted" value={new Date(order.technicianCompletion?.submittedAt).toLocaleString()}/></div>{!allocated ? <section className="rounded-xl border border-sky/20 bg-sky/5 p-5"><div className="flex items-center gap-2 font-bold text-navy"><MapPin size={18}/> Allocate selling slot</div><p className="mt-1 text-sm text-slate-600">Saved layout “{preferredLotName}” is selected by default when an available Selling plot exists. You can choose another available plot if needed.</p>{plotsLoading ? <p className="mt-4 text-sm text-slate-500">Loading drawn Selling plots…</p> : preferredSlotId ? <select className="field mt-4" value={slot} onChange={e => { setSlot(e.target.value); setSlotTouched(true); }}><option value="">Select available selling slot…</option>{slots.map(x => { const lotName = parkingLots.find(lot => String(lot._id) === String(x.parkingLot?._id || x.parkingLot))?.name; return <option value={x._id} key={x._id}>{x.code} · {lotName || x.zone}</option>; })}</select> : <><p className="mt-3 text-sm text-amber-800">No available Selling plot was found in “{preferredLotName}”. Choose another available Selling plot or configure one in Parking & Yard.</p><select className="field mt-2" value={slot} onChange={e => { setSlot(e.target.value); setSlotTouched(true); }}><option value="">Select available selling slot…</option>{slots.map(x => { const lotName = parkingLots.find(lot => String(lot._id) === String(x.parkingLot?._id || x.parkingLot))?.name; return <option value={x._id} key={x._id}>{x.code} · {lotName || x.zone}</option>; })}</select></>}<button className="btn-approve mt-4" disabled={plotsLoading || !slot || move.isPending} onClick={() => move.mutate()}>{move.isPending ? 'Moving…' : 'Move to selling slot'}</button>{move.isError && <p className="mt-2 text-sm text-red-700">{move.error.response?.data?.error?.message || 'Unable to move vehicle. Create a Selling Slot first.'}</p>}</section> : <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5"><h3 className="font-bold text-emerald-900">Final quality check</h3><p className="mt-1 text-sm text-emerald-800">Confirm each item only after you physically verify the vehicle. Passing this unlocks Final Pricing.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{Object.entries({ roadworthy: 'Roadworthy and safety verified', repairs: 'All approved repairs completed', finish: 'Interior and exterior finish acceptable', documents: 'Keys and handover items verified' }).map(([key, label]) => <label className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-navy" key={key}><input type="checkbox" checked={checks[key]} onChange={(e) => setChecks({ ...checks, [key]: e.target.checked })}/>{label}</label>)}</div><button className="btn-approve mt-5" disabled={!allChecked || finalQa.isPending} onClick={() => finalQa.mutate()}>{finalQa.isPending ? 'Recording quality check…' : 'Pass final quality check & unlock pricing'}</button>{finalQa.isError && <p className="mt-2 text-sm text-red-700">{finalQa.error.response?.data?.error?.message || 'Unable to record final quality check.'}</p>}</section>}</div></section></div>;
}
function Info({label,value}) { return <div><p className="text-xs font-bold uppercase text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-navy">{value || '—'}</p></div>; }
