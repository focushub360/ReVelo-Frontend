import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import AcceptInvitation from '../components/AcceptInvitation.jsx';
import PublicDocumentVerification from '../components/PublicDocumentVerification.jsx';
import PublicHome from '../components/PublicHome.jsx';
import { Login } from '../pages/Login.jsx';
import PublicVehicleCatalog from '../pages/PublicVehicleCatalog.jsx';
import { Shell } from './Shell.jsx';
import { Cars, CarDetail, DealerApplication, Landing } from '../pages/PublicExperience.jsx';
import { AccountPortal } from '../pages/AccountPortal.jsx';
import { ScrollToTop } from './ScrollToTop.jsx';

function EcommerceSellerRedirect() {
  const configuredUrl = import.meta.env.VITE_ECOMMERCE_URL?.trim();
  const target = configuredUrl || (import.meta.env.DEV ? 'http://localhost:5174' : '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) {
      setError('The unified ReVelo marketplace URL is not configured. Set VITE_ECOMMERCE_URL to continue.');
      return;
    }

    try {
      const destination = new URL(target, window.location.origin);
      destination.hash = 'sell';
      window.location.replace(destination.toString());
    } catch {
      setError('The unified ReVelo marketplace URL is invalid. Check VITE_ECOMMERCE_URL.');
    }
  }, [target]);

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f7f2] px-5 text-center text-[#10253b]">
      <p role={error ? 'alert' : 'status'}>{error || 'Opening the unified ReVelo seller form…'}</p>
    </main>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/cars" element={<Cars />} />
        <Route path="/cars/:listingId" element={<CarDetail />} />
        <Route path="/home" element={<PublicHome />} />
        <Route path="/buy-cars" element={<PublicVehicleCatalog />} />
        <Route path="/sell-your-car" element={<EcommerceSellerRedirect />} />
        <Route path="/sell-your-car/start" element={<EcommerceSellerRedirect />} />
        <Route path="/sell" element={<EcommerceSellerRedirect />} />
        <Route path="/accept-invitation" element={<AcceptInvitation />} />
        <Route path="/verify-documents" element={<PublicDocumentVerification />} />
        <Route path="/become-a-dealer" element={<DealerApplication />} />
        <Route path="/login" element={<Login />} />
        <Route path="/dealer/login" element={<Login />} />
        <Route path="/account/login" element={<Login />} />
        <Route path="/account/:section?" element={<AccountPortal />} />
        <Route path="/*" element={<Shell />} />
      </Routes>
    </>
  );
}
