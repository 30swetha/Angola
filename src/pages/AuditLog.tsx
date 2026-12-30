import React, { useState, useEffect, useMemo } from 'react';
import { COPY } from '../copy/en';
import { AuditLogEntry, LoanApplication } from '../types';
import { getStoredAuditLogs, getStoredApplications } from '../lib/loans';
import { useSyncDatabase } from '../lib/syncClient';
import { PageHeader } from '../components/PageHeader';
import { SpotEmptyState } from '../components/Illustrations';
import {
  History,
  Search,
  ShieldCheck,
  FileCode,
  X,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { getRoleBadgeStyle, getRoleLabel, inferAuditActorRole } from '../lib/roleStyles';

export const AuditLog: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [apps, setApps] = useState<LoanApplication[]>([]);
  const [search, setSearch] = useState<string>('');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [inspectEntry, setInspectEntry] = useState<AuditLogEntry | null>(null);

  useEffect(() => {
    setLogs(getStoredAuditLogs());
    setApps(getStoredApplications());
  }, []);

  useSyncDatabase(() => {
    setLogs(getStoredAuditLogs());
    setApps(getStoredApplications());
  });

  const appMap = useMemo(() => {
    const map = new Map<string, number>();
    apps.forEach((a) => {
      if (a.applicationNo) {
        map.set(a.id, a.applicationNo);
      }
    });
    return map;
  }, [apps]);

  const formatEntityId = (_entity: string, entityId?: string | number | null) => {
    if (!entityId) return 'N/A';
    const appNo = appMap.get(String(entityId));
    if (appNo) {
      return `Application ID: ${appNo}`;
    }
    return String(entityId);
  };

  const formatActorName = (rawActor?: string) => {
    const base = (rawActor || '').trim();
    if (!base) return 'System / Batch';
    return base
      .replace(/Applicant Desk/gi, 'Front Desk')
      .replace(/\(Applicant\)/gi, '(Front Desk)')
      .replace(/^Applicant\s*/i, 'Front Desk ');
  };

  const filtered = logs.filter((log) => {
    if (!log) return false;
    const q = search.toLowerCase();
    const actor = (log.actor_name || log.actor || '').toLowerCase();
    const action = (log.action || '').toLowerCase();
    const rawEntityId = log.entity_id || (log as any).application_id || '';
    const entityId = String(rawEntityId).toLowerCase();
    const entity = log.entity || 'chatbot';
    const appNo = appMap.get(String(rawEntityId));
    const appNoStr = appNo ? String(appNo) : '';
    const matchesSearch = actor.includes(q) || action.includes(q) || entityId.includes(q) || appNoStr.includes(q);
    const matchesEntity = entityFilter === 'all' || entity === entityFilter;
    return matchesSearch && matchesEntity;
  });

  // Group timeline entries by formatted calendar date
  const groupedTimeline = useMemo(() => {
    const groups = new Map<string, AuditLogEntry[]>();
    for (const entry of filtered) {
      const rawDate = entry.at || (entry as any).timestamp;
      const d = rawDate ? new Date(rawDate) : new Date();
      const dateKey = Number.isNaN(d.getTime())
        ? 'Recent Events'
        : d.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
      const list = groups.get(dateKey) || [];
      list.push(entry);
      groups.set(dateKey, list);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const getEventStyle = (entry: AuditLogEntry) => {
    const actionStr = String(entry.action || '').toLowerCase();
    const entityStr = String(entry.entity || '').toLowerCase();
    if (actionStr.includes('approve')) {
      return { dot: '#15803D', badgeText: 'Approved', badgeBg: 'bg-green-soft text-green border-green/25' };
    }
    if (actionStr.includes('reject') || actionStr.includes('decline')) {
      return { dot: '#DC2626', badgeText: 'Declined', badgeBg: 'bg-red-soft text-red border-red/25' };
    }
    if (entityStr.includes('config') || actionStr.includes('scoring') || actionStr.includes('weight')) {
      return { dot: '#0369A1', badgeText: 'Config', badgeBg: 'bg-[#EEF3F8] text-[#0369A1] border-[#C9D6E6]' };
    }
    if (entityStr.includes('evaluation') || actionStr.includes('score')) {
      return { dot: '#0369A1', badgeText: 'Evaluation', badgeBg: 'bg-teal-soft text-teal border-teal/25' };
    }
    return { dot: '#F97316', badgeText: 'Activity', badgeBg: 'bg-orange-soft text-orange-900 border-orange-border' };
  };

  return (
    <div className="space-y-6 w-full min-w-0 max-w-full pb-10">
      <PageHeader
        title={COPY.nav.auditLog}
        helperText="Immutable chronological timeline capturing every evaluation, weight update, and approval decision."
        icon={History}
        badgeText={`${filtered.length} Events`}
      />

      {/* Compliance Banner */}
      <div className="card-warm p-4 bg-[#FFF8F3] border border-[#FFD7B5] text-[#111827] flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="text-xs space-y-1">
          <span className="font-bold text-[#111827] uppercase tracking-wider block">
            Regulatory Compliance &amp; Immutability Guarantee
          </span>
          <p className="text-[#374151] leading-relaxed">
            Every state transition (evaluation &rarr; equipment financing &rarr; committee decision &rarr; configuration change) is appended chronologically with full JSON payload inspection.
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="card-warm p-4 bg-[#FFFFFF] flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#4B5563] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by actor, action, or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-base pl-9 text-xs"
            />
          </div>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="input-base text-xs max-w-[190px]"
          >
            <option value="all">All Entities</option>
            <option value="evaluations">Evaluations</option>
            <option value="loan_applications">Loan Applications</option>
            <option value="approvals">Approvals</option>
            <option value="scoring_config">Scoring Config</option>
          </select>
        </div>

        <div className="text-xs text-[#374151] font-mono font-bold">
          Showing {filtered.length} of {logs.length} audit events
        </div>
      </div>

      {/* Vertical Grouped Timeline Card */}
      <div className="card-warm bg-[#FFFFFF] p-5 sm:p-7 space-y-6">
        {/* Category Color Legend */}
        <div className="flex flex-wrap items-center gap-5 pb-4 border-b border-[#FFE7D1] text-xs font-semibold text-[#111827]">
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-orange" /> Application / Activity
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-teal" /> Evaluation
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-green" /> Approval
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0369A1]" /> Config
          </span>
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red" /> Declined
          </span>
        </div>

        {groupedTimeline.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <SpotEmptyState />
            <div className="font-bold text-sm text-[#111827]">No audit log events recorded</div>
            <p className="text-xs text-[#374151]">Actions across evaluations, applications, and admin settings appear here chronologically.</p>
          </div>
        ) : (
          <div className="space-y-8">
            {groupedTimeline.map(([dateLabel, items]) => (
              <div key={dateLabel} className="space-y-3">
                {/* Date Section Header */}
                <div className="flex items-center gap-3 pb-1 border-b border-[#F2E6DA]">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal font-heading">
                    {dateLabel}
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-[#4B5563]">
                    ({items.length} event{items.length > 1 ? 's' : ''})
                  </span>
                </div>

                {/* Timeline Rows */}
                <div className="space-y-0">
                  {items.map((entry, idx) => {
                    const style = getEventStyle(entry);
                    const rawDate = entry.at || (entry as any).timestamp;
                    const d = rawDate ? new Date(rawDate) : new Date();
                    const timeStr = Number.isNaN(d.getTime())
                      ? '—'
                      : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                    const rawEntityId = entry.entity_id || (entry as any).application_id;
                    const isLast = idx === items.length - 1;

                    return (
                      <div
                        key={entry.id}
                        onClick={() => setInspectEntry(entry)}
                        className="group flex items-stretch gap-3 sm:gap-5 px-2 py-2.5 rounded-2xl hover:bg-[#FFF8F3] transition-colors cursor-pointer"
                      >
                        {/* Left Timestamp */}
                        <div className="w-20 sm:w-24 shrink-0 pt-0.5 font-mono text-xs font-bold text-[#111827]">
                          {timeStr}
                        </div>

                        {/* Vertical Connector Line & Colored Status Dot */}
                        <div className="flex flex-col items-center shrink-0 w-4">
                          <span
                            className="w-3 h-3 rounded-full mt-1 shrink-0 ring-4 ring-[#FFFFFF] group-hover:ring-[#FFF8F3] transition-all"
                            style={{ backgroundColor: style.dot }}
                          />
                          {!isLast && (
                            <span
                              className="w-0.5 flex-1 mt-1 rounded-full opacity-55"
                              style={{ backgroundColor: style.dot }}
                            />
                          )}
                        </div>

                        {/* Right Event Description + Status Pill */}
                        <div className="flex-1 min-w-0 flex flex-wrap items-start justify-between gap-2 pb-1">
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs sm:text-sm font-bold text-[#111827] truncate">
                              {entry.action || 'system_event'} &bull;{' '}
                              <span className="font-mono text-orange-btn">
                                {formatEntityId(entry.entity || 'chatbot', rawEntityId)}
                              </span>
                            </div>
                            <div className="text-xs text-[#374151] font-medium flex flex-wrap items-center gap-1.5">
                              <span>
                                Actor: <strong className="text-[#111827]">{formatActorName(entry.actor_name || entry.actor)}</strong>
                              </span>
                              {(() => {
                                const actorRole = inferAuditActorRole(entry.actor_name || entry.actor, (entry as any).role);
                                if (!actorRole) return null;
                                return (
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getRoleBadgeStyle(actorRole).pill}`}>
                                    {getRoleLabel(actorRole)}
                                  </span>
                                );
                              })()}
                              <span>
                                &bull; Entity: <span className="font-mono">{entry.entity || 'system'}</span>
                              </span>
                            </div>
                          </div>

                          <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${style.badgeBg}`}>
                            {style.badgeText}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inspection Modal */}
      <Modal
        isOpen={!!inspectEntry}
        onClose={() => setInspectEntry(null)}
        className="bg-[#FFFFFF] rounded-3xl max-w-2xl md:max-w-3xl w-full shadow-2xl border border-[#FFD7B5] p-6 sm:p-7 space-y-4 animate-in zoom-in-95 duration-150"
      >
        {inspectEntry && (
          <div>
            <div className="flex items-start justify-between border-b border-[#FFE7D1] pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-orange uppercase tracking-wider">
                  Audit Record #{inspectEntry.id}
                </span>
                <h3 className="text-base font-bold text-[#111827] mt-0.5">
                  Action: {inspectEntry.action}
                </h3>
              </div>
              <button
                onClick={() => setInspectEntry(null)}
                className="p-1.5 rounded-xl text-[#4B5563] hover:text-[#111827] hover:bg-[#FFF8F3]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs pt-3">
              <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#374151]">Timestamp:</span>
                  <span className="font-mono text-[#111827] font-semibold">
                    {new Date(inspectEntry.at || (inspectEntry as any).timestamp || Date.now()).toISOString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#374151]">Actor:</span>
                  <span className="font-bold text-[#111827]">{inspectEntry.actor_name || inspectEntry.actor || 'System'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#374151]">Entity / ID:</span>
                  <span className="font-mono text-[#111827] font-semibold">
                    {inspectEntry.entity || 'chatbot'} / {formatEntityId(inspectEntry.entity || 'chatbot', inspectEntry.entity_id || (inspectEntry as any).application_id)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="font-bold text-[#111827] flex items-center gap-1.5">
                  <FileCode className="w-3.5 h-3.5 text-orange-btn" />
                  Structured Details Payload:
                </span>
                <pre className="p-3.5 rounded-2xl bg-[#18202B] text-[#E6F4EE] font-mono text-[11px] overflow-x-auto max-h-56 leading-relaxed">
                  {typeof inspectEntry.details === 'object'
                    ? JSON.stringify(inspectEntry.details, null, 2)
                    : String(inspectEntry.details || 'No additional details recorded')}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-[#FFE7D1]">
              <button
                onClick={() => setInspectEntry(null)}
                className="btn-outline text-xs py-2 px-5"
              >
                Close Audit Inspection
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
