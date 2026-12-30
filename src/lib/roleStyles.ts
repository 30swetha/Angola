import { AppRole } from '../types';

export const ROLE_LABELS: Record<AppRole, string> = {
  front_desk: 'Front Desk',
  approver: 'Approver',
  admin: 'Admin',
};

export const ROLE_BADGE_STYLES: Record<
  AppRole,
  { pill: string; avatar: string; dot: string }
> = {
  front_desk: {
    pill: 'bg-orange/15 text-orange-btn border border-orange/30',
    avatar: 'bg-orange',
    dot: 'bg-orange',
  },
  approver: {
    pill: 'bg-[#EEF8F5] text-[#176853] border border-[#B6E2D5]',
    avatar: 'bg-[#176853]',
    dot: 'bg-[#176853]',
  },
  admin: {
    pill: 'bg-purple-100 text-purple-800 border border-purple-200',
    avatar: 'bg-purple-600',
    dot: 'bg-purple-600',
  },
};

export function getRoleLabel(role?: AppRole | string | null): string {
  if (!role) return 'Front Desk';
  return ROLE_LABELS[role as AppRole] || String(role).replace(/_/g, ' ');
}

export function getRoleBadgeStyle(role?: AppRole | string | null) {
  if (!role || !(role in ROLE_BADGE_STYLES)) {
    return ROLE_BADGE_STYLES.front_desk;
  }
  return ROLE_BADGE_STYLES[role as AppRole];
}

/**
 * Infer staff role for audit log actor attribution so role badge colors stay uniform across UI.
 */
export function inferAuditActorRole(
  actorName?: string | null,
  explicitRole?: string | null
): AppRole | null {
  const r = (explicitRole || '').toLowerCase();
  if (r === 'admin' || r === 'front_desk' || r === 'approver') return r as AppRole;
  const name = (actorName || '').toLowerCase();
  if (!name) return null;
  if (name.includes('admin') || name.includes('carlos')) return 'admin';
  if (name.includes('approver') || name.includes('committee') || name.includes('maria')) return 'approver';
  if (name.includes('front desk') || name.includes('applicant') || name.includes('agent') || name.includes('tomas')) {
    return 'front_desk';
  }
  return null;
}
