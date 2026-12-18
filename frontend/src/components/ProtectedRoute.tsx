import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import type { UserRole } from '../types/index.ts';
import { hasPermission, Permission } from '../lib/permissions.ts';
import { AccessDenied } from '../pages/AccessDenied.tsx';
import { Clock, LogOut } from 'lucide-react';
import { Button } from './ui/Button.tsx';
import { Badge } from './ui/Badge.tsx';
import { RouteLoader } from './common/RouteLoader.tsx';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requiredPermission?: Permission;
  moduleName?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  requiredPermission,
  moduleName,
}) => {
  const { profile, loading, signOut } = useAuth();

  if (loading) {
    return <RouteLoader label="Verifying authorization" />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (requiredPermission && !hasPermission(profile.role, requiredPermission)) {
    return <AccessDenied requiredModule={moduleName} />;
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return <AccessDenied requiredModule={moduleName} />;
  }

  if (profile.verification_status !== 'APPROVED') {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 bg-white border border-[#e4e6e2] rounded-2xl shadow-card text-center space-y-4 font-body">
        <div className="inline-flex p-3 bg-[#fdf6e7] text-[#855200] rounded-xl border border-[#ebd4a4]">
          <Clock className="w-7 h-7" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-center">
            <Badge variant="pending" size="sm">Verification Pending</Badge>
          </div>
          <h2 className="font-display text-xl font-medium text-[#141814]">Account Pending Verification</h2>
        </div>
        <p className="text-xs text-[#646a63] leading-relaxed">
          Your organization credential (<span className="font-semibold text-[#141814]">{profile.organization_name || profile.role}</span>) is awaiting administrative audit before you can register official disaster records.
        </p>
        <div className="p-4 bg-[#f6f7f5] rounded-xl text-xs text-[#646a63] border border-[#e4e6e2] text-left space-y-1">
          <p className="font-semibold text-[#141814]">Evaluation Mode</p>
          <p>
            Switch personas from the top navigation bar or select a verified Demo account on the login page.
          </p>
        </div>
        <div className="pt-2 flex flex-wrap justify-center gap-2">
          {profile.role === 'NGO' && (
            <Link to="/ngo">
              <Button variant="brand" size="sm">
                View NGO Request Status
              </Button>
            </Link>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => signOut()}
            leftIcon={<LogOut className="w-4 h-4" />}
          >
            Sign Out / Switch Role
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
