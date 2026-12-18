import React, { useEffect, useState } from 'react';
import { workspaceRole, workspaceRoles } from '../lib/workspaceStorage.ts';
import { apiRequest, setAuthToken } from '../lib/apiClient.ts';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, DEMO_USERS } from '../context/AuthContext.tsx';
import type { UserRole } from '../types/index.ts';
import { LogIn, AlertCircle } from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { Badge } from '../components/ui/Badge.tsx';

export const LoginPage: React.FC = () => {
  const { signIn, switchDemoRole } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!workspaceRole || !workspaceRoles.some(role => role === workspaceRole)) return;
    if (!new URLSearchParams(window.location.search).has('workspaceRole')) return;
    const role = workspaceRole;
    let active = true;
    setLoading(true);
    apiRequest<{ token: string }>('/api/auth/demo-login', {
      method: 'POST', skipAuth: true, body: JSON.stringify({ role: workspaceRole }),
    }).then(res => {
      if (!active) return;
      setAuthToken(res.token);
      const routes: Record<string, string> = { NGO: '/ngo', VOLUNTEER: '/volunteer', ADMIN: '/command', CSR: '/csr', HOSPITAL: '/report/hospital', REVIEWER: '/review' };
      window.location.replace(routes[role] || '/dashboard');
    }).catch(err => {
      if (active) { setError(`Workspace login failed: ${err instanceof Error ? err.message : 'Backend unavailable'}`); setLoading(false); }
    });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await signIn(email, password);
    setLoading(false);

    if (res.success) {
      navigate('/dashboard');
    } else {
      setError(res.error || 'Failed to sign in. Verify your email and password.');
    }
  };

  const handleQuickLogin = async (role: UserRole) => {
    setError(null);
    setLoading(true);
    await switchDemoRole(role);
    setLoading(false);
    if (role === 'VOLUNTEER') navigate('/volunteer');
    else if (role === 'NGO') navigate('/ngo');
    else if (role === 'CSR') navigate('/csr');
    else if (role === 'ADMIN') navigate('/command');
    else if (role === 'HOSPITAL') navigate('/report/hospital');
    else if (role === 'REVIEWER') navigate('/review');
    else navigate('/dashboard');
  };

  return (
    <div className="max-w-md mx-auto my-6 sm:my-10 space-y-6 pb-10">
      <div className="text-center space-y-2">
        <Badge variant="brand" size="sm">
          Authorized Agency & Field Access
        </Badge>
        <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#141814] tracking-[-0.02em]">
          Sign in to Suraksha
        </h1>
        <p className="text-xs sm:text-sm text-[#646a63]">
          Enter your credentials or launch an evaluation role below.
        </p>
      </div>

      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-6 sm:p-8 shadow-card space-y-6">
        {error && (
          <div
            role="alert"
            className="p-3.5 bg-[#fdf0f0] border border-[#ebc2c2] rounded-xl flex items-start gap-2.5 text-xs text-[#a32424]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Authorized Email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ngo@suraksha.demo..."
          />

          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />

          <div className="pt-1">
            <Button
              type="submit"
              variant="brand"
              size="md"
              isLoading={loading}
              leftIcon={<LogIn className="w-4 h-4" />}
              className="w-full"
            >
              Sign in to portal
            </Button>
          </div>
        </form>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-[#e4e6e2]" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-3 text-[#646a63] font-medium">
              Simulation Evaluation Roles
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            {(Object.keys(DEMO_USERS) as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleQuickLogin(role)}
                  className="p-3 bg-[#f6f5f0] border border-[#dadcd2] hover:border-[#1d3310] hover:bg-[#ebf1e3] rounded-xl text-left transition-colors duration-150 active:scale-[0.98]"
                >
                  <div className="text-[12px] font-semibold text-[#1d3310]">
                    {role.replace('_', ' ')}
                  </div>
                  <div className="text-[13px] font-semibold text-[#141812] truncate mt-0.5">
                    {DEMO_USERS[role].fullName}
                  </div>
                  <div className="text-[11px] text-[#586056] truncate">
                    {DEMO_USERS[role].orgName}
                  </div>
                </button>
              ))}
          </div>
          <div className="text-[11px] text-center text-[#646a63] pt-1">
            Simulation Drill Data · Offline Queue Enabled
          </div>
        </div>
      </div>

      <div className="text-center text-xs text-[#646a63] space-y-1">
        <div>
          New responder or family member?{' '}
          <Link to="/signup" className="text-[#2d3f18] font-semibold hover:underline">
            Register an account
          </Link>
        </div>
      </div>
    </div>
  );
};
