import { useEffect } from 'react';
import { LoanApplication, Evaluation, NotificationRecord, AuditLogEntry } from '../types';
import { getAuthHeaders, getAuthToken } from './authClient';

const STORAGE_KEY_APPLICATIONS = 'unitel_credit_applications_v2';
const STORAGE_KEY_APPROVALS = 'unitel_credit_approvals_v2';
const STORAGE_KEY_NOTIFICATIONS = 'unitel_credit_notifications_v2';
const STORAGE_KEY_AUDIT_LOG = 'unitel_credit_audit_log_v2';
const STORAGE_KEY_EVALUATIONS = 'unitel_credit_evaluations_v2';

const STORAGE_KEY_APPLICATIONS_ML = 'unitel_credit_applications_ml_v1';
const STORAGE_KEY_APPROVALS_ML = 'unitel_credit_approvals_ml_v1';
const STORAGE_KEY_NOTIFICATIONS_ML = 'unitel_credit_notifications_ml_v1';
const STORAGE_KEY_AUDIT_LOG_ML = 'unitel_credit_audit_log_ml_v1';
const STORAGE_KEY_EVALUATIONS_ML = 'unitel_credit_evaluations_ml_v1';

const STORAGE_KEY_FLAGS = 'unitel_credit_flags_v1';
const STORAGE_KEY_WEIGHTS = 'unitel_credit_weights_v1';
const STORAGE_KEY_VERSIONS = 'unitel_credit_versions_v1';
const STORAGE_KEY_EQUIPMENT = 'unitel_credit_equipment_v1';
const STORAGE_KEY_POINT_RULES = 'unitel_credit_point_rules_v2';
const STORAGE_KEY_SCORING_CONFIG = 'unitel_scoring_config_v3';

let eventSourceInstance: EventSource | null = null;
let isInitialized = false;

/**
 * Merge two lists by record id without losing locally created records
 */
function mergeById<T extends { id: any }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<any, T>();
  for (const item of existing) {
    if (item && item.id !== undefined) {
      map.set(item.id, item);
    }
  }
  for (const item of incoming) {
    if (item && item.id !== undefined) {
      const prev = map.get(item.id);
      if (prev) {
        map.set(item.id, { ...prev, ...item });
      } else {
        map.set(item.id, item);
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Determine the shared API base URL (empty = relative origin, works in both dev and preview/prod via /api/ml proxy).
 */
export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:8000';
  return '';
}

function getMlApiPrefix(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:8000';
  return '/api/ml';
}

/**
 * Non-destructively merge or authoritatively replace localStorage cache from server-scoped datasets
 */
function applySynchronizedState(data: any, replaceScoped: boolean = false) {
  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    if (data.allApps && Array.isArray(data.allApps)) {
      const merged = replaceScoped
        ? data.allApps
        : mergeById(
            JSON.parse(localStorage.getItem(STORAGE_KEY_APPLICATIONS) || '[]'),
            data.allApps
          );
      localStorage.setItem(STORAGE_KEY_APPLICATIONS, JSON.stringify(merged));
      localStorage.setItem(STORAGE_KEY_APPLICATIONS_ML, JSON.stringify(merged));
    }
    if (data.allApprovals && Array.isArray(data.allApprovals)) {
      const merged = replaceScoped
        ? data.allApprovals
        : mergeById(
            JSON.parse(localStorage.getItem(STORAGE_KEY_APPROVALS) || '[]'),
            data.allApprovals
          );
      localStorage.setItem(STORAGE_KEY_APPROVALS, JSON.stringify(merged));
      localStorage.setItem(STORAGE_KEY_APPROVALS_ML, JSON.stringify(merged));
    }
    if (data.allEvaluations && Array.isArray(data.allEvaluations)) {
      const merged = replaceScoped
        ? data.allEvaluations
        : mergeById(
            JSON.parse(localStorage.getItem(STORAGE_KEY_EVALUATIONS) || '[]'),
            data.allEvaluations
          );
      localStorage.setItem(STORAGE_KEY_EVALUATIONS, JSON.stringify(merged));
      localStorage.setItem(STORAGE_KEY_EVALUATIONS_ML, JSON.stringify(merged));
    }
    if (data.allNotifications && Array.isArray(data.allNotifications)) {
      const merged = replaceScoped
        ? data.allNotifications
        : mergeById(
            JSON.parse(localStorage.getItem(STORAGE_KEY_NOTIFICATIONS) || '[]'),
            data.allNotifications
          );
      localStorage.setItem(STORAGE_KEY_NOTIFICATIONS, JSON.stringify(merged));
      localStorage.setItem(STORAGE_KEY_NOTIFICATIONS_ML, JSON.stringify(merged));
    }
    if (data.allAuditLogs && Array.isArray(data.allAuditLogs)) {
      const merged = replaceScoped
        ? data.allAuditLogs
        : mergeById(
            JSON.parse(localStorage.getItem(STORAGE_KEY_AUDIT_LOG) || '[]'),
            data.allAuditLogs
          );
      localStorage.setItem(STORAGE_KEY_AUDIT_LOG, JSON.stringify(merged));
      localStorage.setItem(STORAGE_KEY_AUDIT_LOG_ML, JSON.stringify(merged));
    }

    window.dispatchEvent(new CustomEvent('unitel-db-updated', { detail: data }));
  } catch (err) {
    console.warn('[SyncClient] Error applying sync state:', err);
  }
}

export function resetSyncClient(): void {
  if (eventSourceInstance) {
    eventSourceInstance.close();
    eventSourceInstance = null;
  }
  isInitialized = false;
  if (typeof window !== 'undefined' && window.localStorage) {
    for (const k of [
      STORAGE_KEY_APPLICATIONS,
      STORAGE_KEY_APPROVALS,
      STORAGE_KEY_NOTIFICATIONS,
      STORAGE_KEY_AUDIT_LOG,
      STORAGE_KEY_EVALUATIONS,
      STORAGE_KEY_APPLICATIONS_ML,
      STORAGE_KEY_APPROVALS_ML,
      STORAGE_KEY_NOTIFICATIONS_ML,
      STORAGE_KEY_AUDIT_LOG_ML,
      STORAGE_KEY_EVALUATIONS_ML,
    ]) {
      window.localStorage.removeItem(k);
    }
  }
}

/**
 * Initialize FastAPI + PostgreSQL hydration and SSE live listener
 */
export function initSyncClient(): void {
  if (typeof window === 'undefined' || isInitialized) return;
  const token = getAuthToken();
  if (!token) return;
  isInitialized = true;

  const prefix = getMlApiPrefix();

  // 1. Authoritative server-scoped hydration from local PostgreSQL via FastAPI
  fetch(`${prefix}/db/all`, {
    headers: { ...getAuthHeaders() },
  })
    .then((res) => {
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        return res.json();
      }
      throw new Error(`DB fetch returned ${res.status}`);
    })
    .then((db) => {
      applySynchronizedState(
        {
          allApps: db.applications,
          allApprovals: db.approvals,
          allEvaluations: db.evaluations,
          allNotifications: db.notifications,
          allAuditLogs: db.auditLogs,
        },
        true
      );
    })
    .catch((err) => {
      console.warn('[SyncClient] PostgreSQL hydration notice:', err?.message || err);
    });

  // 2. Hydrate server-side scoring config and equipment catalog from Postgres
  fetch(`${prefix}/config`, {
    headers: { ...getAuthHeaders() },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const cfg = data?.config;
      if (!cfg || typeof window === 'undefined' || !window.localStorage) return;
      if (cfg.feature_flags) localStorage.setItem(STORAGE_KEY_FLAGS, JSON.stringify(cfg.feature_flags));
      if (cfg.weights) localStorage.setItem(STORAGE_KEY_WEIGHTS, JSON.stringify(cfg.weights));
      if (cfg.config_versions) localStorage.setItem(STORAGE_KEY_VERSIONS, JSON.stringify(cfg.config_versions));
      if (cfg.point_rules) localStorage.setItem(STORAGE_KEY_POINT_RULES, JSON.stringify(cfg.point_rules));
      if (cfg.scoring_config) localStorage.setItem(STORAGE_KEY_SCORING_CONFIG, JSON.stringify(cfg.scoring_config));
      window.dispatchEvent(new CustomEvent('unitel-db-updated', { detail: { config: cfg } }));
    })
    .catch(() => {});

  fetch(`${prefix}/equipment`, {
    headers: { ...getAuthHeaders() },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (Array.isArray(data?.items) && data.items.length > 0 && typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_KEY_EQUIPMENT, JSON.stringify(data.items));
        window.dispatchEvent(new CustomEvent('unitel-db-updated', { detail: { equipment: data.items } }));
      }
    })
    .catch(() => {});

  // 3. Connect to FastAPI Server-Sent Events (SSE) stream for live multi-session updates
  const connectSSE = () => {
    try {
      if (eventSourceInstance) {
        eventSourceInstance.close();
      }

      const activeToken = getAuthToken();
      if (!activeToken) return;
      eventSourceInstance = new EventSource(
        `${prefix}/db/events?token=${encodeURIComponent(activeToken)}`
      );

      eventSourceInstance.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'CONNECTED') {
            return;
          }
          applySynchronizedState(data, true);
        } catch (err) {
          console.warn('[SyncClient] SSE parse error:', err);
        }
      };

      eventSourceInstance.onerror = () => {
        if (eventSourceInstance) {
          eventSourceInstance.close();
          eventSourceInstance = null;
        }
        setTimeout(connectSSE, 5000);
      };
    } catch (err) {
      console.warn('[SyncClient] EventSource init error:', err);
    }
  };

  connectSSE();
}

/**
 * React hook to listen for real-time PostgreSQL updates across browser sessions
 */
export function useSyncDatabase(onUpdate: () => void): void {
  useEffect(() => {
    initSyncClient();

    const handler = () => {
      onUpdate();
    };

    window.addEventListener('unitel-db-updated', handler);
    return () => {
      window.removeEventListener('unitel-db-updated', handler);
    };
  }, [onUpdate]);
}

/**
 * Asynchronous sync API calling FastAPI PostgreSQL endpoints
 */
export const syncApi = {
  async createApplication(app: LoanApplication): Promise<void> {
    try {
      await fetch(`${getMlApiPrefix()}/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(app),
      });
    } catch (err) {
      console.warn('[SyncApi] createApplication dispatch note:', err);
    }
  },

  async updateApplication(id: string, updates: Partial<LoanApplication>): Promise<void> {
    try {
      await fetch(`${getMlApiPrefix()}/applications/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(updates),
      });
    } catch (err) {
      console.warn('[SyncApi] updateApplication dispatch note:', err);
    }
  },

  async submitDecision(params: {
    applicationId: string;
    decision: 'approved' | 'rejected';
    reason: string;
    approverName?: string;
    applicantEmail?: string;
  }): Promise<void> {
    try {
      await fetch(`${getMlApiPrefix()}/decisions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(params),
      });
    } catch (err) {
      console.warn('[SyncApi] submitDecision dispatch note:', err);
    }
  },

  async saveEvaluation(evaluation: Evaluation): Promise<void> {
    try {
      await fetch(`${getMlApiPrefix()}/evaluations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(evaluation),
      });
    } catch (err) {
      console.warn('[SyncApi] saveEvaluation dispatch note:', err);
    }
  },

  async addNotification(notif: NotificationRecord): Promise<void> {
    try {
      await fetch(`${getMlApiPrefix()}/notifications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(notif),
      });
    } catch (err) {
      console.warn('[SyncApi] addNotification dispatch note:', err);
    }
  },

  async addAuditLog(entry: AuditLogEntry): Promise<void> {
    try {
      await fetch(`${getMlApiPrefix()}/audit-log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(entry),
      });
    } catch (err) {
      console.warn('[SyncApi] addAuditLog dispatch note:', err);
    }
  },

  async saveConfigKey(configKey: string, value: unknown): Promise<void> {
    try {
      if (typeof window === 'undefined' || !getAuthToken()) return;
      await fetch(`${getMlApiPrefix()}/config/${encodeURIComponent(configKey)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ value }),
      });
    } catch (err) {
      console.warn('[SyncApi] saveConfigKey dispatch note:', err);
    }
  },

  async upsertEquipmentItem(item: Record<string, unknown>): Promise<void> {
    try {
      if (typeof window === 'undefined' || !getAuthToken()) return;
      await fetch(`${getMlApiPrefix()}/equipment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(item),
      });
    } catch (err) {
      console.warn('[SyncApi] upsertEquipmentItem dispatch note:', err);
    }
  },

  async deleteEquipmentItem(id: string): Promise<void> {
    try {
      if (typeof window === 'undefined' || !getAuthToken()) return;
      await fetch(`${getMlApiPrefix()}/equipment/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { ...getAuthHeaders() },
      });
    } catch (err) {
      console.warn('[SyncApi] deleteEquipmentItem dispatch note:', err);
    }
  },
};
