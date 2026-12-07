import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight, Building2, CarFront, ChevronDown, ChevronRight, ClipboardCheck,
  FileText, Filter, Plus, RotateCcw, Search, ShieldAlert, Store, Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';

const initialFilters = {
  search: '',
  location: '',
  status: '',
  plan: '',
  stage: '',
  verification: '',
  rejected: '',
  listing: '',
  from: '',
  to: '',
};

const verificationStatuses = [
  'Not Requested', 'Requested', 'Submitted', 'Under Review', 'Verified',
  'Mismatch', 'On Hold', 'Rejected',
];

const locationLabel = (dealer) => [dealer.city, dealer.state].filter(Boolean).join(', ') || 'Location not set';
const rejectionTotal = (dealer) => Object.values(dealer.rejected || {}).reduce((sum, count) => sum + count, 0);

function MetricCard({ label, value, detail, Icon, tone = 'default' }) {
  return (
    <article className={`card platform-metric-card platform-metric-${tone} p-5`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="platform-kicker">{label}</p>
          <p className="mt-3 text-3xl font-bold text-navy">{value}</p>
        </div>
        <span className="platform-metric-icon"><Icon size={19} /></span>
      </div>
      <p className="mt-3 text-sm text-slate-500">{detail}</p>
    </article>
  );
}

function CountBreakdown({ title, counts }) {
  const entries = Object.entries(counts || {}).filter(([, count]) => count > 0);
  return (
    <section className="platform-report-detail-card">
      <h3>{title}</h3>
      {entries.length ? (
        <ul>
          {entries.map(([status, count]) => (
            <li key={status}><span>{status}</span><strong>{count}</strong></li>
          ))}
        </ul>
      ) : <p className="platform-report-no-data">No records in this period</p>}
    </section>
  );
}

function FilterSelect({ label, value, onChange, options, placeholder = 'All' }) {
  return (
    <label className="platform-report-filter">
      <span>{label}</span>
      <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

export function DealerAnalytics() {
  const [filters, setFilters] = useState(initialFilters);
  const [expandedDealers, setExpandedDealers] = useState({});
  const invalidDateRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const overviewQuery = useQuery({
    queryKey: ['platform-dealer-overview', filters.from, filters.to],
    queryFn: () => api.get('/dealers/overview', {
      params: { from: filters.from || undefined, to: filters.to || undefined },
    }).then((response) => response.data),
    retry: false,
    enabled: !invalidDateRange,
  });
  const dealers = overviewQuery.data?.dealers || [];

  const options = useMemo(() => {
    const distinct = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const locations = distinct(dealers.map(locationLabel).filter((value) => value !== 'Location not set'));
    const statuses = distinct(dealers.map((dealer) => dealer.status));
    const plans = distinct(dealers.map((dealer) => dealer.plan));
    const stages = distinct(dealers.flatMap((dealer) => Object.keys(dealer.vehicles.stages)));
    const listings = distinct(dealers.flatMap((dealer) => Object.keys(dealer.vehicles.listingStatuses)));
    return {
      locations: locations.map((value) => ({ value, label: value })),
      statuses: statuses.map((value) => ({ value, label: value })),
      plans: plans.map((value) => ({ value, label: value })),
      stages: stages.map((value) => ({ value, label: value })),
      listings: listings.map((value) => ({ value, label: value })),
    };
  }, [dealers]);

  const filteredDealers = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    return dealers.filter((dealer) => {
      const location = locationLabel(dealer);
      const searchable = `${dealer.name} ${dealer.code || ''} ${dealer.city || ''} ${dealer.state || ''}`.toLowerCase();
      const verificationCounts = [
        dealer.sellerForms.proofStatuses,
        dealer.verification.documents,
        dealer.verification.intakes,
        dealer.verification.inspections,
      ].reduce((all, counts) => {
        Object.entries(counts || {}).forEach(([status, count]) => {
          all[status] = (all[status] || 0) + count;
        });
        return all;
      }, {});
      return (!search || searchable.includes(search))
        && (!filters.location || location === filters.location)
        && (!filters.status || dealer.status === filters.status)
        && (!filters.plan || dealer.plan === filters.plan)
        && (!filters.stage || (dealer.vehicles.stages[filters.stage] || 0) > 0)
        && (!filters.verification || (verificationCounts[filters.verification] || 0) > 0)
        && (!filters.rejected || (rejectionTotal(dealer) > 0) === (filters.rejected === 'yes'))
        && (!filters.listing || (dealer.vehicles.listingStatuses[filters.listing] || 0) > 0);
    });
  }, [dealers, filters]);

  const metrics = useMemo(() => filteredDealers.reduce((totals, dealer) => ({
    employees: totals.employees + dealer.employees,
    forms: totals.forms + dealer.sellerForms.total,
    vehicles: totals.vehicles + dealer.vehicles.total,
    rejected: totals.rejected + dealer.rejected.sellerForms,
    published: totals.published + dealer.vehicles.published,
  }), { employees: 0, forms: 0, vehicles: 0, rejected: 0, published: 0 }), [filteredDealers]);

  const setFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const clearFilters = () => {
    setFilters(initialFilters);
    setExpandedDealers({});
  };
  const toggleDealer = (id) => setExpandedDealers((current) => ({ ...current, [id]: !current[id] }));

  return (
    <div className="operations-dashboard platform-dashboard">
      <section className="platform-command-hero">
        <div className="platform-command-copy">
          <p className="platform-command-eyebrow">SUPER ADMIN <i /> PLATFORM OPERATIONS</p>
          <h1>Dealer operations overview</h1>
          <p>Compare dealer locations, staffing, seller registrations, verification progress, vehicle stages, and marketplace listings.</p>
        </div>
        <div className="platform-hero-actions">
          <Link className="platform-create-action" to="/dealers">
            <Plus size={17} /> Create dealership
          </Link>
          <Link className="platform-secondary-action" to="/activity">
            Platform activity <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {overviewQuery.isError && (
        <div className="platform-query-error mt-5" role="alert">
          Unable to load cross-dealership analytics. Refresh the page or try again.
        </div>
      )}

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Filtered dealer summary">
        <MetricCard
          label="Dealerships"
          value={overviewQuery.isLoading || overviewQuery.isError || invalidDateRange ? '—' : filteredDealers.length}
          detail="Matching the selected filters"
          Icon={Building2}
        />
        <MetricCard
          label="Employee accounts"
          value={overviewQuery.isLoading || overviewQuery.isError || invalidDateRange ? '—' : metrics.employees}
          detail="Active dealer users, including pending invitations"
          Icon={Users}
          tone="success"
        />
        <MetricCard
          label="Seller form submissions"
          value={overviewQuery.isLoading || overviewQuery.isError || invalidDateRange ? '—' : metrics.forms}
          detail="Public sell-your-car registrations"
          Icon={FileText}
        />
        <MetricCard
          label="Vehicle registrations"
          value={overviewQuery.isLoading || overviewQuery.isError || invalidDateRange ? '—' : metrics.vehicles}
          detail="Vehicle records created in the period"
          Icon={CarFront}
        />
        <MetricCard
          label="Rejected seller forms"
          value={overviewQuery.isLoading || overviewQuery.isError || invalidDateRange ? '—' : metrics.rejected}
          detail="Seller submissions marked rejected"
          Icon={ShieldAlert}
          tone="attention"
        />
        <MetricCard
          label="Published to e-commerce"
          value={overviewQuery.isLoading || overviewQuery.isError || invalidDateRange ? '—' : metrics.published}
          detail="Vehicles in the period currently published"
          Icon={Store}
          tone="success"
        />
      </section>

      <section className="platform-applications-summary card mt-5" aria-label="Dealer applications">
        <div className="platform-applications-heading">
          <span className="platform-summary-icon"><ClipboardCheck size={18} /></span>
          <div>
            <p className="platform-kicker">Prospective dealer applications</p>
            <h2>{overviewQuery.isLoading || overviewQuery.isError || invalidDateRange ? '—' : overviewQuery.data?.applications.total || 0} platform-wide</h2>
          </div>
        </div>
        <div className="platform-application-statuses">
          {Object.entries(overviewQuery.data?.applications.statuses || {}).map(([status, count]) => (
            <span key={status}>{status}<strong>{count}</strong></span>
          ))}
        </div>
        <p className="platform-applications-note">These applications are not yet linked to an established dealership, so they are reported separately.</p>
      </section>

      <section className="card mt-6 p-5 md:p-6" aria-labelledby="dealer-report-title">
        <header className="platform-report-header">
          <div>
            <p className="platform-kicker">Dealer portfolio</p>
            <h2 id="dealer-report-title">Search and filter operations</h2>
            <p>From/To dates filter form submissions and vehicle workflow records. Stage/listing counts show current status; employee totals are current.</p>
          </div>
          <button type="button" className="platform-reset-filters" onClick={clearFilters}>
            <RotateCcw size={15} /> Clear filters
          </button>
        </header>

        <div className="platform-report-filter-grid mt-5">
          <label className="platform-report-filter platform-report-search">
            <span>Search dealer</span>
            <div className="platform-search-input">
              <Search size={16} aria-hidden="true" />
              <input
                className="field"
                type="search"
                value={filters.search}
                onChange={(event) => setFilter('search', event.target.value)}
                placeholder="Name, code, city, or state"
              />
            </div>
          </label>
          <FilterSelect label="Location" value={filters.location} onChange={(value) => setFilter('location', value)} options={options.locations} />
          <FilterSelect label="Dealer status" value={filters.status} onChange={(value) => setFilter('status', value)} options={options.statuses} />
          <FilterSelect label="Plan" value={filters.plan} onChange={(value) => setFilter('plan', value)} options={options.plans} />
          <FilterSelect label="Vehicle stage" value={filters.stage} onChange={(value) => setFilter('stage', value)} options={options.stages} />
          <FilterSelect label="Verification status" value={filters.verification} onChange={(value) => setFilter('verification', value)} options={verificationStatuses.map((value) => ({ value, label: value }))} />
          <FilterSelect
            label="Rejected records"
            value={filters.rejected}
            onChange={(value) => setFilter('rejected', value)}
            options={[{ value: 'yes', label: 'Has rejections' }, { value: 'no', label: 'No rejections' }]}
          />
          <FilterSelect label="Marketplace status" value={filters.listing} onChange={(value) => setFilter('listing', value)} options={options.listings} />
          <label className="platform-report-filter">
            <span>From date</span>
            <input className="field" type="date" value={filters.from} onChange={(event) => setFilter('from', event.target.value)} />
          </label>
          <label className="platform-report-filter">
            <span>To date</span>
            <input className="field" type="date" value={filters.to} onChange={(event) => setFilter('to', event.target.value)} />
          </label>
        </div>
        {invalidDateRange && <p className="platform-date-error mt-3" role="alert">From date must be on or before To date.</p>}

        <div className="platform-report-results-heading">
          <div>
            <Filter size={15} aria-hidden="true" />
            <strong>{invalidDateRange ? 'Invalid date range' : overviewQuery.isLoading ? 'Loading dealers…' : `${filteredDealers.length} dealers`}</strong>
            <span>matching filters</span>
          </div>
          <p>Expand a row for status-by-status detail.</p>
        </div>

        {invalidDateRange ? (
          <p className="platform-report-message">Correct the date range to view dealer analytics.</p>
        ) : overviewQuery.isLoading ? (
          <p className="platform-report-message">Loading dealer analytics…</p>
        ) : overviewQuery.isError ? (
          <p className="platform-report-message platform-report-error">Dealer analytics could not be loaded.</p>
        ) : filteredDealers.length ? (
          <div className="platform-report-table-wrap">
            <table className="platform-report-table">
              <thead>
                <tr>
                  <th scope="col">Dealer / location</th>
                  <th scope="col">Employees</th>
                  <th scope="col">Seller forms</th>
                  <th scope="col">Verification</th>
                  <th scope="col">Vehicle stages</th>
                  <th scope="col">Rejected</th>
                  <th scope="col">E-commerce</th>
                </tr>
              </thead>
              <tbody>
                {filteredDealers.map((dealer) => {
                  const expanded = Boolean(expandedDealers[dealer.id]);
                  const verifiedDocuments = dealer.verification.documents.Verified || 0;
                  const pendingDocuments = (dealer.verification.documents.Submitted || 0)
                    + (dealer.verification.documents['Under Review'] || 0)
                    + (dealer.verification.documents['On Hold'] || 0)
                    + (dealer.verification.documents.Mismatch || 0);
                  const topStages = Object.entries(dealer.vehicles.stages)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 2);
                  return (
                    <Fragment key={dealer.id}>
                      <tr>
                        <td>
                          <div className="platform-report-dealer-cell">
                            <button
                              className="platform-report-expand"
                              type="button"
                              aria-label={`${expanded ? 'Collapse' : 'Expand'} details for ${dealer.name}`}
                              aria-expanded={expanded}
                              onClick={() => toggleDealer(dealer.id)}
                            >
                              {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                            <div>
                              <strong>{dealer.name}</strong>
                              <span>{dealer.code || 'No dealer code'} <i aria-hidden="true">·</i> {dealer.plan} plan <i aria-hidden="true">·</i> {locationLabel(dealer)}</span>
                              <span className={`platform-status ${dealer.status === 'Active' ? 'is-live' : dealer.status === 'Suspended' ? 'is-suspended' : 'is-pending'}`}>{dealer.status}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <strong>{dealer.employees}</strong>
                          <span className="platform-report-cell-note">
                            {dealer.employees - dealer.pendingEmployeeActivations} active · {dealer.pendingEmployeeActivations} pending activation
                          </span>
                        </td>
                        <td><strong>{dealer.sellerForms.total}</strong><span className="platform-report-cell-note">{dealer.sellerForms.statuses.Rejected || 0} rejected</span></td>
                        <td><strong>{verifiedDocuments} verified</strong><span className="platform-report-cell-note">{pendingDocuments} need attention</span></td>
                        <td>
                          <strong>{dealer.vehicles.total} vehicles</strong>
                          <span className="platform-report-cell-note">{topStages.length ? topStages.map(([stage, count]) => `${stage}: ${count}`).join(' · ') : 'No vehicle records'}</span>
                        </td>
                        <td><strong>{rejectionTotal(dealer)}</strong><span className="platform-report-cell-note">across workflow records</span></td>
                        <td><strong>{dealer.vehicles.published}</strong><span className="platform-report-cell-note">published listings</span></td>
                      </tr>
                      {expanded && (
                        <tr className="platform-report-expanded-row">
                          <td colSpan={7}>
                            <div className="platform-report-detail-grid">
                              <CountBreakdown title="Seller form status" counts={dealer.sellerForms.statuses} />
                              <CountBreakdown title="Seller proof verification" counts={dealer.sellerForms.proofStatuses} />
                              <CountBreakdown title="Document verification" counts={dealer.verification.documents} />
                              <CountBreakdown title="Physical intake" counts={dealer.verification.intakes} />
                              <CountBreakdown title="Inspection process" counts={dealer.verification.inspections} />
                              <CountBreakdown title="Vehicle lifecycle" counts={dealer.vehicles.stages} />
                              <CountBreakdown title="Marketplace listing status" counts={dealer.vehicles.listingStatuses} />
                              <CountBreakdown title="Acquisition decisions" counts={dealer.acquisitions} />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="platform-report-empty">
            <Building2 size={22} />
            <p>{dealers.length ? 'No dealers match these filters.' : 'No dealership data is available yet.'}</p>
            {dealers.length > 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}
          </div>
        )}
      </section>
    </div>
  );
}
