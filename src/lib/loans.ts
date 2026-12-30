import {
  LoanApplication,
  Approval,
  NotificationRecord,
  AuditLogEntry,
} from '../types';
import {
  dispatchTransactionalEmail,
  generateLoanEmailHtml,
} from './emailService';
import { syncApi } from './syncClient';

const STORAGE_KEY_APPLICATIONS = 'unitel_credit_applications_ml_v1';
const STORAGE_KEY_APPROVALS = 'unitel_credit_approvals_ml_v1';
const STORAGE_KEY_NOTIFICATIONS = 'unitel_credit_notifications_ml_v1';
const STORAGE_KEY_AUDIT_LOG = 'unitel_credit_audit_log_ml_v1';
export const STORAGE_KEY_ACTIVE_DRAFT = 'unitel_credit_active_draft_ml_v1';

export function getNextApplicationNo(applications: { applicationNo?: number }[] = []): number {
  let highest = 10000;
  for (const app of applications) {
    const num = Number(app.applicationNo);
    if (!Number.isNaN(num) && num >= 10001 && num <= 99999) {
      if (num > highest) {
        highest = num;
      }
    }
  }
  return highest + 1;
}

export interface ApplicationDraft {
  id: string;
  step: number;
  activeBlock: string;
  customer: {
    fullName: string;
    phone: string;
    nationalId: string;
    dob: string;
    simActivationDate: string;
    email: string;
  };
  selectedSegment: string;
  walletAvailable: boolean;
  parameterInputs: Record<string, any>;
  assets: {
    house: 'yes' | 'no' | 'skip';
    land_title: 'yes' | 'no' | 'skip';
    two_wheeler: 'yes' | 'no' | 'skip';
    car: 'yes' | 'no' | 'skip';
  };
  incomeBandCode: number;
  statedIncomeKz?: number;
  selectedEquipmentId: string;
  termMonths: number;
  rechargeView: string;
  updatedAt: string;
  deleted_at?: string | null;
}

export function getActiveDraft(): ApplicationDraft | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_DRAFT);
    if (!raw) return null;
    const parsed: ApplicationDraft = JSON.parse(raw);
    if (parsed.deleted_at) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveDraft(draft: ApplicationDraft): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    localStorage.setItem(STORAGE_KEY_ACTIVE_DRAFT, JSON.stringify(draft));
  } catch (err) {
    console.warn('Failed to save active draft', err);
  }
}

export function clearActiveDraft(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    localStorage.removeItem(STORAGE_KEY_ACTIVE_DRAFT);
  } catch {}
}

export function softDeleteApplication(id: string, _actor?: string): void {
  try {
    const current = getStoredApplications(true);
    const idx = current.findIndex((a) => a.id === id);
    if (idx >= 0) {
      const deletedAt = new Date().toISOString();
      current[idx].deleted_at = deletedAt;
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_KEY_APPLICATIONS, JSON.stringify(current));
      }
      syncApi.updateApplication(id, { deleted_at: deletedAt });
    }
  } catch (err) {
    console.warn('Failed to soft delete application', err);
  }
}

export function getStoredApplications(includeDeleted: boolean = false): LoanApplication[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    const raw = localStorage.getItem(STORAGE_KEY_APPLICATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return includeDeleted ? parsed : parsed.filter((a) => !a.deleted_at);
  } catch {
    return [];
  }
}

export function saveApplication(app: LoanApplication, analystEmail: string = ''): void {
  const current = getStoredApplications(true);
  if (!app.applicationNo || app.applicationNo < 10001) {
    app.applicationNo = getNextApplicationNo(current);
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const rawUser = localStorage.getItem('unitel_auth_user');
      if (rawUser) {
        const authUser = JSON.parse(rawUser);
        const uid = authUser?.user_id || authUser?.id;
        if (uid) {
          app.submitted_by = uid;
          (app as any).submitted_by_user_id = uid;
          if (authUser?.username) {
            (app as any).submitted_by_username = authUser.username;
          }
        }
      }
    } catch {
      // ignore storage error
    }
  }
  current.unshift(app);
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.setItem(STORAGE_KEY_APPLICATIONS, JSON.stringify(current));
  }

  syncApi.createApplication(app);

  const recipient =
    analystEmail && analystEmail.includes('@')
      ? analystEmail
      : app.evaluation?.customer?.email || '';

  const appLabel = app.applicationNo ? `Application ID: ${app.applicationNo}` : `Application ID: ${app.id}`;

  if (recipient) {
    const emailHtml = generateLoanEmailHtml({
      kind: 'submission_notice',
      customerName: app.evaluation?.customer?.full_name || 'Subscriber',
      applicationId: app.applicationNo ? String(app.applicationNo) : app.id,
      equipmentName: app.equipment?.name || 'Equipment',
      priceKz: app.price_kz,
      monthlyEmiKz: app.monthly_emi_kz,
      termMonths: app.term_months,
      score: app.evaluation?.results?.score,
      scoreBand: app.evaluation?.results?.band_label,
      actorName: recipient,
    });

    dispatchTransactionalEmail({
      to: recipient,
      subject: `New Credit Application Submitted (${appLabel})`,
      html: emailHtml,
      kind: 'submission_notice',
      applicationId: app.applicationNo ? String(app.applicationNo) : app.id,
    }).then((res) => {
      addNotification({
        id: `notif-${Date.now()}`,
        application_id: app.id,
        to_email: recipient,
        kind: 'submission_notice',
        subject: `New Credit Application Submitted (${appLabel})`,
        body: `Application for ${app.equipment?.name || 'Equipment'} (${app.price_kz.toLocaleString()} Kz) submitted.`,
        html_body: emailHtml,
        status:
          (res.mode === 'live_gmail' || res.mode === 'live_resend' || res.mode === 'live_brevo') && res.success
            ? 'sent'
            : 'logged',
        created_at: new Date().toISOString(),
      });
    });
  }

  addAuditLogEntry({
    id: Date.now(),
    at: new Date().toISOString(),
    actor_name: 'Front Desk',
    action: 'submit_loan_application',
    entity: 'loan_applications',
    entity_id: app.id,
    details: {
      equipment: app.equipment?.name,
      price_kz: app.price_kz,
      term_months: app.term_months,
      monthly_emi_kz: app.monthly_emi_kz,
    },
  });
}

export function updateApplicationStatus(id: string, status: LoanApplication['status'], extra?: Partial<LoanApplication>): void {
  const current = getStoredApplications(true);
  const index = current.findIndex((a) => a.id === id);
  if (index >= 0) {
    current[index] = { ...current[index], status, ...extra };
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(STORAGE_KEY_APPLICATIONS, JSON.stringify(current));
    }
    syncApi.updateApplication(id, { status, ...extra });
  }
}

export function getStoredApprovals(): Approval[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = localStorage.getItem(STORAGE_KEY_APPROVALS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function processApprovalDecision(
  applicationId: string,
  decision: 'approved' | 'rejected',
  reason: string,
  approverName: string = 'Approver',
  applicantEmail: string = ''
): void {
  const apps = getStoredApplications();
  const appIndex = apps.findIndex((a) => a.id === applicationId);
  if (appIndex >= 0) {
    apps[appIndex].status = decision;
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(STORAGE_KEY_APPLICATIONS, JSON.stringify(apps));
    }
  }

  const approvals = getStoredApprovals();
  const newApproval: Approval = {
    id: `appr-${Date.now()}`,
    application_id: applicationId,
    approver_id: 'approver',
    decision,
    reason,
    decided_at: new Date().toISOString(),
  };
  approvals.unshift(newApproval);
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.setItem(STORAGE_KEY_APPROVALS, JSON.stringify(approvals));
  }

  syncApi.submitDecision({
    applicationId,
    decision,
    reason,
    approverName,
    applicantEmail,
  });

  const targetApp = apps[appIndex];
  const appLabel = targetApp?.applicationNo ? `Application ID: ${targetApp.applicationNo}` : `Application ID: ${applicationId}`;
  const recipient = applicantEmail && applicantEmail.includes('@') ? applicantEmail : targetApp?.evaluation?.customer?.email || '';

  if (recipient) {
    const emailHtml = generateLoanEmailHtml({
      kind: decision === 'approved' ? 'approval_notice' : 'rejection_notice',
      customerName: targetApp?.evaluation?.customer?.full_name || 'Subscriber',
      applicationId: targetApp?.applicationNo ? String(targetApp.applicationNo) : applicationId,
      equipmentName: targetApp?.equipment?.name || 'Equipment',
      priceKz: targetApp?.price_kz || 0,
      monthlyEmiKz: targetApp?.monthly_emi_kz,
      termMonths: targetApp?.term_months,
      score: targetApp?.evaluation?.results?.score,
      scoreBand: targetApp?.evaluation?.results?.band_label,
      reason,
      actorName: approverName,
    });

    dispatchTransactionalEmail({
      to: recipient,
      subject: `Application ${decision.toUpperCase()}: ${appLabel}`,
      html: emailHtml,
      kind: decision === 'approved' ? 'approval_notice' : 'rejection_notice',
      applicationId: targetApp?.applicationNo ? String(targetApp.applicationNo) : applicationId,
    }).then((res) => {
      addNotification({
        id: `notif-${Date.now()}`,
        application_id: applicationId,
        to_email: recipient,
        kind: decision === 'approved' ? 'approval_notice' : 'rejection_notice',
        subject: `Application ${decision.toUpperCase()}: ${appLabel}`,
        body: `Loan application has been ${decision} by ${approverName}. Note: ${reason}`,
        html_body: emailHtml,
        status:
          (res.mode === 'live_gmail' || res.mode === 'live_resend' || res.mode === 'live_brevo') && res.success
            ? 'sent'
            : 'logged',
        created_at: new Date().toISOString(),
      });
    });
  }

  addAuditLogEntry({
    id: Date.now(),
    at: new Date().toISOString(),
    actor_name: approverName,
    action: `decision_${decision}`,
    entity: 'approvals',
    entity_id: newApproval.id,
    details: { application_id: applicationId, decision, reason },
  });
}

export function getStoredNotifications(): NotificationRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addNotification(record: NotificationRecord): void {
  try {
    const current = getStoredNotifications();
    current.unshift(record);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(STORAGE_KEY_NOTIFICATIONS, JSON.stringify(current));
    }
    syncApi.addNotification(record);
  } catch (err) {
    console.warn('Failed to save notification', err);
  }
}

export function getStoredAuditLogs(): AuditLogEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = localStorage.getItem(STORAGE_KEY_AUDIT_LOG);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addAuditLogEntry(entry: AuditLogEntry): void {
  try {
    const current = getStoredAuditLogs();
    current.unshift(entry);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(STORAGE_KEY_AUDIT_LOG, JSON.stringify(current));
    }
    syncApi.addAuditLog(entry);
  } catch (err) {
    console.warn('Failed to save audit log', err);
  }
}
