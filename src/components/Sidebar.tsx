import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Layers,
  GitBranch,
  UserPlus,
  FileSpreadsheet,
  CheckCircle2,
  Bell,
  History,
  Settings,
  Database,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { COPY } from '../copy/en';
import { UnitelLogo } from './UnitelLogo';

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
  adminOnly?: boolean;
  badge?: string;
}

interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isGlass?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const { role } = useAuth();

  const isFrontDesk = role === 'front_desk';
  const landingTarget = isFrontDesk ? '/front-desk/apply' : '/approver/dashboard';

  const applicantNav: NavItem[] = [
    { to: '/front-desk/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/front-desk/apply', label: COPY.nav.newApplication, icon: UserPlus },
    { to: '/front-desk/applications', label: COPY.nav.myApplications, icon: FileSpreadsheet },
    { to: '/front-desk/notifications', label: COPY.nav.notifications, icon: Bell },
  ];

  const approverNav: NavItem[] = [
    { to: '/approver/dashboard', label: COPY.nav.dashboard, icon: LayoutDashboard },
    { to: '/approver/portfolio', label: COPY.nav.portfolio, icon: Users },
    { to: '/approver/how-it-works', label: COPY.nav.flow, icon: GitBranch },
    { to: '/approver/queue', label: COPY.nav.queue, icon: CheckCircle2 },
    { to: '/instant-check', label: COPY.nav.instantCheck, icon: UserPlus },
    { to: '/approver/notifications', label: COPY.nav.notifications, icon: Bell },
    { to: '/approver/audit-log', label: COPY.nav.auditLog, icon: History },
    // Admin only tabs
    { to: '/admin/users', label: 'User Accounts', icon: Users, adminOnly: true },
    { to: '/admin/points-panel', label: COPY.nav.pointsPanel, icon: Settings, adminOnly: true },
    { to: '/admin/segments', label: COPY.nav.segments, icon: Layers, adminOnly: true },
    { to: '/admin/data-sources', label: COPY.nav.dataSources, icon: Database, adminOnly: true },
    { to: '/admin/settings', label: COPY.nav.settings, icon: Settings, adminOnly: true },
  ];

  const currentNav = isFrontDesk
    ? applicantNav
    : approverNav.filter((item) => !item.adminOnly || role === 'admin');

  return (
    <aside
      className={`sticky top-0 h-screen max-h-screen self-start flex flex-col justify-between shrink-0 shadow-xs z-20 transition-all duration-300 ease-in-out sidebar-clean bg-white border-r border-orange-border/80 text-slate-800 ${isCollapsed ? 'w-20' : 'w-64'
        }`}
    >
      {/* Top Header & Navigation Area */}
      <div className="flex flex-col flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        {/* Brand Header linking to Landing Page */}
        <Link
          to={landingTarget}
          title="Return to UNITEL Home"
          className={`h-16 shrink-0 flex items-center border-b border-white/25 hover:bg-white/10 transition-colors cursor-pointer group ${
            isCollapsed ? 'px-3 justify-center' : 'px-5 justify-start'
          }`}
        >
          <UnitelLogo size="md" onDark showText={!isCollapsed} subtitle="Equipment Financing" />
        </Link>

        {/* Navigation list */}
        <nav className="p-3 space-y-1" aria-label="Main Navigation">
          {currentNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group relative flex items-center rounded-full text-xs font-bold nav-pill-float ${
                    isCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-2.5'
                  } ${
                    isActive
                      ? 'bg-white text-[#B93A06] font-black shadow-md'
                      : 'text-[#111827] hover:text-[#B93A06] hover:bg-white/60'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive
                          ? 'text-[#B93A06] stroke-[2.5]'
                          : 'text-[#4B5563] group-hover:text-[#B93A06]'
                      }`}
                    />
                    {!isCollapsed && (
                      <>
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`ml-auto text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              isActive ? 'bg-orange-btn text-white' : 'bg-white/85 text-[#B93A06]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Actions: Collapse toggle */}
      <div className="shrink-0 p-3 border-t border-[#FFD7B5] bg-[#FFF8F3]/85 backdrop-blur-sm">
        {onToggleCollapse && (
          <div>
            {isCollapsed ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="w-10 h-10 rounded-full flex items-center justify-center mx-auto transition-all border shadow-2xs group cursor-pointer bg-white hover:bg-orange-btn text-[#B93A06] hover:text-white border-[#FFD7B5]"
                title="Expand Navigation Sidebar"
                aria-label="Expand Navigation Sidebar"
              >
                <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="w-full flex items-center px-3.5 py-2 rounded-full text-xs font-semibold transition-all border group cursor-pointer bg-white/90 hover:bg-[#FFE7D1] text-[#111827] hover:text-[#B93A06] border-[#FFD7B5]"
                title="Collapse Sidebar"
                aria-label="Collapse Sidebar"
              >
                <span className="flex items-center gap-2">
                  <ChevronLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 text-[#B93A06]" />
                  <span>Collapse Sidebar</span>
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
