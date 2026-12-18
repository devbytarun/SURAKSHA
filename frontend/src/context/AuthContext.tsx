import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Profile, UserRole, VerificationStatus } from '../types/index.ts';
import { apiRequest, canUseBackendApi, getAuthToken, setAuthToken } from '../lib/apiClient.ts';
import { notifyStoreUpdated } from '../lib/storeEvents.ts';
import {
  hydrateAllFromBackend,
  hydratePublicFromBackend,
  resetUserScopedStores,
} from '../services/backendSync.ts';

export interface DemoUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  orgName?: string;
}

export const DEMO_USERS: Record<UserRole, DemoUser> = {
  NGO: {
    id: 'demo-ngo-id',
    email: 'ngo@suraksha.demo',
    role: 'NGO',
    fullName: 'Rajesh Verma',
    orgName: 'Red Cross Society / Himalayan Relief Alliance',
  },
  HOSPITAL: {
    id: 'demo-hospital-id',
    email: 'hospital@suraksha.demo',
    role: 'HOSPITAL',
    fullName: 'Dr. Sunita Patel',
    orgName: 'Central Trauma Hospital',
  },
  REVIEWER: {
    id: 'demo-reviewer-id',
    email: 'reviewer@suraksha.demo',
    role: 'REVIEWER',
    fullName: 'Kavita Nair',
    orgName: 'Disaster Coordination Cell',
  },
  ADMIN: {
    id: 'demo-admin-id',
    email: 'admin@suraksha.demo',
    role: 'ADMIN',
    fullName: 'System Administrator',
    orgName: 'Suraksha HQ Command',
  },
  VOLUNTEER: {
    id: 'demo-volunteer-id',
    email: 'volunteer@suraksha.demo',
    role: 'VOLUNTEER',
    fullName: 'Rohan Mehra',
    orgName: 'Community Volunteer Corps',
  },
  CSR: {
    id: 'demo-csr-id',
    email: 'csr@suraksha.demo',
    role: 'CSR',
    fullName: 'Himalayan Stewardship CSR Trust',
    orgName: 'Himalayan Stewardship CSR Trust',
  },
};

interface BackendUserPayload {
  id: string;
  auth_user_id?: string;
  full_name?: string | null;
  role: UserRole;
  organization_name?: string | null;
  organization_type?: string | null;
  verification_status?: VerificationStatus;
  phone?: string | null;
  created_at?: string;
}

function normalizeBackendProfile(raw: BackendUserPayload): Profile {
  return {
    id: raw.id,
    auth_user_id: raw.auth_user_id || raw.id,
    full_name: raw.full_name ?? null,
    role: raw.role,
    organization_name: raw.organization_name ?? null,
    organization_type: raw.organization_type ?? null,
    verification_status: raw.verification_status || 'PENDING',
    phone: raw.phone ?? null,
    created_at: raw.created_at || new Date().toISOString(),
  };
}

interface AuthContextType {
  profile: Profile | null;
  loading: boolean;
  isDemoMode: boolean;
  signIn: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    role: UserRole,
    organizationName?: string,
    phone?: string
  ) => Promise<{ success: boolean; error?: string }>;
  switchDemoRole: (role: UserRole) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'suraksha_active_profile';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    async function initAuth() {
      const token = getAuthToken();
      if (canUseBackendApi() && token) {
        try {
          const res = await apiRequest<{ profile: BackendUserPayload }>('/api/auth/me');
          if (!active) return;
          const normalized = normalizeBackendProfile(res.profile);
          setProfile(normalized);
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
          setIsDemoMode(normalized.id.startsWith('demo-'));
          await hydrateAllFromBackend(normalized);
          if (active) setLoading(false);
          return;
        } catch {
          if (!active) return;
          setAuthToken(null);
          localStorage.removeItem(LOCAL_STORAGE_KEY);
          setProfile(null);
          setIsDemoMode(true);
          resetUserScopedStores();
          await hydratePublicFromBackend(null);
          if (active) setLoading(false);
          return;
        }
      }

      localStorage.removeItem(LOCAL_STORAGE_KEY);
      resetUserScopedStores();
      await hydratePublicFromBackend(null);
      if (active) {
        setIsDemoMode(true);
        setLoading(false);
      }
    }

    initAuth();

    return () => {
      active = false;
    };
  }, []);

  const switchDemoRole = async (role: UserRole) => {
    const demo = DEMO_USERS[role];
    if (canUseBackendApi()) {
      try {
        const res = await apiRequest<{ token: string; profile: BackendUserPayload }>(
          '/api/auth/demo-login',
          {
            method: 'POST',
            skipAuth: true,
            body: JSON.stringify({ email: demo.email, role }),
          }
        );
        const normalized = normalizeBackendProfile(res.profile);
        setAuthToken(res.token);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
        setProfile(normalized);
        setIsDemoMode(true);
        await hydrateAllFromBackend(normalized);
        return;
      } catch {
        // Offline / unreachable backend fallback uses canonical seed IDs
      }
    }

    setAuthToken(null);
    const fallbackProfile: Profile = {
      id: demo.id,
      auth_user_id: demo.id,
      full_name: demo.fullName,
      role: demo.role,
      organization_name: demo.orgName || null,
      organization_type: null,
      verification_status: 'APPROVED' as VerificationStatus,
      phone: '+91 98765 43210',
      created_at: new Date().toISOString(),
    };
    setProfile(fallbackProfile);
    setIsDemoMode(true);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fallbackProfile));
    }
    notifyStoreUpdated();
  };

  const signIn = async (email: string, password?: string) => {
    setLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    const matchedRole = (Object.keys(DEMO_USERS) as UserRole[]).find(
      (r) => DEMO_USERS[r].email.toLowerCase() === cleanEmail
    );

    if (!password && matchedRole) {
      await switchDemoRole(matchedRole);
      setLoading(false);
      return { success: true };
    }

    if (!password) {
      setLoading(false);
      return { success: false, error: 'Password is required' };
    }

    try {
      const res = await apiRequest<{ token: string; profile: BackendUserPayload }>(
        '/api/auth/login',
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ email: cleanEmail, password }),
        }
      );
      const normalized = normalizeBackendProfile(res.profile);
      setAuthToken(res.token);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
      setProfile(normalized);
      setIsDemoMode(Boolean(matchedRole) || normalized.id.startsWith('demo-'));
      await hydrateAllFromBackend(normalized);
      setLoading(false);
      return { success: true };
    } catch (err: unknown) {
      setLoading(false);
      const message = err instanceof Error ? err.message : 'Authentication failed';
      return { success: false, error: message };
    }
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    role: UserRole,
    organizationName?: string,
    phone?: string
  ) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; profile: BackendUserPayload }>(
        '/api/auth/signup',
        {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            full_name: fullName,
            role,
            organization_name: organizationName || undefined,
            phone: phone || undefined,
          }),
        }
      );
      const normalized = normalizeBackendProfile(res.profile);
      setAuthToken(res.token);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
      setProfile(normalized);
      setIsDemoMode(false);
      await hydrateAllFromBackend(normalized);
      setLoading(false);
      return { success: true };
    } catch (err: unknown) {
      setLoading(false);
      const message = err instanceof Error ? err.message : 'Sign up failed';
      return { success: false, error: message };
    }
  };

  const signOut = async () => {
    setAuthToken(null);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
    setProfile(null);
    setIsDemoMode(true);
    resetUserScopedStores();
    await hydratePublicFromBackend(null);
  };

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        isDemoMode,
        signIn,
        signUp,
        switchDemoRole,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
import { localStorage } from '../lib/workspaceStorage.ts';
