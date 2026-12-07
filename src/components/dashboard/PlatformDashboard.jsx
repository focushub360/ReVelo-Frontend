import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, CheckCircle2, Clock3, Plus, ShieldAlert, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';

const plans = ['Starter', 'Growth', 'Enterprise'];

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

export function PlatformDashboard() {
  const dealersQuery = useQuery({
    queryKey: ['dealers'],
    queryFn: () => api.get('/dealers').then((response) => response.data),
    retry: false,
  });
  const adminsQuery = useQuery({
    queryKey: ['platform-admin-users'],
    queryFn: () => api.get('/users').then((response) => response.data),
    retry: false,
  });
  const dealers = dealersQuery.data || [];
  const admins = adminsQuery.data || [];
  const dealerAdmins = admins.filter((user) => user.role === 'Dealer Admin' && user.active);
  const pendingInvitations = dealerAdmins.filter((user) => user.passwordChangeRequired).length;
  const liveWorkspaces = dealers.filter((dealer) => dealer.active && dealer.onboardingStatus === 'Active').length;
  const suspendedTenants = dealers.filter((dealer) => !dealer.active || dealer.onboardingStatus === 'Suspended').length;
  const activatedAdmins = dealerAdmins.length - pendingInvitations;
  const readyPercent = dealers.length ? Math.round((liveWorkspaces / dealers.length) * 100) : 0;
  const errors = [dealersQuery, adminsQuery].filter((query) => query.isError);
  const tenantStages = [
    { title: 'Tenant provisioned', value: dealers.length, detail: 'Workspace record created', Icon: Building2, unavailable: dealersQuery.isLoading || dealersQuery.isError },
    { title: 'Admin activation', value: pendingInvitations, detail: 'Invitation awaiting first sign-in', Icon: Clock3, unavailable: adminsQuery.isLoading || adminsQuery.isError },
    { title: 'Workspace live', value: liveWorkspaces, detail: 'Ready for dealer operations', Icon: CheckCircle2, unavailable: dealersQuery.isLoading || dealersQuery.isError },
  ];

  return (
    <div className="operations-dashboard platform-dashboard">
      <section className="platform-command-hero">
        <div className="platform-command-copy">
          <p className="platform-command-eyebrow">SUPER ADMIN <i /> PLATFORM OPERATIONS</p>
          <h1>Platform overview</h1>
          <p>A clear view of dealer onboarding, account health, and subscription coverage.</p>
        </div>
        <div className="platform-hero-actions">
          <Link className="platform-create-action" to="/dealers">
            <Plus size={17} /> Create dealership
          </Link>
          <Link className="platform-secondary-action" to="/dealer-analytics">
            Dealer analytics <ArrowRight size={15} />
          </Link>
          <Link className="platform-secondary-action" to="/activity">
            Platform activity <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {errors.length > 0 && (
        <div className="platform-query-error mt-5" role="alert">
          Some platform information could not be loaded. Refresh the page or open the related section to try again.
        </div>
      )}

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Platform summary">
        <MetricCard
          label="Dealer network"
          value={dealersQuery.isLoading || dealersQuery.isError ? '—' : dealers.length}
          detail="Provisioned dealership tenants"
          Icon={Building2}
        />
        <MetricCard
          label="Live workspaces"
          value={dealersQuery.isLoading || dealersQuery.isError ? '—' : liveWorkspaces}
          detail="Active and ready for operations"
          Icon={CheckCircle2}
          tone="success"
        />
        <MetricCard
          label="Pending activations"
          value={adminsQuery.isLoading || adminsQuery.isError ? '—' : pendingInvitations}
          detail="Dealer admins yet to set a password"
          Icon={Clock3}
          tone="attention"
        />
        <MetricCard
          label="Suspended tenants"
          value={dealersQuery.isLoading || dealersQuery.isError ? '—' : suspendedTenants}
          detail="Require platform review"
          Icon={ShieldAlert}
          tone="alert"
        />
      </section>

      <section className="platform-onboarding card mt-6 p-5 md:p-6" aria-labelledby="platform-onboarding-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="platform-kicker">Dealer lifecycle</p>
            <h2 className="mt-1 text-xl font-bold text-navy" id="platform-onboarding-title">From provisioning to live workspace</h2>
            <p className="mt-1 text-sm text-slate-500">Track tenant setup and administrator activation.</p>
          </div>
          <div className="platform-readiness">
            <span>Portfolio readiness</span>
            <strong>{dealersQuery.isLoading || dealersQuery.isError ? '—' : `${readyPercent}%`}</strong>
          </div>
        </div>
        <div className="platform-stage-grid mt-6">
          {tenantStages.map(({ title, value, detail, Icon, unavailable }, index) => (
            <article className="platform-stage" key={title}>
              <div className="platform-stage-icon"><Icon size={18} /></div>
              <div className="mt-4 flex items-baseline justify-between gap-3">
                <h3>{title}</h3>
                <strong>{unavailable ? '—' : value}</strong>
              </div>
              <p>{detail}</p>
              {index < tenantStages.length - 1 && <ArrowRight className="platform-stage-arrow" size={17} aria-hidden="true" />}
            </article>
          ))}
        </div>
        <div className="platform-readiness-track" aria-label={`${readyPercent}% of dealerships have live workspaces`}>
          <span style={{ width: `${dealersQuery.isError ? 0 : readyPercent}%` }} />
        </div>
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
        <article className="card overflow-hidden">
          <header className="platform-panel-header">
            <div>
              <p className="platform-kicker">Tenant portfolio</p>
              <h2>Dealership health</h2>
            </div>
            <Link to="/dealers" className="platform-text-link">Manage dealerships <ArrowRight size={14} /></Link>
          </header>
          {dealersQuery.isLoading ? (
            <p className="p-6 text-sm text-slate-500">Loading dealership portfolio…</p>
          ) : dealersQuery.isError ? (
            <p className="p-6 text-sm text-red-700">Unable to load dealership health.</p>
          ) : dealers.length ? (
            <div className="divide-y divide-slate-100">
              {dealers.slice(0, 6).map((dealer) => (
                <div className="platform-tenant-row" key={dealer._id}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy">{dealer.name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {dealer.code} <span aria-hidden="true">·</span> {dealer.subscription?.plan || 'Starter'} plan
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`platform-status ${dealer.active && dealer.onboardingStatus === 'Active' ? 'is-live' : !dealer.active ? 'is-suspended' : 'is-pending'}`}>
                      {dealer.active ? dealer.onboardingStatus || 'Draft' : 'Suspended'}
                    </span>
                    <p className="mt-1 text-xs text-slate-500">
                      {dealer.subscription?.maxUsers ?? 0} users <span aria-hidden="true">·</span> {dealer.subscription?.maxVehicles ?? 0} vehicles
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="platform-empty-state">
              <Building2 size={22} />
              <p>No dealership tenants yet.</p>
              <Link to="/dealers">Create the first dealership <ArrowRight size={14} /></Link>
            </div>
          )}
        </article>

        <article className="card p-5 md:p-6">
          <header className="platform-panel-header platform-panel-header-compact">
            <div>
              <p className="platform-kicker">Subscription coverage</p>
              <h2>Plan mix</h2>
            </div>
          </header>
          {dealersQuery.isLoading ? (
            <p className="py-6 text-sm text-slate-500">Loading subscription coverage…</p>
          ) : dealersQuery.isError ? (
            <p className="py-6 text-sm text-red-700">Unable to load subscription coverage.</p>
          ) : (
            <div className="platform-plan-list">
              {plans.map((plan) => {
                const count = dealers.filter((dealer) => dealer.subscription?.plan === plan).length;
                const percentage = dealers.length ? Math.round((count / dealers.length) * 100) : 0;
                return (
                  <div className="platform-plan-row" key={plan}>
                    <div className="flex items-center justify-between gap-3">
                      <span>{plan}</span><strong>{count}</strong>
                    </div>
                    <div className="platform-plan-track"><span style={{ width: `${percentage}%` }} /></div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="platform-admin-summary">
            <span className="platform-summary-icon"><Users size={18} /></span>
            <div>
              <p>Dealer administrators</p>
              <strong>{adminsQuery.isLoading || adminsQuery.isError ? '—' : `${activatedAdmins} active · ${pendingInvitations} pending`}</strong>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
