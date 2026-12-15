import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHero } from '../components/layout/PageHero.jsx';
import { OperationalListFilters } from '../components/ui/OperationalListFilters.jsx';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;
const vehicleName = (vehicle) =>
  [vehicle?.year, vehicle?.make, vehicle?.model, vehicle?.variant].filter(Boolean).join(' ') ||
  vehicle?.registration ||
  vehicle?.vehicleCode ||
  'Vehicle';
const buyerName = (sale) => sale.buyerEnquiry?.person?.name || 'Buyer not linked';
const activeStatus = (status) => !['Closed', 'Cancelled'].includes(status);
const localDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export function SalesWorkspace() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('Call Requests');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [dealEnquiry, setDealEnquiry] = useState(null);
  const salesQuery = useQuery({
    queryKey: ['sales'],
    queryFn: () => api.get('/sales?limit=100').then((response) => response.data.items || []),
    retry: false,
  });
  const inventoryQuery = useQuery({
    queryKey: ['sale-inventory'],
    queryFn: () => api.get('/inventory?limit=100').then((response) => response.data.items || []),
    retry: false,
  });
  const enquiriesQuery = useQuery({
    queryKey: ['buyer-enquiries'],
    queryFn: () => api.get('/buyer-enquiries').then((response) => response.data),
    retry: false,
  });
  const sales = salesQuery.data || [];
  const callRequests = enquiriesQuery.data || [];
  const activeDeals = sales.filter((sale) => activeStatus(sale.status));
  const completedDeals = sales
    .filter((sale) => !activeStatus(sale.status))
    .sort((left, right) =>
      new Date(right.closedAt || right.updatedAt || right.createdAt) -
      new Date(left.closedAt || left.updatedAt || left.createdAt)
    );
  const visibleRecords = useMemo(() => {
    const records = tab === 'Call Requests'
      ? callRequests
      : tab === 'Active Deals' ? activeDeals : completedDeals;
    return records.filter((record) => {
      const searchText = tab === 'Call Requests'
        ? `${record.enquiryCode} ${record.person?.name || ''} ${record.person?.phone || ''} ${record.person?.email || ''} ${vehicleName(record.vehicle)} ${record.vehicle?.registration || ''} ${record.notes || ''} ${record.status}`
        : `${vehicleName(record.vehicle)} ${record.vehicle?.registration || ''} ${buyerName(record)} ${record.status}`;
      const matchesSearch = searchText
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      return matchesSearch && (statusFilter === 'All statuses' || record.status === statusFilter);
    });
  }, [activeDeals, callRequests, completedDeals, search, statusFilter, tab]);
  const tabRecords = tab === 'Call Requests'
    ? callRequests
    : tab === 'Active Deals' ? activeDeals : completedDeals;
  const statuses = [...new Set(tabRecords.map((record) => record.status))].sort();
  const selectedSale = activeDeals.find((sale) => sale._id === selectedId);
  const selectedRequest = callRequests.find((enquiry) => enquiry._id === selectedRequestId);

  const refreshSales = () => {
    queryClient.invalidateQueries({ queryKey: ['sales'] });
    queryClient.invalidateQueries({ queryKey: ['buyer-enquiries'] });
    queryClient.invalidateQueries({ queryKey: ['sale-inventory'] });
    queryClient.invalidateQueries({ queryKey: ['pricing-candidates'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  return (
    <>
      <PageHero
        eyebrow="Dealership Manager / Dealer Admin"
        title="Sales"
        description="Track buyer deals, complete payment and handover checks, and close sales to remove sold vehicles from ecommerce."
      >
        <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right">
          <p className="text-xs text-slate-200">Active deals</p>
          <p className="text-2xl font-bold">{activeDeals.length}</p>
        </div>
      </PageHero>
      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-5">
          <div>
            <h2 className="font-bold text-navy">Sales register</h2>
            <p className="mt-1 text-sm text-slate-500">Manage ecommerce callbacks from first contact through booking and sale completion.</p>
          </div>
          {tab === 'Active Deals' && (
            <button type="button" className="btn-primary" onClick={() => setCreating(true)}>Start a deal</button>
          )}
        </div>
        <div className="flex gap-2 border-b px-6 pt-4" role="tablist" aria-label="Sales views">
          {['Call Requests', 'Active Deals', 'Sales History'].map((view) => (
            <button
              type="button"
              role="tab"
              aria-selected={tab === view}
              key={view}
              onClick={() => { setTab(view); setStatusFilter('All statuses'); }}
              className={`rounded-t-lg border px-4 py-2 text-sm font-semibold ${tab === view ? 'border-b-white bg-white text-navy' : 'border-transparent bg-slate-50 text-slate-500'}`}
            >
              {view} <span className="ml-1 text-xs">({view === 'Call Requests' ? callRequests.length : view === 'Active Deals' ? activeDeals.length : completedDeals.length})</span>
            </button>
          ))}
        </div>
        <OperationalListFilters
          search={search}
          onSearch={setSearch}
          filters={[{
            label: 'Filter records by status',
            value: statusFilter,
            defaultValue: 'All statuses',
            options: statuses,
            onChange: setStatusFilter,
          }]}
          onClear={() => { setSearch(''); setStatusFilter('All statuses'); }}
        />
        {tab === 'Call Requests' && enquiriesQuery.isLoading ? <p className="p-8 text-slate-500">Loading ecommerce call requests…</p> :
          tab === 'Call Requests' && enquiriesQuery.isError ? <p className="p-8 text-red-700">Unable to load ecommerce call requests. Refresh and try again.</p> :
          tab !== 'Call Requests' && salesQuery.isLoading ? <p className="p-8 text-slate-500">Loading sales…</p> :
          tab !== 'Call Requests' && salesQuery.isError ? <p className="p-8 text-red-700">Unable to load sales. Refresh and try again.</p> :
            <div className="overflow-x-auto">
              <table className="table min-w-[980px]">
                <thead>
                  {tab === 'Call Requests' ? (
                    <tr><th>Request / vehicle</th><th>Customer contact</th><th>Message</th><th>Received</th><th>Status</th><th>Workflow</th></tr>
                  ) : tab === 'Active Deals' ? (
                    <tr><th>Vehicle</th><th>Buyer</th><th>Target price</th><th>Agreed price</th><th>Status</th><th className="text-right">Action</th></tr>
                  ) : (
                    <tr><th>Vehicle</th><th>Buyer</th><th>Sale price</th><th>Closed</th><th>Actual profit</th><th>Status</th></tr>
                  )}
                </thead>
                <tbody>
                  {visibleRecords.length ? visibleRecords.map((record) => (
                    tab === 'Call Requests' ? (
                      <tr key={record._id}>
                        <td><strong>{record.enquiryCode}</strong><p className="mt-1">{vehicleName(record.vehicle)}</p><p className="mt-1 text-xs text-slate-500">{record.vehicle?.registration || record.vehicle?.vehicleCode || ''}</p></td>
                        <td><strong>{record.person?.name || 'Buyer'}</strong><p className="mt-1 text-sm">{record.person?.phone || 'No phone provided'}</p><p className="mt-1 text-xs text-slate-500">{record.person?.email || ''}</p></td>
                        <td className="max-w-[260px] whitespace-normal">{record.notes || 'No message provided.'}</td>
                        <td>{new Date(record.receivedAt || record.createdAt).toLocaleString()}</td>
                        <td><span className={`badge ${record.status === 'Sold' ? 'bg-emerald-50 text-emerald-700' : record.status === 'Booked' ? 'bg-sky-50 text-sky-800' : 'bg-slate-100 text-slate-700'}`}>{record.status}</span></td>
                        <td><button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => setSelectedRequestId(record._id)}>Manage request</button></td>
                      </tr>
                    ) : tab === 'Active Deals' ? (
                      <tr key={record._id}>
                        <td><strong>{vehicleName(record.vehicle)}</strong><p className="mt-1 text-xs text-slate-500">{record.vehicle?.registration || record.vehicle?.vehicleCode}</p></td>
                        <td>{buyerName(record)}</td>
                        <td>{money(record.targetPrice)}</td>
                        <td>{record.agreedPrice ? money(record.agreedPrice) : 'Offer pending'}</td>
                        <td><span className="badge bg-sky-50 text-sky-800">{record.status}</span></td>
                        <td className="text-right"><button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => setSelectedId(record._id)}>Manage deal</button></td>
                      </tr>
                    ) : (
                      <tr key={record._id}>
                        <td><strong>{vehicleName(record.vehicle)}</strong><p className="mt-1 text-xs text-slate-500">{record.vehicle?.registration || record.vehicle?.vehicleCode}</p></td>
                        <td>{buyerName(record)}</td>
                        <td>{money(record.agreedPrice)}</td>
                        <td>{record.closedAt ? new Date(record.closedAt).toLocaleDateString() : '—'}</td>
                        <td>{record.actualProfit === undefined ? '—' : money(record.actualProfit)}</td>
                        <td><span className={`badge ${record.status === 'Closed' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}>{record.status}</span></td>
                      </tr>
                    )
                  )) : <tr><td colSpan={tab === 'Call Requests' ? 6 : 6} className="p-10 text-center text-slate-500">{tabRecords.length ? 'No records match your search and filters.' : tab === 'Call Requests' ? 'No ecommerce call requests have been received yet.' : tab === 'Active Deals' ? 'No active deals yet. Start a deal from ready-for-sale inventory.' : 'Completed sales will appear here after the sale is closed.'}</td></tr>}
                </tbody>
              </table>
            </div>}
      </section>
      {creating && (
        <CreateDealDrawer
          inventory={inventoryQuery.data || []}
          inventoryLoading={inventoryQuery.isLoading}
          inventoryError={inventoryQuery.isError}
          enquiries={enquiriesQuery.data || []}
          initialEnquiry={dealEnquiry}
          onClose={() => setCreating(false)}
          onCreated={(sale) => { refreshSales(); setCreating(false); setDealEnquiry(null); setSelectedId(sale._id); }}
        />
      )}
      {selectedRequest && (
        <CallRequestDrawer
          key={selectedRequest._id}
          enquiry={selectedRequest}
          activeDeals={activeDeals}
          onClose={() => setSelectedRequestId('')}
          onUpdated={refreshSales}
          onStartDeal={(enquiry) => {
            const existing = activeDeals.find((sale) => String(sale.buyerEnquiry?._id || sale.buyerEnquiry) === String(enquiry._id));
            setSelectedRequestId('');
            if (existing) {
              setTab('Active Deals');
              setSelectedId(existing._id);
            } else {
              setDealEnquiry(enquiry);
              setCreating(true);
              setTab('Active Deals');
            }
          }}
        />
      )}
      {selectedSale && (
        <ManageDealDrawer
          key={selectedSale._id}
          sale={selectedSale}
          onClose={() => setSelectedId('')}
          onUpdated={refreshSales}
          onClosed={() => { setSelectedId(''); setTab('Sales History'); refreshSales(); }}
        />
      )}
    </>
  );
}

function CallRequestDrawer({ enquiry, activeDeals, onClose, onUpdated, onStartDeal }) {
  const [contactNotes, setContactNotes] = useState(enquiry.contactNotes || '');
  const [followUp, setFollowUp] = useState(localDateTime(enquiry.followUp));
  const [appointmentType, setAppointmentType] = useState('Viewing');
  const [startsAt, setStartsAt] = useState(localDateTime(new Date(Date.now() + 60 * 60 * 1000)));
  const [endsAt, setEndsAt] = useState(localDateTime(new Date(Date.now() + 90 * 60 * 1000)));
  const [locationLabel, setLocationLabel] = useState('Dealership');
  const [appointmentNotes, setAppointmentNotes] = useState('');
  const [errors, setErrors] = useState({});
  useEffect(() => {
    setContactNotes(enquiry.contactNotes || '');
    setFollowUp(localDateTime(enquiry.followUp));
  }, [enquiry]);

  const contactMutation = useMutation({
    mutationFn: () => {
      const payload = {
        contactNotes: contactNotes.trim(),
        followUp: followUp ? new Date(followUp).toISOString() : null,
        outcomeReason: 'Customer contact recorded',
      };
      if (['Open', 'Contacted', 'On Hold'].includes(enquiry.status)) payload.status = 'Contacted';
      return api.patch(`/buyer-enquiries/${enquiry._id}`, payload);
    },
    onSuccess: () => { setErrors((current) => ({ ...current, contact: '' })); onUpdated(); },
    onError: (error) => setErrors((current) => ({ ...current, contact: error.response?.data?.error?.message || 'Unable to save contact details.' })),
  });
  const statusMutation = useMutation({
    mutationFn: (status) => api.patch(`/buyer-enquiries/${enquiry._id}`, { status, outcomeReason: `Status changed to ${status}` }),
    onSuccess: () => { setErrors((current) => ({ ...current, status: '' })); onUpdated(); },
    onError: (error) => setErrors((current) => ({ ...current, status: error.response?.data?.error?.message || 'Unable to update request status.' })),
  });
  const appointmentMutation = useMutation({
    mutationFn: () => api.post(`/buyer-enquiries/${enquiry._id}/appointments`, {
      type: appointmentType,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(endsAt).toISOString(),
      ...(locationLabel.trim() ? { locationLabel: locationLabel.trim() } : {}),
      ...(appointmentNotes.trim() ? { notes: appointmentNotes.trim() } : {}),
    }),
    onSuccess: () => {
      setAppointmentNotes('');
      setErrors((current) => ({ ...current, appointment: '' }));
      onUpdated();
    },
    onError: (error) => setErrors((current) => ({ ...current, appointment: error.response?.data?.error?.message || 'Unable to book this appointment.' })),
  });
  const terminal = ['Rejected', 'Closed', 'Sold'].includes(enquiry.status);
  const activeAppointment = (enquiry.appointments || []).find((appointment) =>
    ['Requested', 'Confirmed'].includes(appointment.status) && new Date(appointment.endsAt) > new Date()
  );
  const linkedDeal = activeDeals.find((sale) =>
    String(sale.buyerEnquiry?._id || sale.buyerEnquiry) === String(enquiry._id)
  );
  const vehicleDeal = activeDeals.find((sale) =>
    String(sale.vehicle?._id || sale.vehicle) === String(enquiry.vehicle?._id || enquiry.vehicle)
  );
  const canBook = !terminal &&
    Boolean(enquiry.contactedAt) &&
    Boolean(enquiry.contactNotes?.trim()) &&
    enquiry.vehicle?.lifecycle === 'Ready for Sale' &&
    startsAt && endsAt && new Date(endsAt) > new Date(startsAt) &&
    !activeAppointment;
  const canStartDeal = !terminal &&
    ['Contacted', 'Booked'].includes(enquiry.status) &&
    Boolean(enquiry.contactNotes?.trim()) &&
    enquiry.vehicle?.lifecycle === 'Ready for Sale' &&
    (!vehicleDeal || linkedDeal);
  const history = [...(enquiry.history || [])].reverse();

  return (
    <Drawer title={`Call request · ${enquiry.enquiryCode}`} onClose={onClose}>
      <div className="mb-5 rounded-xl bg-slate-50 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-navy">{enquiry.person?.name || 'Buyer'}</p>
            <p className="mt-1 text-sm text-slate-600">{enquiry.person?.phone || 'No phone provided'}{enquiry.person?.email ? ` · ${enquiry.person.email}` : ''}</p>
          </div>
          <span className="badge bg-sky-50 text-sky-800">{enquiry.status}</span>
        </div>
        <p className="mt-3 text-sm text-slate-600">{vehicleName(enquiry.vehicle)}{enquiry.vehicle?.registration ? ` · ${enquiry.vehicle.registration}` : ''}</p>
        <p className="mt-2 text-sm text-slate-600">Customer message: {enquiry.notes || 'No message provided.'}</p>
        <p className="mt-2 text-xs text-slate-500">Received {new Date(enquiry.receivedAt || enquiry.createdAt).toLocaleString()}</p>
      </div>

      <div className="space-y-6">
        <section className="space-y-3">
          <h3 className="font-bold text-navy">1. Contact the customer</h3>
          <p className="text-sm text-slate-500">Record the call outcome and any agreed follow-up. Contact details remain separate from the customer’s original message.</p>
          <Field label="Contact notes">
            <textarea className="field mt-2 min-h-24" value={contactNotes} onChange={(event) => setContactNotes(event.target.value)} placeholder="Who spoke with the customer and what was discussed?" disabled={terminal} />
          </Field>
          <Field label="Follow-up date and time">
            <input className="field mt-2" type="datetime-local" value={followUp} onChange={(event) => setFollowUp(event.target.value)} disabled={terminal} />
          </Field>
          <button type="button" className="btn-primary" disabled={terminal || contactNotes.trim().length < 2 || contactMutation.isPending} onClick={() => { setErrors({}); contactMutation.mutate(); }}>
            {contactMutation.isPending ? 'Saving…' : 'Save contact and mark contacted'}
          </button>
          {errors.contact && <ErrorText>{errors.contact}</ErrorText>}
          {enquiry.contactedAt && <p className="text-xs text-slate-500">Last recorded by {enquiry.contactedBy?.name || 'dealer team'} · {new Date(enquiry.contactedAt).toLocaleString()}</p>}
        </section>

        <section className="space-y-3 border-t pt-5">
          <h3 className="font-bold text-navy">2. Book a viewing or test drive</h3>
          {(enquiry.appointments || []).map((appointment) => (
            <div className="rounded-lg border border-slate-200 p-3 text-sm" key={appointment._id}>
              <p className="font-semibold text-navy">{appointment.type} · {appointment.status}</p>
              <p className="mt-1 text-slate-600">{new Date(appointment.startsAt).toLocaleString()} – {new Date(appointment.endsAt).toLocaleTimeString()}</p>
              {appointment.locationLabel && <p className="mt-1 text-xs text-slate-500">{appointment.locationLabel}</p>}
            </div>
          ))}
          {activeAppointment ? <p className="text-sm text-slate-600">A future appointment is already booked. Its details are shown above.</p> :
            terminal ? <p className="text-sm text-slate-500">This request is closed; no new booking can be made.</p> :
              (!enquiry.contactedAt || !enquiry.contactNotes?.trim()) ? <p className="text-sm text-slate-500">Record customer contact details first, then book a viewing or test drive.</p> :
              enquiry.vehicle?.lifecycle !== 'Ready for Sale' ? <p className="text-sm text-amber-800">This vehicle is no longer available to book.</p> : (
                <div className="space-y-3">
                  <Field label="Appointment type">
                    <select className="field mt-2" value={appointmentType} onChange={(event) => setAppointmentType(event.target.value)}>
                      <option value="Viewing">Viewing</option>
                      <option value="Test Drive">Test Drive</option>
                    </select>
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Starts"><input className="field mt-2" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></Field>
                    <Field label="Ends"><input className="field mt-2" type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} /></Field>
                  </div>
                  <Field label="Location"><input className="field mt-2" value={locationLabel} onChange={(event) => setLocationLabel(event.target.value)} /></Field>
                  <Field label="Booking notes"><input className="field mt-2" value={appointmentNotes} onChange={(event) => setAppointmentNotes(event.target.value)} /></Field>
                  <button type="button" className="btn-secondary" disabled={!canBook || appointmentMutation.isPending} onClick={() => { setErrors({}); appointmentMutation.mutate(); }}>
                    {appointmentMutation.isPending ? 'Booking…' : 'Confirm booking'}
                  </button>
                  {errors.appointment && <ErrorText>{errors.appointment}</ErrorText>}
                </div>
              )}
        </section>

        <section className="space-y-3 border-t pt-5">
          <h3 className="font-bold text-navy">3. Progress the sale</h3>
          {linkedDeal ? (
            <button type="button" className="btn-primary" onClick={() => onStartDeal(enquiry)}>Continue active deal</button>
          ) : vehicleDeal ? (
            <p className="text-sm text-amber-800">An active deal already exists for this vehicle. Continue it from the Active Deals tab.</p>
          ) : enquiry.status === 'Sold' ? (
            <p className="text-sm font-semibold text-emerald-700">Sold. The linked sale has been closed.</p>
          ) : (
            <button type="button" className="btn-primary" disabled={!canStartDeal} onClick={() => onStartDeal(enquiry)}>Start sale deal</button>
          )}
          {!terminal && (!['Contacted', 'Booked'].includes(enquiry.status) || !enquiry.contactNotes?.trim()) && <p className="text-sm text-slate-500">Record customer contact details before starting a sale deal.</p>}
          {!terminal && enquiry.status === 'Booked' && <p className="text-sm text-slate-600">The viewing/test drive is booked. Continue to sale once the customer is ready.</p>}
          {errors.status && <ErrorText>{errors.status}</ErrorText>}
        </section>

        <section className="border-t pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold text-navy">Request status</h3>
            {!['Booked', 'Sold'].includes(enquiry.status) && (
              <select
                className="field max-w-[190px] px-2 py-1 text-xs"
                value={enquiry.status}
                disabled={statusMutation.isPending}
                onChange={(event) => { setErrors({}); statusMutation.mutate(event.target.value); }}
                aria-label="Update call request status"
              >
                {['Open', 'On Hold', 'Rejected', 'Closed', ...(enquiry.status === 'Contacted' ? ['Contacted'] : [])].map((status) => <option value={status} key={status}>{status}</option>)}
              </select>
            )}
          </div>
          <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
            {history.map((entry, index) => (
              <li className="text-sm" key={`${entry._id || entry.type}-${index}`}>
                <p className="text-slate-700">{entry.message || entry.type}</p>
                {entry.at && <time className="text-xs text-slate-400">{new Date(entry.at).toLocaleString()}</time>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Drawer>
  );
}

function CreateDealDrawer({ inventory, inventoryLoading, inventoryError, enquiries, initialEnquiry, onClose, onCreated }) {
  const [vehicleId, setVehicleId] = useState(initialEnquiry?.vehicle?._id || initialEnquiry?.vehicle || '');
  const [buyerEnquiry, setBuyerEnquiry] = useState(initialEnquiry?._id || '');
  const [targetPrice, setTargetPrice] = useState(String(initialEnquiry?.vehicle?.publicListing?.price || ''));
  const [error, setError] = useState('');
  const selected = inventory.find((record) => record.vehicle?._id === vehicleId);
  const relatedEnquiries = enquiries.filter((enquiry) =>
    String(enquiry.vehicle?._id || enquiry.vehicle) === String(vehicleId) &&
    ['Contacted', 'Booked'].includes(enquiry.status)
  );
  const mutation = useMutation({
    mutationFn: () => api.post('/sales', {
      vehicle: vehicleId,
      targetPrice: Number(targetPrice),
      ...(buyerEnquiry ? { buyerEnquiry } : {}),
    }).then((response) => response.data),
    onSuccess: onCreated,
    onError: (requestError) => setError(requestError.response?.data?.error?.message || 'Unable to start this sale.'),
  });
  return (
    <Drawer title="Start a deal" onClose={onClose}>
      <p className="mb-5 text-sm text-slate-600">Create an active deal for a ready-for-sale vehicle. The public listing remains available until the deal is closed.</p>
      {inventoryLoading ? <p className="text-sm text-slate-500">Loading available inventory…</p> :
        inventoryError ? <p className="text-sm text-red-700">Unable to load ready-for-sale inventory.</p> :
          inventory.length === 0 ? <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">No ready-for-sale vehicles are available to start a deal.</p> : (
            <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); setError(''); mutation.mutate(); }}>
              <Field label="Vehicle">
                <select className="field mt-2" required value={vehicleId} onChange={(event) => {
                  const nextId = event.target.value;
                  const nextVehicle = inventory.find((record) => record.vehicle?._id === nextId);
                  setVehicleId(nextId);
                  setBuyerEnquiry('');
                  setTargetPrice(String(nextVehicle?.vehicle?.publicListing?.price || nextVehicle?.targetPrice || ''));
                }}>
                  <option value="">Select ready-for-sale vehicle</option>
                  {inventory.map((record) => <option value={record.vehicle._id} key={record.vehicle._id}>{vehicleName(record.vehicle)} · {record.vehicle.registration || record.vehicle.vehicleCode}</option>)}
                </select>
              </Field>
              <Field label="Target sale price (₹)">
                <input className="field mt-2" type="number" min="1" required value={targetPrice} onChange={(event) => setTargetPrice(event.target.value)} />
              </Field>
              <Field label="Link a buyer enquiry (optional)">
                <select className="field mt-2" value={buyerEnquiry} onChange={(event) => setBuyerEnquiry(event.target.value)} disabled={!vehicleId}>
                  <option value="">No buyer enquiry linked</option>
                  {relatedEnquiries.map((enquiry) => <option value={enquiry._id} key={enquiry._id}>{enquiry.person?.name || 'Buyer'}{enquiry.offer ? ` · offer ${money(enquiry.offer)}` : ''}</option>)}
                </select>
              </Field>
              {selected && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Listing status: <strong>{selected.vehicle.publicListing?.status || 'Draft'}</strong></p>}
              {error && <p className="text-sm text-red-700">{error}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={mutation.isPending || !vehicleId}>{mutation.isPending ? 'Starting…' : 'Create active deal'}</button>
              </div>
            </form>
          )}
    </Drawer>
  );
}

function ManageDealDrawer({ sale, onClose, onUpdated, onClosed }) {
  const [offer, setOffer] = useState(String(sale.agreedPrice || ''));
  const [offerNote, setOfferNote] = useState('');
  const [reserveUntil, setReserveUntil] = useState(localDateTime(sale.reservedUntil));
  const [offerSaved, setOfferSaved] = useState(Boolean(sale.agreedPrice));
  const [reservationSaved, setReservationSaved] = useState(sale.status === 'Reserved' && Boolean(sale.reservedUntil));
  const [payment, setPayment] = useState({ amount: '', reference: '', confirmed: false });
  const [buyerDocumentsComplete, setBuyerDocumentsComplete] = useState(Boolean(sale.buyerDocumentsComplete));
  const [transferTasks, setTransferTasks] = useState(sale.transferTasks || []);
  const [deliveryChecklist, setDeliveryChecklist] = useState(sale.deliveryChecklist || []);
  const [handoverNote, setHandoverNote] = useState(sale.handoverNote || '');
  const [tasksSaved, setTasksSaved] = useState(false);
  const [errors, setErrors] = useState({});
  useEffect(() => {
    setOffer(String(sale.agreedPrice || ''));
    setReserveUntil(localDateTime(sale.reservedUntil));
    setOfferSaved(Boolean(sale.agreedPrice));
    setReservationSaved(sale.status === 'Reserved' && Boolean(sale.reservedUntil));
    setBuyerDocumentsComplete(Boolean(sale.buyerDocumentsComplete));
    setTransferTasks(sale.transferTasks || []);
    setDeliveryChecklist(sale.deliveryChecklist || []);
    setHandoverNote(sale.handoverNote || '');
  }, [sale]);
  const updateError = (key, requestError) =>
    setErrors((current) => ({ ...current, [key]: requestError.response?.data?.error?.message || 'Unable to update this deal.' }));
  const refresh = (key) => {
    setErrors((current) => ({ ...current, [key]: '' }));
    onUpdated();
  };
  const offerMutation = useMutation({
    mutationFn: () => api.post(`/sales/${sale._id}/offers`, { amount: Number(offer), note: offerNote }),
    onSuccess: () => { setOfferNote(''); setOfferSaved(true); refresh('offer'); },
    onError: (error) => updateError('offer', error),
  });
  const reserveMutation = useMutation({
    mutationFn: () => api.post(`/sales/${sale._id}/reserve`, { until: new Date(reserveUntil).toISOString() }),
    onSuccess: () => { setReservationSaved(true); refresh('reserve'); },
    onError: (error) => updateError('reserve', error),
  });
  const paymentMutation = useMutation({
    mutationFn: () => api.post(`/sales/${sale._id}/payments`, {
      amount: Number(payment.amount),
      reference: payment.reference,
      confirmed: payment.confirmed,
    }),
    onSuccess: () => { setPayment({ amount: '', reference: '', confirmed: false }); refresh('payment'); },
    onError: (error) => updateError('payment', error),
  });
  const tasksMutation = useMutation({
    mutationFn: () => {
      const updateTasks = (tasks) => tasks.map((task) => ({
        title: task.title,
        completed: task.completed,
        ...(task.completed ? { completedAt: task.completedAt || new Date().toISOString() } : {}),
      }));
      return api.patch(`/sales/${sale._id}/tasks`, {
        buyerDocumentsComplete,
        transferTasks: updateTasks(transferTasks),
        deliveryChecklist: updateTasks(deliveryChecklist),
        handoverNote,
      });
    },
    onSuccess: () => {
      setTasksSaved(true);
      refresh('tasks');
    },
    onError: (error) => updateError('tasks', error),
  });
  const closeMutation = useMutation({
    mutationFn: () => api.post(`/sales/${sale._id}/close`),
    onSuccess: onClosed,
    onError: (error) => updateError('close', error),
  });
  const confirmedPaid = (sale.payments || []).filter((item) => item.confirmed).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const taskListsMatch = (current, saved) =>
    current.length === saved.length &&
    current.every((task, index) =>
      task.title === saved[index]?.title && Boolean(task.completed) === Boolean(saved[index]?.completed)
    );
  const checklistMatchesSaved =
    buyerDocumentsComplete === Boolean(sale.buyerDocumentsComplete) &&
    taskListsMatch(transferTasks, sale.transferTasks || []) &&
    taskListsMatch(deliveryChecklist, sale.deliveryChecklist || []) &&
    handoverNote === (sale.handoverNote || '');
  const checklistIsSaved = tasksSaved || checklistMatchesSaved;
  const savedTransferTasks = sale.transferTasks || [];
  const savedDeliveryChecklist = sale.deliveryChecklist || [];
  const closeBlockers = [];
  if (!sale.agreedPrice) closeBlockers.push('Record an agreed price.');
  else if (confirmedPaid < Number(sale.agreedPrice)) {
    closeBlockers.push(`Confirm ${money(Number(sale.agreedPrice) - confirmedPaid)} more in payment.`);
  }
  if (!sale.buyerDocumentsComplete) closeBlockers.push('Mark buyer documents complete and save the checklist.');
  if (savedTransferTasks.some((task) => !task.completed)) closeBlockers.push('Complete and save all ownership transfer tasks.');
  if (savedDeliveryChecklist.some((task) => !task.completed)) closeBlockers.push('Complete and save all delivery checklist items.');
  const closeReady = closeBlockers.length === 0;
  const changeTask = (setter, tasks, index) => setter(tasks.map((task, itemIndex) => itemIndex === index
    ? { ...task, completed: !task.completed, completedAt: !task.completed ? new Date().toISOString() : undefined }
    : task));

  return (
    <Drawer title={`Deal · ${sale.vehicle?.registration || vehicleName(sale.vehicle)}`} onClose={onClose}>
      <div className="mb-5 rounded-xl bg-slate-50 p-4 text-sm">
        <p><span className="text-slate-500">Buyer:</span> <strong>{buyerName(sale)}</strong></p>
        <p className="mt-1"><span className="text-slate-500">Target:</span> <strong>{money(sale.targetPrice)}</strong> <span className="ml-3 text-slate-500">Status:</span> <strong>{sale.status}</strong></p>
      </div>
      <div className="space-y-6">
        <section className="space-y-3">
          <h3 className="font-bold text-navy">1. Record offer / agreed price</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Agreed price (₹)"><input className="field mt-2" type="number" min="1" value={offer} onChange={(event) => { setOffer(event.target.value); setOfferSaved(false); }} /></Field>
            <Field label="Offer note"><input className="field mt-2" value={offerNote} onChange={(event) => { setOfferNote(event.target.value); setOfferSaved(false); }} placeholder="Optional" /></Field>
          </div>
          <button type="button" className="btn-secondary" disabled={!offer || offerMutation.isPending || offerSaved} onClick={() => { setErrors({}); offerMutation.mutate(); }}>{offerMutation.isPending ? 'Saving…' : offerSaved ? 'Offer recorded' : 'Record offer'}</button>
          {errors.offer && <ErrorText>{errors.offer}</ErrorText>}
        </section>
        <section className="space-y-3 border-t pt-5">
          <h3 className="font-bold text-navy">2. Reserve vehicle</h3>
          <Field label="Reservation until"><input className="field mt-2" type="datetime-local" value={reserveUntil} onChange={(event) => { setReserveUntil(event.target.value); setReservationSaved(false); }} /></Field>
          <button type="button" className="btn-secondary" disabled={!sale.agreedPrice || !reserveUntil || reserveMutation.isPending || reservationSaved} onClick={() => { setErrors({}); reserveMutation.mutate(); }}>{reserveMutation.isPending ? 'Reserving…' : reservationSaved ? 'Reservation saved' : 'Reserve for buyer'}</button>
          {errors.reserve && <ErrorText>{errors.reserve}</ErrorText>}
        </section>
        <section className="space-y-3 border-t pt-5">
          <h3 className="font-bold text-navy">3. Record payment</h3>
          <p className="text-sm text-slate-500">Confirmed payments: {money(confirmedPaid)} of {money(sale.agreedPrice)}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (₹)"><input className="field mt-2" type="number" min="1" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} /></Field>
            <Field label="Payment reference"><input className="field mt-2" required value={payment.reference} onChange={(event) => setPayment({ ...payment, reference: event.target.value })} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={payment.confirmed} onChange={(event) => setPayment({ ...payment, confirmed: event.target.checked })} /> Payment verified and confirmed</label>
          <button type="button" className="btn-secondary" disabled={!payment.amount || payment.reference.trim().length < 2 || paymentMutation.isPending} onClick={() => { setErrors({}); paymentMutation.mutate(); }}>{paymentMutation.isPending ? 'Recording…' : 'Record payment'}</button>
          {errors.payment && <ErrorText>{errors.payment}</ErrorText>}
          {(sale.payments || []).length > 0 && <ul className="space-y-1 text-xs text-slate-600">{sale.payments.map((item) => <li key={item._id}>{money(item.amount)} · {item.reference} · {item.confirmed ? 'Confirmed' : 'Unconfirmed'}</li>)}</ul>}
        </section>
        <section className="space-y-3 border-t pt-5">
          <h3 className="font-bold text-navy">4. Complete documents and handover</h3>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={buyerDocumentsComplete} disabled={tasksMutation.isPending} onChange={(event) => { setBuyerDocumentsComplete(event.target.checked); setTasksSaved(false); }} /> Buyer documents complete</label>
          <TaskChecks title="Ownership transfer tasks" tasks={transferTasks} disabled={tasksMutation.isPending} onToggle={(index) => { changeTask(setTransferTasks, transferTasks, index); setTasksSaved(false); }} />
          <TaskChecks title="Delivery checklist" tasks={deliveryChecklist} disabled={tasksMutation.isPending} onToggle={(index) => { changeTask(setDeliveryChecklist, deliveryChecklist, index); setTasksSaved(false); }} />
          <Field label="Handover note"><textarea className="field mt-2 min-h-20" disabled={tasksMutation.isPending} value={handoverNote} onChange={(event) => { setHandoverNote(event.target.value); setTasksSaved(false); }} /></Field>
          <button type="button" className="btn-secondary" disabled={tasksMutation.isPending || checklistIsSaved} onClick={() => { setErrors({}); tasksMutation.mutate(); }}>{tasksMutation.isPending ? 'Saving…' : checklistIsSaved ? 'Checklist saved' : 'Save checklist'}</button>
          {tasksSaved && <p className="text-sm text-green-700" role="status">Checklist saved successfully.</p>}
          {errors.tasks && <ErrorText>{errors.tasks}</ErrorText>}
        </section>
        <section className="border-t pt-5">
          <h3 className="font-bold text-navy">5. Close sale</h3>
          <p className="mt-2 text-sm text-slate-600">Closing marks the vehicle Sold, removes it from ecommerce, and releases its parking slot. Confirmed payments, buyer documents, transfer tasks, and delivery checklist must be complete.</p>
          <button type="button" className="btn-primary mt-3 w-full" disabled={!closeReady || closeMutation.isPending} onClick={() => { setErrors({}); closeMutation.mutate(); }}>{closeMutation.isPending ? 'Closing sale…' : 'Close sale and mark vehicle sold'}</button>
          {closeBlockers.length > 0 && <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-amber-800">{closeBlockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>}
          {errors.close && <ErrorText>{errors.close}</ErrorText>}
        </section>
      </div>
    </Drawer>
  );
}

function TaskChecks({ title, tasks, disabled, onToggle }) {
  return (
    <fieldset className="rounded-lg border border-slate-200 p-3" disabled={disabled}>
      <legend className="px-1 text-xs font-semibold text-slate-600">{title}</legend>
      {tasks.map((task, index) => (
        <label className="flex items-center gap-2 py-1 text-sm" key={`${task.title}-${index}`}>
          <input type="checkbox" checked={Boolean(task.completed)} onChange={() => onToggle(index)} />
          {task.title}
        </label>
      ))}
    </fieldset>
  );
}

function Drawer({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50" onClick={onClose}>
      <section className="ml-auto flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center justify-between border-b px-6 py-5">
          <h2 className="text-xl font-bold text-navy">{title}</h2>
          <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close drawer" onClick={onClose}><X size={20} /></button>
        </header>
        <div className="overflow-y-auto p-6">{children}</div>
      </section>
    </div>
  );
}

function Field({ label, children }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}

function ErrorText({ children }) {
  return <p className="text-sm text-red-700">{children}</p>;
}
