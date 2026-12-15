import { useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, ChevronLeft, ChevronRight, LayoutDashboard, Menu, X } from 'lucide-react';
import { api, setCsrf } from '../lib/api.js';
import reveloLogo from '../assets/revelo-logo.png';
import PublicLeadSettings from '../components/PublicLeadSettings.jsx';
import { ICONS, navFor } from './navigation.js';
import { Dashboard } from '../pages/Dashboard.jsx';
import { Dealers } from '../pages/admin/Dealers.jsx';
import { DealerAnalytics } from '../pages/admin/DealerAnalytics.jsx';
import { AdminManagement } from '../pages/admin/AdminManagement.jsx';
import { RecordPage } from '../pages/RecordPage.jsx';
import { AcquisitionPage } from '../pages/AcquisitionPage.jsx';
import { Activity } from '../pages/Activity.jsx';
import { Profile } from '../pages/Profile.jsx';
import { DealerOversight } from '../pages/DealerOversight.jsx';
import { SellerDiscussions } from '../pages/SellerDiscussions.jsx';
import { PricingListing } from '../pages/PricingListing.jsx';
import { SalesWorkspace } from '../pages/SalesWorkspace.jsx';
import { InspectionReviews } from '../pages/InspectionReviews.jsx';
import { RefurbishmentManagerWorkspace } from '../components/records/RefurbishmentManagerWorkspace.jsx';
import { AppHeader } from '../components/layout/AppHeader.jsx';
import '../styles/sidebar.css';

export function Shell() {
  const go = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () =>
      api.get('/auth/me').then((r) => {
        setCsrf(r.data.csrfToken);
        return r.data.user;
      }),
    retry: false,
  });
  const canViewParking = me.data?.role === 'Dealer Admin' ||
    ['Parking Manager', 'Service Advisor'].includes(me.data?.operationalProfile);
  const parkingLots = useQuery({
    queryKey: ['parking-lots'],
    queryFn: () => api.get('/parking/lots').then((response) => response.data),
    enabled: Boolean(canViewParking),
    retry: false,
  });
  if (me.isLoading) return <div className="p-8">Loading ReVelo…</div>;
  if (me.isError) return <Navigate to="/login" />;
  const user = me.data;
  const workspaceRole = user.operationalProfile || user.role;
  const roleSlug = workspaceRole.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const nav = navFor(user);
  const savedParkingLinks = (parkingLots.data || [])
    .filter((lot) => lot.publishedAt)
    .map((lot) => ['parking', lot.name, lot._id]);
  const linksFor = (routes) => nav.filter(([to]) => routes.includes(to));
  const isDealerAdmin = user.role === 'Dealer Admin';
  const isDealershipManager = user.operationalProfile === 'Dealership Manager';
  const navGroups = isDealerAdmin
    ? [
        { title: 'Overview', links: linksFor(['dashboard', 'dealer-oversight']) },
        { title: 'Intake & Assessment', links: linksFor(['enquiries', 'vehicles', 'documents', 'inspection-reviews']) },
        { title: 'Acquisition', links: linksFor(['acquisitions']) },
        { title: 'Refurbishment & Yard', links: [...linksFor(['work-orders', 'completed-handovers', 'parking']), ...savedParkingLinks] },
        { title: 'Sales & Ecommerce', links: linksFor(['pricing-listing', 'sales']) },
        { title: 'Team Management', links: linksFor(['employees']) },
        { title: 'Your space', links: linksFor(['activity', 'profile']) },
      ].filter((group) => group.links.length)
    : isDealershipManager
      ? [
          { title: 'Overview', links: linksFor(['dashboard']) },
          { title: 'Intake & Purchase', links: linksFor(['seller-discussions', 'vehicles', 'acquisitions', 'inspection-reviews']) },
          { title: 'Refurbishment & Readiness', links: linksFor(['work-orders', 'completed-handovers']) },
          { title: 'Sales & Ecommerce', links: linksFor(['pricing-listing', 'sales']) },
          { title: 'Your space', links: linksFor(['activity', 'profile']) },
        ].filter((group) => group.links.length)
      : [
          { title: 'Overview', links: linksFor(['dashboard']) },
          {
            title: 'Workspace',
            links: nav.filter(([to]) => !['dashboard', 'activity', 'profile'].includes(to)),
          },
          ...(savedParkingLinks.length ? [{ title: 'Saved Parking Layouts', links: savedParkingLinks }] : []),
          { title: 'Your space', links: linksFor(['activity', 'profile']) },
        ].filter((group) => group.links.length);
  const parkingWorkspace = location.pathname === '/parking';
  const logout = async () => {
    await api.post('/auth/logout');
    setCsrf('');
    go('/login');
  };
  const record = (t, e) => (
    <RecordPage
      title={t}
      endpoint={e}
      operationalProfile={user.operationalProfile}
      canConfigureParking={user.role === 'Dealer Admin' || user.role === 'Super Admin' || user.operationalProfile === 'Parking Manager'}
      canUploadDocuments={user.role === 'Dealer Admin' || user.role === 'Super Admin'}
      canManageVehicles={user.role === 'Dealer Admin' || user.role === 'Super Admin'}
      canCreateWorkOrders={user.role === 'Dealer Admin' || user.role === 'Super Admin' || user.operationalProfile === 'Dealership Manager'}
    />
  );
  return (
    <div className={`app-shell role-${roleSlug} min-h-screen lg:flex ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${parkingWorkspace ? 'parking-editor-mode' : ''}`}>
      {!parkingWorkspace && (
        <button className="fixed bottom-5 right-5 z-[60] grid h-12 w-12 place-items-center rounded-full bg-navy text-white shadow-float lg:hidden" aria-label="Toggle workspace navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      )}
      {menuOpen && !parkingWorkspace && (
        <button
          type="button"
          className="sidebar-backdrop fixed inset-0 z-[54] bg-slate-950/50 lg:hidden"
          aria-label="Close workspace navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside data-workspace-role={workspaceRole} className={`app-sidebar relative w-full overflow-hidden bg-navy lg:w-72 ${parkingWorkspace ? '' : `${menuOpen ? 'block' : 'hidden'} lg:block`}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-mark">
            <img src={reveloLogo} alt="ReVelo" />
          </div>
          <div className="sidebar-brand-copy">
            <p className="sidebar-brand-name">ReVelo</p>
            <p className="sidebar-brand-caption">MOTOR OPERATIONS</p>
          </div>
          <span className="sidebar-brand-spark" aria-hidden="true">✦</span>
          <button
            type="button"
            className="sidebar-collapse-toggle"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            {sidebarCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          {navGroups.map((group, groupIndex) => (
            <div className="sidebar-nav-group" key={group.title} style={{ '--group-index': groupIndex }}>
              <p className="sidebar-nav-heading">{group.title}</p>
              <div className="sidebar-nav-links">
                {group.links.map(([to, label, lotId]) => {
                  const activeLotId = new URLSearchParams(location.search).get('lotId');
                  const matchesLot = lotId ? activeLotId === lotId : to !== 'parking' || !activeLotId;
                  const Icon = lotId ? ICONS.Parking : ICONS[label] || ICONS[label.split(' ')[0]] || LayoutDashboard;
                  return (
                    <NavLink
                      key={lotId || to}
                      to={lotId ? `/parking?lotId=${encodeURIComponent(lotId)}` : `/${to}`}
                      title={lotId ? `${label} · Open saved layout design` : label}
                      onClick={() => setMenuOpen(false)}
                      className={({ isActive }) => `nav sidebar-link ${isActive && matchesLot ? 'nav-active' : ''}`}
                    >
                      <span className="sidebar-link-icon"><Icon size={17} strokeWidth={1.8} /></span>
                      <span className="sidebar-link-label">{label}</span>
                      <ArrowUpRight className="sidebar-link-arrow" size={14} aria-hidden="true" />
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
      <section className={`min-w-0 flex-1 ${parkingWorkspace ? 'parking-fullscreen' : ''}`}>
        {!parkingWorkspace && <AppHeader user={user} logout={logout} />}
        <main className={`workspace ${parkingWorkspace ? 'min-h-screen p-0' : 'p-6 lg:p-8'}`}>
          {!parkingWorkspace && (
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-slate-400"><span>Workspace</span><span>/</span><span className="capitalize text-slate-600">{location.pathname.split('/').filter(Boolean).at(-1)?.replaceAll('-', ' ') || 'dashboard'}</span></div>
          )}
          <Routes>
            <Route path="/account/dashboard" element={user.role === 'Buyer & Seller' ? <Dashboard user={user} /> : <Navigate to="/dashboard" />} />
            <Route path="/dealer/dashboard" element={user.role !== 'Buyer & Seller' && user.role !== 'Super Admin' ? <Dashboard user={user} /> : <Navigate to="/dashboard" />} />
            <Route path="/platform/dashboard" element={user.role === 'Super Admin' ? <Dashboard user={user} /> : <Navigate to="/dashboard" />} />
            <Route path="/dashboard" element={user.operationalProfile === 'Dealership Manager' ? <DealerOversight managerMode /> : <Dashboard user={user} />} />
            <Route
              path="/dealers"
              element={user.role === 'Super Admin' ? <Dealers /> : <Navigate to="/dashboard" />}
            />
            <Route path="/dealer-analytics" element={user.role === 'Super Admin' ? <DealerAnalytics /> : <Navigate to="/dashboard" />} />
            <Route path="/admins" element={user.role === 'Super Admin' ? <AdminManagement /> : <Navigate to="/dashboard" />} />
            <Route path="/public-lead-settings" element={user.role === 'Super Admin' ? <PublicLeadSettings /> : <Navigate to="/dashboard" />} />
            <Route
              path="/employees"
              element={
                user.role === 'Dealer Admin' ? record('Employees', 'users') : <Navigate to="/dashboard" />
              }
            />
            <Route path="/activity" element={<Activity user={user} />} />
            <Route path="/profile" element={<Profile user={user} />} />
            <Route path="/inspection-reviews" element={user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? <InspectionReviews /> : <Navigate to="/dashboard" />} />
            <Route path="/dealer-oversight" element={user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? <DealerOversight managerMode={user.operationalProfile === 'Dealership Manager'} /> : <Navigate to="/dashboard" />} />
            <Route path="/seller-discussions" element={user.operationalProfile === 'Dealership Manager' ? <SellerDiscussions /> : <Navigate to="/dashboard" />} />
            <Route
              path="/acquisitions"
              element={
                user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? (
                  <AcquisitionPage managerMode={user.role !== 'Dealer Admin' && user.operationalProfile === 'Dealership Manager'} />
                ) : (
                  <Navigate to="/dashboard" />
                )
              }
            />
            <Route path="/parking" element={record('Parking & Yard', 'parking/slots')} />
            <Route path="/inspections" element={user.role === 'Dealer Admin' ? <Navigate to="/dealer-oversight" /> : record(user.operationalProfile === 'Service Advisor' ? 'Physical Intake' : 'Inspection Queue', 'inspections')} />
            <Route path="/work-orders" element={user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? <RefurbishmentManagerWorkspace /> : record('Work orders', 'work-orders')} />
            <Route path="/completed-handovers" element={user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? <RefurbishmentManagerWorkspace handoverOnly /> : <Navigate to="/dashboard" />} />
            <Route path="/pricing-listing" element={user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? <PricingListing /> : <Navigate to="/dashboard" />} />
            <Route path="/sales" element={user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? <SalesWorkspace /> : <Navigate to="/dashboard" />} />
            <Route path="/enquiries" element={record('Enquiries', 'enquiries')} />
            <Route path="/vehicles" element={record('Vehicles', 'vehicles')} />
            <Route path="/documents" element={record('Documents', 'documents')} />
            <Route path="/offers" element={user.role === 'Dealer Admin' || user.operationalProfile === 'Dealership Manager' ? <Navigate to="/sales" replace /> : record('Offers', 'sales')} />
            <Route path="*" element={<Navigate to="/dashboard" />} />
          </Routes>
        </main>
      </section>
    </div>
  );
}
