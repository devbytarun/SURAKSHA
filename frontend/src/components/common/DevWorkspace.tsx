import React, { useEffect, useState } from 'react';
import { hydrateAllFromBackend } from '../../services/backendSync.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { workspaceEnabled, workspaceRole, workspaceRoles } from '../../lib/workspaceStorage.ts';

export const DevWorkspace: React.FC = () => {
  const { profile } = useAuth();
  const [syncError, setSyncError] = useState('');
  useEffect(() => {
    if (!workspaceEnabled || !workspaceRole || !profile) return;
    let busy = false;
    let active = true;
    const refresh = async () => {
      if (busy) return;
      busy = true;
      try { await hydrateAllFromBackend(profile); if (active) setSyncError(''); }
      catch { if (active) setSyncError('Refresh failed. Return to this tab to retry.'); }
      finally { busy = false; }
    };
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [profile]);
  if (!workspaceEnabled) return null;
  return <aside aria-label="Local testing workspace" className="border-b border-[#dadcd2] bg-[#ebf1e3] px-4 py-3 text-sm">
    <div className="container-suraksha flex flex-wrap items-center gap-3">
      <strong>Local workspace{workspaceRole ? ` - ${workspaceRole}` : ''}</strong>
      <span>Open roles in separate tabs:</span>
      {workspaceRoles.map(role => <a key={role} href={`/login?workspaceRole=${role}`}
        target="_blank" rel="noopener noreferrer"
        className="rounded-lg border border-[#b8cca3] px-3 py-2 hover:bg-white focus-visible:outline focus-visible:outline-2">
        {role}
      </a>)}
      {workspaceRole && <span role="status">{syncError || (profile ? `Signed in: ${profile.full_name}. Refreshes on tab focus.` : 'Not signed in')}</span>}
    </div>
  </aside>;
};
