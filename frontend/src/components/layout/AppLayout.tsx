import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar.tsx';
import { Footer } from './Footer.tsx';
import { OfflineSyncBanner } from '../common/OfflineSyncBanner.tsx';
import { DevWorkspace } from '../common/DevWorkspace.tsx';

export const AppLayout: React.FC = () => {
  const location = useLocation();
  const isHomepage = location.pathname === '/';

  return (
    <div className="min-h-screen flex flex-col font-body antialiased bg-[#f6f5f0] text-[#363c34] overflow-x-clip w-full">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#141814] focus:text-white focus:rounded-lg focus:text-xs"
      >
        Skip to main content
      </a>
      <Navbar />
      <DevWorkspace />
      <OfflineSyncBanner />
      <main
        id="main-content"
        className={`flex-1 w-full ${
          isHomepage ? '' : 'container-suraksha py-8 sm:py-10'
        }`}
      >
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
