import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { listOrganizationsForActor } from '../services/orgService.ts';
import type { UserRole } from '../types/index.ts';
import { UserPlus, AlertCircle, CheckCircle2, Zap } from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Input } from '../components/ui/Input.tsx';
import { Badge } from '../components/ui/Badge.tsx';

const ROLE_OPTIONS: {
  role: UserRole;
  title: string;
  desc: string;
  badge: string;
  autoApproved: boolean;
}[] = [
  {
    role: 'NGO',
    title: 'Relief NGO / Red Cross',
    desc: 'Field relief teams registering found survivors and missing reports at camp shelters.',
    badge: 'Org Verification',
    autoApproved: false,
  },
  {
    role: 'HOSPITAL',
    title: 'Hospital / Trauma Center',
    desc: 'Clinical intake, medical condition tagging, and survivor referral tracking.',
    badge: 'Org Verification',
    autoApproved: false,
  },
  {
    role: 'VOLUNTEER',
    title: 'Community Volunteer',
    desc: 'Support camp coordination, file missing reports, and assist help desks.',
    badge: 'Community Access',
    autoApproved: false,
  },
];

export const SignupPage: React.FC = () => {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('VOLUNTEER');
  const [orgName, setOrgName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const verifiedOrganizations = listOrganizationsForActor().filter(
    (org) => org.verification_status === 'VERIFIED'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await signUp(email, password, fullName, role, orgName, phone);
    setLoading(false);

    if (res.success) {
      navigate('/dashboard');
    } else {
      setError(res.error || 'Registration failed. Check your inputs and try again.');
    }
  };

  const handleAutoFillDemo = () => {
    setRole('NGO');
    setFullName('Ananya Deshmukh');
    setEmail('ananya.deshmukh@seva-ngo.org');
    setPassword('ReliefPass2026!');
    setPhone('+91 98111 22334');
    setOrgName('Seva Relief Field Foundation');
  };

  return (
    <div className="max-w-2xl mx-auto my-6 sm:my-10 space-y-6 pb-12">
      <div className="text-center space-y-2">
        <Badge variant="brand" size="sm">
          Operational Role Enrollment
        </Badge>
        <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#141814] tracking-[-0.02em]">
          Register for Suraksha
        </h1>
        <p className="text-xs sm:text-sm text-[#646a63]">
          Select your operational role to configure reporting access and RBAC boundaries.
        </p>
      </div>

      {/* Simulation Demo Autofill */}
      <div className="bg-[#eef3e8] border border-[#c9d7ba] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#2d3f18] text-white flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#141814]">
              Simulation Demo Autofill
            </div>
            <p className="text-xs text-[#3f453f]">
              Populate sample NGO coordinator credentials for evaluation.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="brand"
          size="sm"
          onClick={handleAutoFillDemo}
          className="shrink-0"
        >
          Auto-Fill Demo Registration
        </Button>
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

        <form onSubmit={handleSubmit} className="space-y-6">
          <fieldset className="space-y-2.5">
            <legend className="block text-xs font-medium text-[#3f453f]">
              Select your role in disaster response
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ROLE_OPTIONS.map((opt) => {
                const selected = role === opt.role;
                return (
                  <button
                    key={opt.role}
                    type="button"
                    onClick={() => setRole(opt.role)}
                    aria-pressed={selected}
                    className={`p-4 rounded-xl border text-left transition-colors duration-150 flex flex-col justify-between ${
                      selected
                        ? 'border-[#2d3f18] bg-[#eef3e8] ring-1 ring-[#2d3f18]'
                        : 'border-[#e4e6e2] hover:border-[#c8ccc5] hover:bg-[#f6f7f5] bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-[#141814]">{opt.title}</span>
                        {selected ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2d3f18] shrink-0" aria-hidden="true" />
                        ) : (
                          <span className="w-4 h-4 rounded-full border border-[#c8ccc5] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-xs text-[#646a63] leading-relaxed">{opt.desc}</p>
                    </div>
                    <div className="mt-3">
                      <Badge variant={opt.autoApproved ? 'verified' : 'shade'} size="sm">
                        {opt.badge}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Legal Name"
              name="fullName"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ramesh Chandra…"
            />

            <Input
              label="Contact Phone Number"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210…"
            />

            <Input
              label="Email Address"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@organization.org…"
            />

            <Input
              label="Account Password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters…"
            />
          </div>

          {(role === 'NGO' || role === 'HOSPITAL' || role === 'VOLUNTEER') && (
            <div className="space-y-2">
              <Input
                label={
                  role === 'VOLUNTEER'
                    ? 'Affiliated Organization / Group (Optional)'
                    : 'Organization / Camp / Hospital Name'
                }
                name="organization"
                list={role === 'VOLUNTEER' ? 'suraksha-verified-orgs' : undefined}
                autoComplete="organization"
                required={role === 'NGO' || role === 'HOSPITAL'}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Seva Relief / Civil Hospital…"
              />
              {role === 'VOLUNTEER' && verifiedOrganizations.length > 0 && (
                <>
                  <datalist id="suraksha-verified-orgs">
                    {verifiedOrganizations.map((org) => (
                      <option key={org.id} value={org.name} />
                    ))}
                  </datalist>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#646a63]">
                    <span>Partner NGOs:</span>
                    {verifiedOrganizations.map((org) => (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => setOrgName(org.name)}
                        className={`px-2 py-0.5 rounded-full border transition-colors ${
                          orgName === org.name
                            ? 'bg-[#eef3e8] border-[#2d3f18] text-[#1d3310] font-semibold'
                            : 'bg-[#f6f7f5] border-[#e4e6e2] text-[#3f453f] hover:border-[#2d3f18]'
                        }`}
                      >
                        {org.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="pt-1">
            <Button
              type="submit"
              variant="brand"
              size="lg"
              isLoading={loading}
              leftIcon={<UserPlus className="w-4 h-4" />}
              className="w-full"
            >
              Complete Registration
            </Button>
          </div>
        </form>
      </div>

      <div className="text-center text-xs text-[#646a63]">
        Already registered?{' '}
        <Link to="/login" className="text-[#2d3f18] font-semibold hover:underline">
          Sign in here
        </Link>
      </div>
    </div>
  );
};
