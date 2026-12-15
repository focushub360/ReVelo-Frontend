import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, RotateCcw, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHero } from '../components/layout/PageHero.jsx';
import { OperationalListFilters } from '../components/ui/OperationalListFilters.jsx';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

export function InspectionReviews() {
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState('pending');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All types');
  const query = useQuery({
    queryKey: ['inspection-approvals'],
    queryFn: () => api.get('/inspections', { params: { status: 'Submitted', limit: 100 } }).then((response) => response.data),
    retry: false,
  });
  const historyQuery = useQuery({
    queryKey: ['inspection-review-history'],
    queryFn: () => api.get('/inspection-review-history').then((response) => response.data),
    retry: false,
  });
  const reports = query.data?.items || [];
  const history = historyQuery.data || [];
  const filterOptions = tab === 'pending'
    ? [...new Set(reports.map((report) => report.kind).filter(Boolean))].sort()
    : ['Approved', 'Reinspection requested'].filter((decision) =>
        history.some((report) => (report.status === 'Reviewed' ? 'Approved' : 'Reinspection requested') === decision)
      );
  const matchesSearch = (report) => JSON.stringify(report).toLowerCase().includes(search.trim().toLowerCase());
  const visibleReports = reports.filter((report) =>
    matchesSearch(report) && (filter === 'All types' || report.kind === filter)
  );
  const visibleHistory = history.filter((report) =>
    matchesSearch(report) &&
    (filter === 'All types' || (report.status === 'Reviewed' ? 'Approved' : 'Reinspection requested') === filter)
  );
  return <>
    <PageHero eyebrow="Dealership Manager review" title="Senior Technician Approvals" description="Review submitted technical inspection findings and either approve the report or request a reinspection.">
      <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right"><p className="text-xs text-slate-200">Awaiting review</p><p className="text-2xl font-bold">{reports.length}</p></div>
    </PageHero>
    <section className="card mt-6 overflow-hidden">
      <div className="border-b border-slate-100 px-6 py-5"><h2 className="font-bold text-navy">Submitted inspection reports</h2><p className="mt-1 text-sm text-slate-500">Approved reports become part of the vehicle’s acquisition history. Reinspection requests return the report to the assigned technician.</p></div>
      <div className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
        <button className={`rounded-lg px-4 py-2 text-sm font-bold ${tab === 'pending' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setTab('pending'); setFilter('All types'); }}>Pending approval ({reports.length})</button>
        <button className={`rounded-lg px-4 py-2 text-sm font-bold ${tab === 'history' ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600'}`} onClick={() => { setTab('history'); setFilter('All types'); }}>Approval & reinspection history ({history.length})</button>
      </div>
      <OperationalListFilters
        search={search}
        onSearch={setSearch}
        filters={[{ label: tab === 'pending' ? 'Filter inspections by type' : 'Filter inspection history by decision', value: filter, defaultValue: 'All types', options: filterOptions, onChange: setFilter }]}
        onClear={() => { setSearch(''); setFilter('All types'); }}
      />
      {tab === 'pending' ? query.isLoading ? <p className="p-6 text-slate-500">Loading inspection reports…</p> : query.isError ? <div className="p-8 text-center"><p role="alert" className="text-sm text-red-700">{query.error.response?.data?.error?.message || 'Unable to load submitted inspections.'}</p><button className="btn-secondary mt-3" onClick={() => query.refetch()}>Retry</button></div> : visibleReports.length ? <div className="overflow-x-auto">
        <table className="table min-w-[950px]"><thead><tr><th>Vehicle</th><th>Inspection type</th><th>Senior Technician</th><th>Findings</th><th>Repair estimate</th><th>Submitted</th><th className="text-right">Review</th></tr></thead>
          <tbody>{visibleReports.map((report) => {
            const repairTotal = (report.findings || []).reduce((total, finding) => total + Number(finding.estimatedRepairCost || 0), 0);
            return <tr key={report._id}>
              <td><p className="font-bold text-navy">{report.vehicle?.registration || 'Vehicle'}</p><p className="mt-1 text-xs text-slate-500">{[report.vehicle?.year, report.vehicle?.make, report.vehicle?.model].filter(Boolean).join(' · ')}</p></td>
              <td className="capitalize">{report.kind}</td>
              <td>{report.assignedTo?.name || '—'}</td>
              <td>{report.findings?.length || 0}</td>
              <td className="font-semibold text-navy">{money(repairTotal)}</td>
              <td>{report.submittedAt ? new Date(report.submittedAt).toLocaleString() : '—'}</td>
              <td className="text-right"><button className="btn-primary px-3 py-2 text-xs" onClick={() => setSelected(report)}>Review report</button></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <p className="p-10 text-center text-slate-500">{reports.length ? 'No pending inspections match your search and filters.' : 'No Senior Technician reports are awaiting approval.'}</p> : historyQuery.isLoading ? <p className="p-6 text-slate-500">Loading approval history…</p> : historyQuery.isError ? <div className="p-8 text-center"><p role="alert" className="text-sm text-red-700">{historyQuery.error.response?.data?.error?.message || 'Unable to load inspection review history.'}</p><button className="btn-secondary mt-3" onClick={() => historyQuery.refetch()}>Retry</button></div> : visibleHistory.length ? <div className="overflow-x-auto">
        <table className="table min-w-[1200px]"><thead><tr><th>Vehicle</th><th>Inspection type</th><th>Decision</th><th>Senior Technician</th><th>Reviewed by</th><th>Review date</th><th>Manager note</th><th>Revision</th></tr></thead>
          <tbody>{visibleHistory.map((report) => <tr key={report._id}>
            <td><p className="font-bold text-navy">{report.vehicle?.registration || 'Vehicle'}</p><p className="mt-1 text-xs text-slate-500">{[report.vehicle?.year, report.vehicle?.make, report.vehicle?.model].filter(Boolean).join(' · ')}</p></td>
            <td className="capitalize">{report.kind}</td>
            <td><span className={`badge ${report.status === 'Reviewed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{report.status === 'Reviewed' ? 'Approved' : 'Reinspection requested'}</span></td>
            <td>{report.assignedTo?.name || '—'}</td>
            <td>{report.reviewer?.name || '—'}</td>
            <td>{report.reviewedAt ? new Date(report.reviewedAt).toLocaleString() : '—'}</td>
            <td className="max-w-xs whitespace-normal">{report.reviewNote || 'No note recorded'}</td>
            <td>{report.revision || 1}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="p-10 text-center text-slate-500">{history.length ? 'No inspection history matches your search and filters.' : 'No approvals or reinspection decisions have been recorded yet.'}</p>}
    </section>
    {selected && <InspectionReviewDrawer report={selected} close={() => setSelected(null)} />}
  </>;
}

function InspectionReviewDrawer({ report, close }) {
  const client = useQueryClient();
  const [note, setNote] = useState('');
  const review = useMutation({
    mutationFn: async (approved) => {
      if (approved) return api.post(`/inspections/${report._id}/review`, { approved: true, note });
      await api.post(`/inspections/${report._id}/review`, { approved: false, note });
      return api.post(`/inspections/${report._id}/revision`, { reason: note });
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['inspection-approvals'] });
      client.invalidateQueries({ queryKey: ['inspection-review-history'] });
      client.invalidateQueries({ queryKey: ['dealer-oversight'] });
      close();
    },
  });
  const findings = report.findings || [];
  const repairTotal = findings.reduce((total, finding) => total + Number(finding.estimatedRepairCost || 0), 0);
  return <div className="fixed inset-0 z-[110] bg-[#242321]/60 backdrop-blur-sm" onClick={close}>
    <aside aria-modal="true" className="absolute inset-y-0 right-0 flex h-full w-full max-w-3xl flex-col overflow-hidden border-l border-[#d3c5b1] bg-[#fffdf8] shadow-2xl" role="dialog" onClick={(event) => event.stopPropagation()}>
      <header className="flex items-start justify-between gap-4 border-b-2 border-[#d8b151] bg-[#e8dfcf] px-4 py-4 text-[#302820] sm:px-6 sm:py-5">
        <div><p className="text-xs font-bold uppercase tracking-[.14em] text-[#8b6721]">Senior Technician report</p><h2 className="mt-1 text-xl font-bold sm:text-2xl">{report.vehicle?.registration || 'Vehicle'}</h2><p className="mt-1 text-sm text-[#6f6253]">{report.assignedTo?.name || 'Technician'} · Submitted {report.submittedAt ? new Date(report.submittedAt).toLocaleString() : 'date unavailable'}</p></div>
        <button type="button" className="rounded-lg border border-[#d3c5b1] p-2 text-[#302820] transition hover:bg-white" onClick={close} aria-label="Close report"><X size={20}/></button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        <section className="rounded-xl border border-[#ead8a8] bg-[#fff9e8] p-4"><p className="text-xs font-bold uppercase text-[#8b6721]">Estimated repair total</p><p className="mt-1 text-2xl font-bold text-[#302820]">{money(repairTotal)}</p><p className="mt-3 text-sm font-semibold text-[#302820]">Technician recommendation: {report.recommendation || 'Not recorded'}</p><p className="mt-2 text-sm text-[#6f6253]">{report.diagnostics?.notes || 'No overall technical summary was recorded.'}</p></section>
        <section><h3 className="font-bold text-[#302820]">Inspection findings</h3>{findings.length ? <div className="mt-3 space-y-3">{findings.map((finding) => <article className="rounded-xl border border-[#e3dccf] bg-white p-4" key={finding._id || `${finding.title}-${finding.category}`}>
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-bold text-navy">{finding.title}</p><p className="mt-1 text-xs text-slate-500">{finding.category || 'General'} · {finding.severity || 'Severity not recorded'}</p></div><span className="badge bg-slate-100 text-slate-700">{finding.result}</span></div>
          {finding.notes && <p className="mt-3 text-sm text-slate-600">{finding.notes}</p>}
          {finding.recommendedAction && <p className="mt-2 text-sm font-medium text-slate-700">Recommended action: {finding.recommendedAction}</p>}
          <p className="mt-2 text-sm font-semibold text-navy">Estimated repair: {money(finding.estimatedRepairCost)}</p>
        </article>)}</div> : <p className="mt-3 text-sm text-slate-500">No findings were recorded.</p>}</section>
        <label className="block text-sm font-bold text-slate-700">Manager review note<textarea className="field mt-2 min-h-24" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a note for the technician or acquisition record."/></label>
        {review.isError && <p role="alert" className="text-sm text-red-700">{review.error.response?.data?.error?.message || 'Unable to record inspection review.'}</p>}
        <div className="flex flex-wrap justify-end gap-3 border-t border-[#e3dccf] pt-5">
          <button className="btn-secondary" disabled={review.isPending || note.trim().length < 3} onClick={() => review.mutate(false)}><RotateCcw size={16}/>Request reinspection</button>
          <button className="btn-primary" disabled={review.isPending} onClick={() => review.mutate(true)}><Check size={16}/>{review.isPending ? 'Saving review…' : 'Approve report'}</button>
        </div>
      </div>
    </aside>
  </div>;
}
