import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Wrench, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { PageHero } from '../layout/PageHero.jsx';
import { OperationalListFilters } from '../ui/OperationalListFilters.jsx';
import { CompletionModal } from '../../pages/Activity.jsx';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
const empty = { diagnosis: '', repairPlan: '', partsRequired: '', estimatedLabour: '', estimatedParts: '', estimatedDays: '', safetyNotes: '' };

export function RefurbishmentTechnicianWorkspace() {
  const [selected, setSelected] = useState(null);
  const [handoverOrder, setHandoverOrder] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const orders = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then((r) => r.data), retry: false });
  const client = useQueryClient();
  const startWork = useMutation({
    mutationFn: (id) => api.patch(`/work-orders/${id}`, { status: 'In Progress' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['work-orders'] });
      orders.refetch();
    },
  });
  const rows = orders.data?.items || [];
  const statusOptions = [...new Set(rows.map((order) => order.status).filter(Boolean))].sort();
  const visibleRows = rows.filter((order) =>
    JSON.stringify(order).toLowerCase().includes(search.trim().toLowerCase()) &&
    (statusFilter === 'All statuses' || order.status === statusFilter)
  );
  return <>
    <PageHero eyebrow="Workshop workspace" title="My Assigned Refurbishment Jobs" description="Submit your repair estimate for manager approval. Once approved, start work, record testing and final condition, then hand the vehicle back to the manager.">
      <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Assigned jobs</p><p className="text-2xl font-bold">{rows.length}</p></div>
    </PageHero>
    <section className="card mt-6 overflow-hidden">
      <div className="border-b border-slate-100 px-6 py-5">
        <h2 className="text-lg font-bold text-navy">Technician job queue</h2>
        <p className="mt-1 text-sm text-slate-500">After the manager approves the repair estimate, start the job and submit repair, test, and condition details when finished.</p>
      </div>
      <OperationalListFilters
        search={search}
        onSearch={setSearch}
        filters={[{ label: 'Filter assigned jobs by status', value: statusFilter, defaultValue: 'All statuses', options: statusOptions, onChange: setStatusFilter }]}
        onClear={() => { setSearch(''); setStatusFilter('All statuses'); }}
      />
      {orders.isLoading ? <p className="p-6 text-slate-500">Loading assigned jobs…</p> : visibleRows.length ? (
        <div className="divide-y divide-slate-100">
          {visibleRows.map((order) => {
            const canEstimate = ['Assigned', 'Open', 'Estimate Revision Requested'].includes(order.status);
            const canStart = order.status === 'Manager Approved' && order.managerEstimateReview?.decision === 'Approved';
            const canSubmitHandover = order.status === 'In Progress' ||
              (order.status === 'Completed' && order.managerEstimateReview?.decision === 'Approved' && !order.technicianCompletion?.readyForManager);
            const handoverSubmitted = Boolean(order.technicianCompletion?.readyForManager);
            const buttonLabel = order.status === 'Estimate Submitted' ? 'Estimate submitted'
              : order.status === 'Cancelled' ? 'Job cancelled'
                : order.status === 'Estimate Revision Requested' ? 'Revise estimate'
                  : canStart ? (startWork.isPending && startWork.variables === order._id ? 'Starting work…' : 'Start work')
                    : canSubmitHandover ? 'Record tests & submit to manager'
                      : handoverSubmitted ? 'Handover submitted'
                        : order.status === 'Completed' ? 'Completed — manager review needed' : 'Prepare estimate';
            return <article className="flex flex-wrap items-center justify-between gap-5 px-6 py-5" key={order._id}>
              <div className="flex min-w-[280px] items-start gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky/10 text-sky"><Wrench size={19}/></span>
                <div>
                  <p className="font-bold text-navy">{order.vehicle?.registration || 'Vehicle'} · {order.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{order.description || 'No manager description provided.'}</p>
                  <p className="mt-2 text-xs font-semibold text-slate-500">Priority: {order.priority} · Manager notes: {order.notes || '—'}</p>
                  {order.managerEstimateReview?.reason && <p className="mt-2 text-xs font-semibold text-amber-700">Manager note: {order.managerEstimateReview.reason}</p>}
                  {startWork.isError && startWork.variables === order._id && <p role="alert" className="mt-2 text-xs text-red-700">{startWork.error.response?.data?.error?.message || 'Unable to start this job.'}</p>}
                </div>
              </div>
              <div className="min-w-[220px]">
                <span className="badge bg-slate-100 text-slate-700">{order.status}</span>
                {order.technicianEstimate?.submittedAt ? <p className="mt-2 text-xs text-emerald-700">Estimate sent · {money(order.estimatedLabour)} labour + {money(order.estimatedParts)} parts</p> : <p className="mt-2 text-xs text-slate-500">Estimate not submitted</p>}
                {order.technicianCompletion?.finalValueEstimate && <p className="mt-1 text-xs text-slate-600">Final-value estimate · {money(order.technicianCompletion.finalValueEstimate)}</p>}
              </div>
              {canEstimate ? <button className="btn-primary px-4 py-2" onClick={() => setSelected(order)}><ClipboardCheck size={16}/>{buttonLabel}</button>
                : canStart ? <button className="btn-primary px-4 py-2" disabled={startWork.isPending} onClick={() => startWork.mutate(order._id)}>{startWork.isPending ? 'Starting work…' : 'Start work'}</button>
                  : canSubmitHandover ? <button className="btn-primary px-4 py-2" onClick={() => setHandoverOrder(order)}>{buttonLabel}</button>
                    : <button className="btn-secondary px-4 py-2" disabled>{buttonLabel}</button>}
            </article>;
          })}
        </div>
      ) : <p className="p-10 text-center text-slate-500">{rows.length ? 'No assigned refurbishment jobs match your search and filters.' : 'No refurbishment jobs are assigned to you yet.'}</p>}
    </section>
    {selected && <EstimateModal order={selected} close={() => setSelected(null)} refresh={() => orders.refetch()}/>}
    {handoverOrder && <CompletionModal jobs={[handoverOrder]} selectedJobId={handoverOrder._id} close={() => setHandoverOrder(null)}/>}
  </>;
}

function EstimateModal({ order, close, refresh }) {
  const qc = useQueryClient(); const prior = order.technicianEstimate || {}; const [form, setForm] = useState({ diagnosis: prior.diagnosis || '', repairPlan: prior.repairPlan || '', partsRequired: prior.partsRequired || '', estimatedLabour: order.estimatedLabour || '', estimatedParts: order.estimatedParts || '', estimatedDays: prior.estimatedDays ?? '', safetyNotes: prior.safetyNotes || '' });
  const submit = useMutation({ mutationFn: () => api.post(`/work-orders/${order._id}/technician-estimate`, { ...form, estimatedLabour: Number(form.estimatedLabour), estimatedParts: Number(form.estimatedParts), estimatedDays: Number(form.estimatedDays) }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['work-orders'] }); refresh(); close(); } });
  const total = Number(form.estimatedLabour || 0) + Number(form.estimatedParts || 0); const set = (key, value) => setForm({ ...form, [key]: value });
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"><form className="mx-auto my-5 w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}><header className="flex items-start justify-between bg-gradient-to-r from-navy to-[#135584] px-6 py-5 text-white"><div><p className="text-xs font-bold uppercase tracking-[.14em] text-[#cceb71]">Refurbishment technician report</p><h2 className="mt-1 text-2xl font-bold">{order.vehicle?.registration || 'Vehicle'} · {order.title}</h2><p className="mt-1 text-sm text-slate-200">Submit your repair plan and estimate to the Dealership Manager.</p></div><button type="button" className="rounded-lg bg-white/15 p-2" onClick={close}><X size={20}/></button></header><div className="grid gap-5 p-6 md:grid-cols-2"><Field label="Diagnosis / condition found"><textarea required className="field mt-2 min-h-24" value={form.diagnosis} onChange={(e) => set('diagnosis', e.target.value)} placeholder="What did you inspect and what is the condition?"/></Field><Field label="Repair work planned"><textarea required className="field mt-2 min-h-24" value={form.repairPlan} onChange={(e) => set('repairPlan', e.target.value)} placeholder="Describe the repair, replacement, paint, polish, or service work."/></Field><Field label="Parts required"><textarea className="field mt-2 min-h-20" value={form.partsRequired} onChange={(e) => set('partsRequired', e.target.value)} placeholder="Example: front brake pads, engine oil, bumper clips"/></Field><Field label="Safety / additional observation"><textarea className="field mt-2 min-h-20" value={form.safetyNotes} onChange={(e) => set('safetyNotes', e.target.value)} placeholder="Any safety risk, hidden damage, or manager approval needed"/></Field><Field label="Estimated labour cost (₹)"><input required className="field mt-2" type="number" min="0" value={form.estimatedLabour} onChange={(e) => set('estimatedLabour', e.target.value)}/></Field><Field label="Estimated parts cost (₹)"><input required className="field mt-2" type="number" min="0" value={form.estimatedParts} onChange={(e) => set('estimatedParts', e.target.value)}/></Field><Field label="Estimated completion time (days)"><input required className="field mt-2" type="number" min="0" value={form.estimatedDays} onChange={(e) => set('estimatedDays', e.target.value)}/></Field><div className="rounded-xl bg-sky/5 p-4"><p className="text-xs font-bold uppercase tracking-wide text-sky">Total estimate</p><p className="mt-2 text-2xl font-bold text-navy">{money(total)}</p><p className="mt-1 text-xs text-slate-500">Labour + parts. The manager receives this for approval.</p></div><div className="flex justify-end gap-3 border-t border-slate-100 pt-5 md:col-span-2"><button type="button" className="btn-secondary" onClick={close}>Cancel</button><button className="btn-primary" disabled={submit.isPending}>{submit.isPending ? 'Submitting…' : 'Submit estimate to manager'}</button></div>{submit.isError && <p className="text-sm text-red-700 md:col-span-2">{submit.error.response?.data?.error?.message || 'Unable to submit the estimate.'}</p>}</div></form></div>;
}
function Field({ label, children }) { return <label className="block text-sm font-bold text-slate-700">{label}{children}</label>; }
