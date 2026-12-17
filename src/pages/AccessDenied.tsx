import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { ShieldAlert, ArrowLeft, Home, FileText } from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Badge } from '../components/ui/Badge.tsx';

interface AccessDeniedProps {
  message?: string;
  reason?: string;
  requiredModule?: string;
  moduleName?: string;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  message,
  reason,
  requiredModule,
  moduleName,
}) => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const isFamily = profile?.role === 'FAMILY';
  const effectiveModule = moduleName || requiredModule;
  const effectiveMessage = reason || message;

  return (
    <div className="max-w-xl mx-auto my-12 p-8 bg-white border border-[#e4e6e2] rounded-2xl shadow-card text-center space-y-5 font-body">
      <div className="w-12 h-12 rounded-xl bg-[#fdf0f0] border border-[#ebc2c2] flex items-center justify-center mx-auto text-[#a32424]">
        <ShieldAlert className="w-6 h-6" aria-hidden="true" />
      </div>

      <div className="space-y-2">
        <div className="flex justify-center">
          <Badge variant={isFamily ? 'critical' : 'shade'} size="sm">
            {isFamily ? 'Operational Quarantine' : 'Access Restricted'}
          </Badge>
        </div>
        <h1 className="font-display text-2xl font-medium text-[#141814] tracking-[-0.02em]">
          {isFamily ? 'Operational Module Restricted' : 'Restricted Access Module'}
        </h1>
      </div>

      <div className="text-xs sm:text-sm text-[#646a63] leading-relaxed max-w-md mx-auto">
        {effectiveMessage ? (
          <p>{effectiveMessage}</p>
        ) : isFamily ? (
          <p>
            This section ({effectiveModule || 'the requested module'}) contains internal tools reserved for rescue teams and verification officers. Verified updates for your family case appear on your dashboard.
          </p>
        ) : (
          <p>
            Your active role (<span className="font-semibold text-[#141814]">{profile?.role || 'Guest'}</span>) does not permit access to {requiredModule || 'this module'}. Contact your nodal coordinator if field access is required.
          </p>
        )}
      </div>

      <div className="p-4 bg-[#f6f7f5] rounded-xl border border-[#e4e6e2] text-left text-xs text-[#646a63] space-y-1">
        <div className="font-semibold text-[#141814]">Security & Privacy Protocol</div>
        <p className="leading-relaxed">
          Suraksha enforces role-based data quarantine to protect disaster survivors from unauthorized data harvesting, trafficking risks, and unverified disclosures.
        </p>
      </div>

      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(-1)}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Go Back
        </Button>

        <Link to="/dashboard">
          <Button
            variant="brand"
            size="sm"
            leftIcon={isFamily ? <FileText className="w-4 h-4" /> : <Home className="w-4 h-4" />}
          >
            {isFamily ? 'Return to My Case Status' : 'Return to Operations Hub'}
          </Button>
        </Link>
      </div>
    </div>
  );
};
