import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { OperationalListFilters } from '../ui/OperationalListFilters.jsx';

const blank = (category = 'Mechanical') => ({ title: '', category, result: 'Not Inspected', severity: 'Medium', notes: '', recommendedAction: '', estimatedRepairCost: 0 });
const rupees = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

export function SeniorTechnicianWorkspace() {
  const [selected, setSelected] = useState(null);
  const [selectedHistory, setSelectedHistory] = useState(null);
  const [view, setView] = useState('active');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const queue = useQuery({ queryKey: ['technical-inspections'], queryFn: () => api.get('/technical-inspections').then((r) => r.data), retry: false });
  const history = useQuery({ queryKey: ['technical-inspection-history'], queryFn: () => api.get('/technical-inspections', { params: { history: true } }).then((r) => r.data), retry: false });
  const activeItems = queue.data || [];
  const historyItems = history.data || [];
  const items = view === 'history' ? historyItems : activeItems;
  const statusOptions = [...new Set(items.map(({ report }) => report.status).filter(Boolean))].sort();
  const visibleItems = items.filter(({ report, intake }) =>
    JSON.stringify({ report, intake }).toLowerCase().includes(search.trim().toLowerCase()) &&
    (statusFilter === 'All statuses' || report.status === statusFilter)
  );
  const currentQuery = view === 'history' ? history : queue;
  const queueError = queue.error?.response?.data?.error?.message || queue.error?.message;
  const historyError = history.error?.response?.data?.error?.message || history.error?.message;
  return <>
    <section className="mt-6 rounded-2xl bg-gradient-to-r from-navy to-[#135584] px-6 py-6 text-white">
      <p className="text-xs font-bold uppercase tracking-[.14em] text-[#cceb71]">Senior Technician workspace</p>
      <h1 className="mt-2 text-2xl font-bold">Technical Inspection Queue</h1>
      <p className="mt-2 text-sm text-slate-200">Inspect the vehicle, record issues and costs, then submit the technical report to the Manager.</p>
    </section>
    <section className="card mt-6 overflow-hidden">
      <div className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
        <button className={`rounded-lg px-4 py-2 text-sm font-bold ${view === 'active' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setView('active'); setStatusFilter('All statuses'); }}>Active queue ({activeItems.length})</button>
        <button className={`rounded-lg px-4 py-2 text-sm font-bold ${view === 'history' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setView('history'); setStatusFilter('All statuses'); }}>Inspection history ({historyItems.length})</button>
      </div>
      <OperationalListFilters search={search} onSearch={setSearch} filters={[{ label: 'Filter inspections by status', value: statusFilter, defaultValue: 'All statuses', options: statusOptions, onChange: setStatusFilter }]} onClear={() => { setSearch(''); setStatusFilter('All statuses'); }} />
      {currentQuery.isLoading ? <p className="p-6 text-slate-500">{view === 'history' ? 'Loading inspection history…' : 'Loading technical assignments…'}</p> : currentQuery.isError ? (
        <div className="p-8 text-center">
          <p role="alert" className="text-sm text-red-700">{view === 'history' ? historyError || 'Could not load inspection history.' : queueError || 'Could not load technical inspections.'}</p>
          <button className="btn-secondary mt-3" onClick={() => currentQuery.refetch()}>Retry</button>
        </div>
      ) : visibleItems.length && view === 'active' ? (
        <div className="overflow-x-auto">
          <table className="table min-w-[1000px]">
            <thead><tr><th>Vehicle</th><th>Inspection type</th><th>Inspection slot</th><th>Advisor handoff</th><th>Road test</th><th>Status</th><th className="text-right">Action</th></tr></thead>
            <tbody>{visibleItems.map(({ report, intake }) => <tr key={report._id}>
              <td><p className="font-bold text-navy">{report.vehicle?.registration || 'Vehicle'}</p><p className="mt-1 text-xs text-slate-500">{[report.vehicle?.year, report.vehicle?.make, report.vehicle?.model].filter(Boolean).join(' · ')}</p></td>
              <td className="capitalize">{report.kind}</td>
              <td>{report.vehicle?.currentLocation?.code || intake?.parkingSlot?.code || '—'}</td>
              <td>{intake?.advisorNotes || 'No advisor notes'}</td>
              <td>{intake?.roadTest ? `${intake.roadTest.durationMinutes || 0} min` : 'Not recorded'}</td>
              <td><span className="badge bg-slate-100 text-slate-700">{report.status}</span></td>
              <td className="text-right"><button className="btn-primary px-3 py-2 text-xs" onClick={() => setSelected({ report, intake })}>Inspect vehicle</button></td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : visibleItems.length && view === 'history' ? (
        <div className="overflow-x-auto">
          <table className="table min-w-[1000px]">
            <thead><tr><th>Vehicle</th><th>Inspection type</th><th>Status</th><th>Findings</th><th>Submitted / reviewed</th><th className="text-right">Report</th></tr></thead>
            <tbody>{visibleItems.map(({ report }) => <tr key={report._id}>
              <td><p className="font-bold text-navy">{report.vehicle?.registration || 'Vehicle'}</p><p className="mt-1 text-xs text-slate-500">{[report.vehicle?.year, report.vehicle?.make, report.vehicle?.model].filter(Boolean).join(' · ')}</p></td>
              <td className="capitalize">{report.kind}</td>
              <td><span className="badge bg-slate-100 text-slate-700">{report.status}</span></td>
              <td>{report.findings?.length || 0}</td>
              <td>{new Date(report.reviewedAt || report.submittedAt || report.updatedAt).toLocaleString()}</td>
              <td className="text-right"><button className="btn-secondary px-3 py-2 text-xs" onClick={() => setSelectedHistory(report)}>View report</button></td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : <p className="p-10 text-center text-slate-500">{items.length ? 'No inspections match your search and filters.' : view === 'history' ? 'No completed inspections in your history yet.' : 'No technical inspections are assigned to you.'}</p>}
    </section>
    {selected && <InspectionModal item={selected} close={() => setSelected(null)} refresh={() => queue.refetch()}/>}
    {selectedHistory && <InspectionHistoryDetails report={selectedHistory} close={() => setSelectedHistory(null)}/>}
  </>;
}

function InspectionModal({ item, close, refresh }) {
  const client = useQueryClient(); const [findings, setFindings] = useState(item.report.findings?.length ? item.report.findings : [blank(item.report.kind === 'structural' ? 'Structural' : 'Mechanical')]); const [notes, setNotes] = useState(item.report.diagnostics?.notes || ''); const [recommendation, setRecommendation] = useState(item.report.recommendation || 'Manager Review Required');
  const payload = () => ({ status: 'In Progress', findings: findings.filter((finding) => finding.title.trim()), diagnostics: { source: 'Senior Technician inspection', notes }, recommendation });
  const save = useMutation({ mutationFn: () => api.patch(`/inspections/${item.report._id}`, payload()), onSuccess: () => { refresh(); client.invalidateQueries({ queryKey: ['technical-inspections'] }); } });
  const submit = useMutation({ mutationFn: async () => { await api.patch(`/inspections/${item.report._id}`, payload()); return api.post(`/inspections/${item.report._id}/submit`); }, onSuccess: () => { refresh(); close(); client.invalidateQueries({ queryKey: ['technical-inspections'] }); client.invalidateQueries({ queryKey: ['technical-inspection-history'] }); } });
  const update = (index, key, value) => setFindings(findings.map((finding, current) => current === index ? { ...finding, [key]: value } : finding)); const total = findings.reduce((sum, finding) => sum + Number(finding.estimatedRepairCost || 0), 0); const error = save.error?.response?.data?.error?.message || submit.error?.response?.data?.error?.message;
  return (
    <div className="fixed inset-0 z-[110] bg-[#242321]/60 backdrop-blur-sm" onClick={close}>
      <aside
        aria-labelledby="technical-inspection-title"
        aria-modal="true"
        className="absolute inset-y-0 right-0 flex h-full w-full max-w-3xl flex-col overflow-hidden border-l border-[#d3c5b1] bg-[#fffdf8] shadow-2xl"
        role="dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b-2 border-[#d8b151] bg-[#e8dfcf] px-4 py-4 text-[#302820] sm:px-6 sm:py-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-[#8b6721]">Senior Technician · {item.report.kind} inspection</p>
            <h2 id="technical-inspection-title" className="mt-1 text-xl font-bold sm:text-2xl">{item.report.vehicle?.registration || 'Vehicle'}</h2>
            <p className="mt-1 text-sm text-[#6f6253]">Physical intake information only. Customer identity documents are hidden.</p>
          </div>
          <button type="button" className="rounded-lg border border-[#d3c5b1] p-2 text-[#302820] transition hover:bg-white" onClick={close} aria-label="Close inspection">
            <X size={20}/>
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          <section className="grid gap-4 rounded-xl border border-[#e3dccf] bg-[#f6f3ec] p-4 md:grid-cols-3">
            <Info label="Inspection slot" value={item.report.vehicle?.currentLocation?.code || item.intake?.parkingSlot?.code || '—'}/>
            <Info label="Road test" value={item.intake?.roadTest ? `${item.intake.roadTest.durationMinutes || 0} minutes` : 'Not recorded'}/>
            <Info label="Advisor notes" value={item.intake?.advisorNotes || 'None'}/>
          </section>
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-[#302820]">Technical findings</h3>
                <p className="mt-1 text-sm text-[#6f6253]">Record each inspected issue, its severity, and estimated repair cost.</p>
              </div>
              <button className="btn-secondary px-3 py-2 text-xs" onClick={() => setFindings([...findings, blank()])}>Add finding</button>
            </div>
            <div className="mt-4 space-y-4">
              {findings.map((finding, index) => (
                <div className="rounded-xl border border-[#e3dccf] bg-white p-4" key={index}>
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="label md:col-span-2">Issue title<input className="field mt-2" placeholder="Example: Front suspension noise" value={finding.title} onChange={(event) => update(index, 'title', event.target.value)}/></label>
                    <label className="label">Issue category<select className="field mt-2" value={finding.category} onChange={(event) => update(index, 'category', event.target.value)}>{['Mechanical', 'Electrical', 'Body', 'Structural', 'Tyres & brakes'].map((value) => <option key={value}>{value}</option>)}</select></label>
                    <label className="label">Inspection result<select className="field mt-2" value={finding.result} onChange={(event) => update(index, 'result', event.target.value)}>{['Pass', 'Advisory', 'Fail', 'Critical', 'Not Inspected'].map((value) => <option key={value}>{value}</option>)}</select></label>
                    <label className="label">Issue severity<select className="field mt-2" value={finding.severity} onChange={(event) => update(index, 'severity', event.target.value)}>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select></label>
                    <label className="label">Estimated repair cost (₹)<input className="field mt-2" type="number" min="0" value={finding.estimatedRepairCost} onChange={(event) => update(index, 'estimatedRepairCost', event.target.value)}/></label>
                    <label className="label md:col-span-2">Observation / diagnosis<textarea className="field mt-2 min-h-20" value={finding.notes} onChange={(event) => update(index, 'notes', event.target.value)}/></label>
                    <label className="label">Recommended repair action<textarea className="field mt-2 min-h-20" value={finding.recommendedAction} onChange={(event) => update(index, 'recommendedAction', event.target.value)}/></label>
                  </div>
                  {findings.length > 1 && <button className="mt-3 text-xs font-semibold text-red-700" onClick={() => setFindings(findings.filter((_, current) => current !== index))}>Remove finding</button>}
                </div>
              ))}
            </div>
          </section>
          <section className="grid gap-4 rounded-xl border border-[#ead8a8] bg-[#fff9e8] p-4 sm:p-5 md:grid-cols-2">
            <label className="label">Acquisition recommendation<select className="field mt-2" value={recommendation} onChange={(event) => setRecommendation(event.target.value)}>{['Suitable to Acquire', 'Manager Review Required', 'Not Suitable'].map((value) => <option key={value}>{value}</option>)}</select></label>
            <div><p className="label">Estimated repair total</p><p className="mt-3 text-2xl font-bold text-[#302820]">{rupees(total)}</p></div>
            <label className="label md:col-span-2">Overall technical summary<textarea className="field mt-2 min-h-24" value={notes} onChange={(event) => setNotes(event.target.value)}/></label>
          </section>
          <div className="flex flex-col-reverse gap-3 border-t border-[#e3dccf] pt-5 sm:flex-row sm:justify-between">
            <button className="btn-secondary w-full sm:w-auto" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save draft'}</button>
            <button className="btn-primary w-full sm:w-auto" disabled={submit.isPending || !findings.some((finding) => finding.title.trim())} onClick={() => submit.mutate()}>{submit.isPending ? 'Sending…' : 'Submit to Manager'}</button>
          </div>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
      </aside>
    </div>
  );
}

function InspectionHistoryDetails({ report, close }) {
  const findings = report.findings || [];
  const repairTotal = findings.reduce((total, finding) => total + Number(finding.estimatedRepairCost || 0), 0);
  return <div className="fixed inset-0 z-[110] bg-[#242321]/60 backdrop-blur-sm" onClick={close}>
    <aside aria-modal="true" className="absolute inset-y-0 right-0 flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[#d3c5b1] bg-[#fffdf8] shadow-2xl" role="dialog" onClick={(event) => event.stopPropagation()}>
      <header className="flex items-start justify-between gap-4 border-b-2 border-[#d8b151] bg-[#e8dfcf] px-4 py-4 text-[#302820] sm:px-6 sm:py-5">
        <div><p className="text-xs font-bold uppercase tracking-[.14em] text-[#8b6721]">Inspection history · {report.kind}</p><h2 className="mt-1 text-xl font-bold sm:text-2xl">{report.vehicle?.registration || 'Vehicle'}</h2><p className="mt-1 text-sm text-[#6f6253]">{report.status} · {new Date(report.reviewedAt || report.submittedAt || report.updatedAt).toLocaleString()}</p></div>
        <button type="button" className="rounded-lg border border-[#d3c5b1] p-2 text-[#302820] transition hover:bg-white" onClick={close} aria-label="Close inspection history"><X size={20}/></button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        <section className="grid gap-4 rounded-xl border border-[#e3dccf] bg-[#f6f3ec] p-4 sm:grid-cols-2">
          <Info label="Recommendation" value={report.recommendation || '—'}/>
          <Info label="Estimated repair total" value={rupees(repairTotal)}/>
          <Info label="Technical summary" value={report.diagnostics?.notes || 'No summary recorded.'}/>
          <Info label="Review note" value={report.reviewNote || 'No manager review note.'}/>
        </section>
        <section>
          <h3 className="font-bold text-[#302820]">Recorded findings</h3>
          {findings.length ? <div className="mt-3 space-y-3">{findings.map((finding) => <article className="rounded-xl border border-[#e3dccf] bg-white p-4" key={finding._id || `${finding.title}-${finding.category}`}>
            <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-bold text-navy">{finding.title}</p><p className="mt-1 text-xs text-slate-500">{finding.category || 'General'} · {finding.severity || 'Severity not recorded'}</p></div><span className="badge bg-slate-100 text-slate-700">{finding.result}</span></div>
            {finding.notes && <p className="mt-3 text-sm text-slate-600">{finding.notes}</p>}
            {finding.recommendedAction && <p className="mt-2 text-sm font-medium text-slate-700">Recommended action: {finding.recommendedAction}</p>}
            <p className="mt-2 text-sm font-semibold text-navy">Estimated repair: {rupees(finding.estimatedRepairCost)}</p>
          </article>)}</div> : <p className="mt-3 text-sm text-slate-500">No findings were recorded.</p>}
        </section>
        <section>
          <h3 className="font-bold text-[#302820]">Activity history</h3>
          {report.history?.length ? <ol className="mt-3 space-y-3 border-l-2 border-[#d8b151] pl-4">{[...report.history].reverse().map((entry, index) => <li className="relative rounded-lg bg-white p-3" key={`${entry.at}-${index}`}><span className="absolute -left-[1.4rem] top-4 h-2 w-2 rounded-full bg-[#b38a30]"/><p className="text-sm font-semibold text-navy">{entry.message || entry.type}</p><p className="mt-1 text-xs text-slate-500">{entry.actor?.name ? `${entry.actor.name} · ` : ''}{entry.at ? new Date(entry.at).toLocaleString() : 'Time not recorded'}</p></li>)}</ol> : <p className="mt-3 text-sm text-slate-500">No activity events recorded.</p>}
        </section>
      </div>
    </aside>
  </div>;
}

function Info({ label, value }) { return <div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-navy">{value}</p></div>; }
