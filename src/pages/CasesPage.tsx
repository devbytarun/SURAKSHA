import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getCasesForUser, FullCaseData } from '../services/caseService.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useI18n } from '../context/I18nContext.tsx';
import { hasPermission } from '../lib/permissions.ts';
import {
  Search,
  Filter,
  Clock,
  CheckCircle2,
  ArrowRight,
  FilePlus,
  Inbox,
} from 'lucide-react';
import { Button } from '../components/ui/Button.tsx';
import { Badge } from '../components/ui/Badge.tsx';

export const CasesPage: React.FC = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { t } = useI18n();
  const [cases, setCases] = useState<FullCaseData[]>(() => getCasesForUser(profile));
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'MISSING' | 'FOUND'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'VERIFIED_MATCH' | 'POSSIBLE_MATCH' | 'SEARCHING'>('ALL');

  useEffect(() => {
    setCases(getCasesForUser(profile));
  }, [profile]);

  const canReportMissing = hasPermission(profile?.role, 'CREATE_MISSING_REPORT');
  const canReportFound = hasPermission(profile?.role, 'CREATE_FOUND_REPORT');
  const canReview = hasPermission(profile?.role, 'REVIEW_MATCH');
  const isFamily = profile?.role === 'FAMILY';

  const filtered = cases.filter((item) => {
    const { case: c, attributes: a, report: r } = item;
    const name = a.full_name || '';
    const uid = c.case_uid || '';
    const loc = r.found_location || '';
    const clue = a.identifying_clue || '';

    const query = searchTerm.toLowerCase();
    const matchesSearch =
      name.toLowerCase().includes(query) ||
      uid.toLowerCase().includes(query) ||
      loc.toLowerCase().includes(query) ||
      clue.toLowerCase().includes(query);

    const matchesType = typeFilter === 'ALL' || c.case_type === typeFilter;
    const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;

    return matchesSearch && matchesType && matchesStatus;
  });

  return (
    <div className="space-y-6 pb-12 font-body">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Badge variant="brand" size="sm">
            Central Directory
          </Badge>
          <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#141814] tracking-[-0.02em]">
            {t('cases_title')}
          </h1>
          <p className="text-sm text-[#646a63]">{t('cases_subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canReportMissing && (
            <Button
              variant="brand"
              size="sm"
              onClick={() => navigate('/report/missing')}
              leftIcon={<FilePlus className="w-3.5 h-3.5" />}
            >
              File Missing
            </Button>
          )}
          {canReportFound && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/report/found')}
              leftIcon={<FilePlus className="w-3.5 h-3.5" />}
            >
              Register Rescued
            </Button>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-[#e4e6e2] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="relative w-full lg:w-96 flex items-center">
          <Search className="w-4 h-4 text-[#646a63] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <label htmlFor="cases-search" className="sr-only">
            Search cases
          </label>
          <input
            id="cases-search"
            name="search"
            type="text"
            placeholder={t('cases_search_placeholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-10 !pl-10 pr-3.5 text-xs border border-[#e4e6e2] rounded-[10px] bg-white text-[#141814] placeholder:text-[#8d938b]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[#646a63] flex items-center gap-1 mr-1">
              <Filter className="w-3.5 h-3.5" aria-hidden="true" /> Type:
            </span>
            {(['ALL', 'MISSING', 'FOUND'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                aria-pressed={typeFilter === type}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  typeFilter === type
                    ? 'bg-[#141814] text-white'
                    : 'bg-[#f6f7f5] text-[#3f453f] hover:bg-[#eceeed] border border-[#e4e6e2]'
                }`}
              >
                {type === 'ALL' ? t('cases_filter_all') : type === 'MISSING' ? t('cases_filter_missing') : t('cases_filter_found')}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="cases-status-filter" className="text-xs font-medium text-[#646a63]">
              Status:
            </label>
            <select
              id="cases-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-9 px-3 text-xs border border-[#e4e6e2] rounded-lg bg-white text-[#141814] font-medium cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="POSSIBLE_MATCH">Possible Matches</option>
              <option value="VERIFIED_MATCH">Verified Matches</option>
              <option value="SEARCHING">Searching</option>
            </select>
          </div>
        </div>
      </div>

      {/* Cases List / Table */}
      <div className="bg-white border border-[#e4e6e2] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#f6f7f5] flex items-center justify-center mx-auto text-[#646a63] border border-[#e4e6e2]">
              <Inbox className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-medium text-[#141814]">{t('cases_empty_title')}</h3>
            <p className="text-xs text-[#646a63] max-w-sm mx-auto">{t('cases_empty_desc')}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearchTerm('');
                setTypeFilter('ALL');
                setStatusFilter('ALL');
              }}
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <>
            {/* Mobile Card View (Zero Horizontal Overflow) */}
            <div className="md:hidden divide-y divide-[#e4e6e2]">
              {filtered.map((item) => {
                const { case: c, attributes: a, report: r } = item;
                const isOwnCase =
                  (c.created_by && (c.created_by === profile?.id || c.created_by === profile?.auth_user_id)) ||
                  (isFamily && (c.created_by === 'family-demo' || c.id === 'case-demo-1'));
                const targetUrl = isOwnCase && isFamily ? `/cases/${c.id}/status` : `/cases/${c.id}`;
                const actionLabel = isOwnCase
                  ? 'My Case Status'
                  : canReview
                  ? t('cases_view_details')
                  : 'View Record';

                return (
                  <div key={c.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/cases/${c.id}`}
                        className="font-mono text-xs font-semibold text-[#141814] hover:text-[#2d3f18]"
                      >
                        {c.case_uid}
                      </Link>
                      <Badge variant={c.case_type === 'MISSING' ? 'critical' : 'verified'} size="sm">
                        {c.case_type}
                      </Badge>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[#141814]">
                        {a.full_name || (c.case_type === 'FOUND' ? 'Unidentified Survivor' : 'Name Withheld')}
                      </div>
                      <div className="text-xs text-[#646a63] mt-0.5">
                        {a.age || a.approximate_age ? `Age ${a.age || a.approximate_age}` : 'Age Unknown'} · {a.gender || 'Unknown'} · {a.blood_group || 'Blood ?'}
                      </div>
                    </div>
                    <div className="text-xs text-[#3f453f] space-y-1">
                      <div className="truncate">
                        <span className="text-[#646a63]">Location: </span>
                        {r.found_location || 'Not recorded'}
                      </div>
                      <div className="truncate">
                        <span className="text-[#646a63]">Clue: </span>
                        {a.identifying_clue || a.scars || '—'}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Badge
                        variant={
                          c.status === 'VERIFIED_MATCH'
                            ? 'verified'
                            : c.status === 'POSSIBLE_MATCH'
                            ? 'pending'
                            : 'shade'
                        }
                        size="sm"
                      >
                        {c.status.replace('_', ' ')}
                      </Badge>
                      <Link
                        to={targetUrl}
                        className="text-xs font-semibold text-[#2d3f18] inline-flex items-center gap-1 hover:underline"
                      >
                        {actionLabel} <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#f6f7f5] text-[#646a63] font-medium border-b border-[#e4e6e2]">
                  <tr>
                    <th className="py-3.5 px-4">Case UID</th>
                    <th className="py-3.5 px-4">{t('cases_col_type')}</th>
                    <th className="py-3.5 px-4">{t('cases_col_person')}</th>
                    <th className="py-3.5 px-4">{t('cases_col_location')}</th>
                    <th className="py-3.5 px-4">Key Clue / Marks</th>
                    <th className="py-3.5 px-4">{t('cases_col_status')}</th>
                    <th className="py-3.5 px-4 text-right">{t('cases_col_actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4e6e2]">
                  {filtered.map((item) => {
                    const { case: c, attributes: a, report: r } = item;
                    const isOwnCase =
                      (c.created_by && (c.created_by === profile?.id || c.created_by === profile?.auth_user_id)) ||
                      (isFamily && (c.created_by === 'family-demo' || c.id === 'case-demo-1'));

                    const actionLabel = isOwnCase
                      ? 'My Case Status'
                      : canReview
                      ? t('cases_view_details')
                      : 'View Record';

                    const targetUrl = isOwnCase && isFamily ? `/cases/${c.id}/status` : `/cases/${c.id}`;

                    return (
                      <tr key={c.id} className="hover:bg-[#f6f7f5]/70 transition-colors">
                        <td className="py-4 px-4 font-mono font-semibold text-[#141814] tabular-nums">
                          <Link to={`/cases/${c.id}`} className="hover:underline hover:text-[#2d3f18]">
                            {c.case_uid}
                          </Link>
                        </td>
                        <td className="py-4 px-4">
                          <Badge variant={c.case_type === 'MISSING' ? 'critical' : 'verified'} size="sm">
                            {c.case_type}
                          </Badge>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-medium text-[#141814]">
                            {a.full_name || (c.case_type === 'FOUND' ? 'Unidentified Survivor' : 'Name Withheld')}
                          </div>
                          <div className="text-[11px] text-[#646a63] mt-0.5 tabular-nums">
                            {a.age || a.approximate_age ? `Age ${a.age || a.approximate_age}` : 'Age Unknown'} · {a.gender || 'Unknown'} · {a.blood_group || 'Blood ?'}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-[#3f453f] max-w-[200px] truncate">
                          {r.found_location || 'Not recorded'}
                        </td>
                        <td className="py-4 px-4 text-[#3f453f] max-w-[180px] truncate">
                          {a.identifying_clue || a.scars || '—'}
                        </td>
                        <td className="py-4 px-4">
                          <Badge
                            variant={
                              c.status === 'VERIFIED_MATCH'
                                ? 'verified'
                                : c.status === 'POSSIBLE_MATCH'
                                ? 'pending'
                                : 'shade'
                            }
                            size="sm"
                            icon={
                              c.status === 'VERIFIED_MATCH' ? (
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <Clock className="w-3 h-3" aria-hidden="true" />
                              )
                            }
                          >
                            {c.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-4 px-4 text-right">
                          <Link
                            to={targetUrl}
                            className="text-[#2d3f18] hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            {actionLabel} <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
