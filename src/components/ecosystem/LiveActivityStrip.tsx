import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Clock, PackageCheck, Users, AlertTriangle, ArrowUpRight } from 'lucide-react';
import { subscribeStoreUpdates } from '../../lib/storeEvents.ts';
import { getHydratedCommandSummary } from '../../services/backendSync.ts';

interface LiveActivityStripProps {
  refreshKey?: number;
  highlightMode?: 'VOLUNTEER' | 'NGO' | 'COMMAND' | 'CSR' | 'DISASTERS';
}

export const LiveActivityStrip: React.FC<LiveActivityStripProps> = ({
  refreshKey = 0,
  highlightMode = 'COMMAND',
}) => {
  const [storeTick, setStoreTick] = useState(0);

  useEffect(() => subscribeStoreUpdates(() => setStoreTick((t) => t + 1)), []);

  const summary = useMemo(() => {
    void refreshKey;
    void storeTick;
    return getHydratedCommandSummary();
  }, [refreshKey, storeTick]);

  const items = [
    {
      label: 'Active Corridors',
      value: `${summary.activeDisastersCount} Disasters`,
      sub: `${summary.affectedLocationsCount} field nodes`,
      icon: AlertTriangle,
      tone: 'amber',
      to: '/disasters',
      active: highlightMode === 'DISASTERS',
    },
    {
      label: 'Verified Responders',
      value: `${summary.verifiedVolunteersCount}/${summary.registeredVolunteersCount} Cleared`,
      sub: `${summary.volunteerAssignmentsCount} active assignments`,
      icon: Users,
      tone: 'olive',
      to: '/volunteer',
      active: highlightMode === 'VOLUNTEER',
    },
    {
      label: 'Verified Service Hours',
      value: `${summary.verifiedServiceHours} hrs`,
      sub: 'Supervisor ledger signed',
      icon: Clock,
      tone: 'verified',
      to: '/csr',
      active: highlightMode === 'CSR',
    },
    {
      label: 'Confirmed Relief Output',
      value: `${summary.confirmedDeliveredUnits} units`,
      sub: `${summary.fulfilledRequirementsCount} reqs fulfilled`,
      icon: PackageCheck,
      tone: 'olive',
      to: '/ngo',
      active: highlightMode === 'NGO',
    },
  ] as const;

  return (
    <div
      className="bg-white border border-[#dadcd2] rounded-2xl p-2 sm:p-2.5 shadow-card"
      aria-label="Live Operational Telemetry"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          const badgeStyle =
            item.tone === 'amber'
              ? 'bg-[#fef5e7] text-[#9a4600] border-[#efc784]'
              : item.tone === 'verified'
              ? 'bg-[#eaf5ec] text-[#175424] border-[#b6d9be]'
              : 'bg-[#ebf1e3] text-[#1d3310] border-[#b8cca3]';

          return (
            <Link
              key={item.label}
              to={item.to}
              className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] ${
                item.active
                  ? 'bg-[#f0efe8] border-[#1d3310]'
                  : 'bg-[#f8f8f5] border-[#e6e7df] hover:bg-white hover:border-[#bfc3b6]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${badgeStyle}`}>
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12px] text-[#586056] font-medium truncate flex items-center gap-1">
                    {item.tone === 'verified' && <ShieldCheck className="w-3 h-3 text-[#175424] shrink-0" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </div>
                  <div className="text-[15px] font-semibold text-[#141812] tabular-nums leading-tight truncate">
                    {item.value}
                  </div>
                  <div className="text-[12px] text-[#586056] truncate">{item.sub}</div>
                </div>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#7c8479] group-hover:text-[#1d3310] shrink-0" aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </div>
  );
};
