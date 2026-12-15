import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHero } from '../components/layout/PageHero.jsx';
import { OperationalListFilters } from '../components/ui/OperationalListFilters.jsx';

export function Activity({ user }) {
  const [handover, setHandover] = useState(null);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('All modules');
  const [actionFilter, setActionFilter] = useState('All actions');
  const q = useQuery({
    queryKey: ['activity'],
    queryFn: () => api.get('/activity').then((r) => r.data),
    retry: false,
  });
  const events = q.data || [];
  const moduleOptions = [...new Set(events.map((event) => event.entity).filter(Boolean))].sort();
  const actionOptions = [...new Set(events.map((event) => event.action).filter(Boolean))].sort();
  const visibleEvents = events.filter((event) =>
    JSON.stringify(event).toLowerCase().includes(search.trim().toLowerCase()) &&
    (moduleFilter === 'All modules' || event.entity === moduleFilter) &&
    (actionFilter === 'All actions' || event.action === actionFilter)
  );
  const isRefurbishmentTechnician = user?.operationalProfile === 'Refurbishment Technician';
  const technicianJobs = useQuery({ queryKey: ['work-orders'], queryFn: () => api.get('/work-orders', { params: { limit: 100 } }).then((r) => r.data), enabled: user?.operationalProfile === 'Refurbishment Technician', retry: false });
  return (
    <>
      <PageHero
        eyebrow={isRefurbishmentTechnician ? 'Refurbishment handover register' : 'Protected audit trail'}
        title={isRefurbishmentTechnician ? 'My completed handovers' : 'Activity history'}
        description={isRefurbishmentTechnician ? 'Your submitted completion handovers for manager review and selling-slot allocation.' : 'Review a chronological record of authorised actions and significant operational changes.'}
      >
        <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right">
          <p className="text-xs text-slate-200">Recent events</p>
          <p className="text-2xl font-bold">{events.length}</p>
        </div>
      </PageHero>
      {user?.operationalProfile === 'Refurbishment Technician' && <div className="mt-6 flex justify-end"><button className="btn-primary" onClick={() => setHandover(true)}>Complete refurbishment handover</button></div>}
      <div className="card mt-6 overflow-auto">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-navy">{isRefurbishmentTechnician ? 'Submitted refurbishment handovers' : 'Recent activity'}</h2>
          <p className="mt-1 text-xs text-slate-500">{isRefurbishmentTechnician ? 'Only completed-work handovers are shown here.' : 'Append-only operational and security history'}</p>
        </div>
        <OperationalListFilters
          search={search}
          onSearch={setSearch}
          filters={[
            { label: 'Filter activity by module', value: moduleFilter, defaultValue: 'All modules', options: moduleOptions, onChange: setModuleFilter },
            { label: 'Filter activity by action', value: actionFilter, defaultValue: 'All actions', options: actionOptions, onChange: setActionFilter },
          ]}
          onClear={() => { setSearch(''); setModuleFilter('All modules'); setActionFilter('All actions'); }}
        />
        {q.isLoading ? (
          <p className="p-6 text-slate-500">Loading activity…</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>{isRefurbishmentTechnician ? 'Submitted date' : 'When'}</th>
                <th>Action</th>
                <th>Module</th>
                {!isRefurbishmentTechnician && <th>Record</th>}
                {isRefurbishmentTechnician && <th>Submitted work overview</th>}
              </tr>
            </thead>
            <tbody>
              {visibleEvents.length ? (
                visibleEvents.map((a) => (
                  <tr key={a._id}>
                    <td>{new Date(a.createdAt).toLocaleString()}</td>
                    <td>
                      <span className="badge bg-blue-50 text-sky">{a.action}</span>
                    </td>
                    <td>{a.entity}</td>
                    {!isRefurbishmentTechnician && <td className="font-mono text-xs">{a.entityId}</td>}
                    {isRefurbishmentTechnician && <td className="max-w-md text-sm text-slate-600">{a.data?.workCompleted || a.data?.title || 'Completed refurbishment handover submitted for manager review.'}</td>}
                  </tr>
                ))
              ) : (
                <tr>
                    <td colSpan={isRefurbishmentTechnician ? 4 : 4} className="py-12 text-center text-slate-500">
                    {events.length ? 'No activity matches your search and filters.' : isRefurbishmentTechnician ? 'No refurbishment handovers have been submitted yet.' : 'No authorised activity is available yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      {handover && <CompletionModal jobs={technicianJobs.data?.items || []} close={() => setHandover(null)} />}
    </>
  );
}
export function CompletionModal({ jobs, close, selectedJobId = '' }) {
  const qc = useQueryClient();
  const [id, setId] = useState(selectedJobId);
  const [workCompleted, setWorkCompleted] = useState('');
  const [testResults, setTestResults] = useState('');
  const [finalCondition, setFinalCondition] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [finalValueEstimate, setFinalValueEstimate] = useState('');
  const complete = useMutation({
    mutationFn: () => api.post(`/work-orders/${id}/complete-handover`, {
      workCompleted,
      testResults,
      finalCondition,
      completionNotes,
      finalValueEstimate: Number(finalValueEstimate),
      readyForManager: true,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['work-orders'] });
      qc.invalidateQueries({ queryKey: ['activity'] });
      close();
    },
  });
  const eligible = jobs.filter((job) =>
    job.status === 'In Progress' ||
    (job.status === 'Completed' &&
      job.managerEstimateReview?.decision === 'Approved' &&
      !job.technicianCompletion?.readyForManager)
  );
  return <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm" onClick={close}>
    <aside
      aria-labelledby="refurbishment-handover-title"
      aria-modal="true"
      className="absolute inset-y-0 right-0 flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl"
      role="dialog"
      onClick={(event) => event.stopPropagation()}
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-5 sm:px-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.14em] text-sky">Refurbishment handover</p>
          <h2 id="refurbishment-handover-title" className="mt-1 text-xl font-bold text-navy">Complete refurbishment handover</h2>
          <p className="mt-1 text-sm text-slate-500">Record repairs, test results, final condition, and your estimate of the vehicle’s value for manager review.</p>
        </div>
        <button type="button" className="icon-btn shrink-0" onClick={close} aria-label="Close handover drawer"><X size={18}/></button>
      </header>
      <form className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-7" onSubmit={(e) => { e.preventDefault(); complete.mutate(); }}>
        <label className="label">Assigned vehicle / work order
          <select className="field mt-2" required value={id} onChange={(e) => setId(e.target.value)}>
            <option value="">Select approved job…</option>
            {eligible.map((job) => <option value={job._id} key={job._id}>{job.vehicle?.registration || 'Vehicle'} · {job.title}</option>)}
          </select>
        </label>
        <label className="label">Work completed<textarea required className="field mt-2 min-h-24" value={workCompleted} onChange={(e) => setWorkCompleted(e.target.value)} placeholder="List completed repairs, replacements, paint, polishing, and service work."/></label>
        <label className="label">Tests performed and results<textarea required className="field mt-2 min-h-24" value={testResults} onChange={(e) => setTestResults(e.target.value)} placeholder="Record the checks or road test performed and whether each passed or needs attention."/></label>
        <label className="label">Final vehicle condition<textarea required className="field mt-2 min-h-24" value={finalCondition} onChange={(e) => setFinalCondition(e.target.value)} placeholder="Describe the vehicle’s condition after refurbishment and note any remaining issues."/></label>
        <label className="label">Additional handover notes<textarea required className="field mt-2 min-h-24" value={completionNotes} onChange={(e) => setCompletionNotes(e.target.value)} placeholder="Mention pending items and whether the vehicle is ready for manager review."/></label>
        <label className="label">Estimated final vehicle value (₹)<input className="field mt-2" type="number" min="1" required value={finalValueEstimate} onChange={(e) => setFinalValueEstimate(e.target.value)} placeholder="Technician estimate for manager/dealer review"/></label>
        {complete.isError && <p role="alert" className="text-sm text-red-700">{complete.error.response?.data?.error?.message || 'Unable to submit handover.'}</p>}
        {!eligible.length && <p className="text-sm text-amber-800">There are no approved jobs ready for handover.</p>}
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
          <button type="button" className="btn-secondary" onClick={close}>Cancel</button>
          <button className="btn-primary" disabled={complete.isPending || !eligible.length}>{complete.isPending ? 'Submitting…' : 'Submit completed work & value'}</button>
        </div>
      </form>
    </aside>
  </div>;
}
