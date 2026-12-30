import React, { useState, useEffect, useRef } from 'react';
import { useLocation, Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Menu,
  X,
  ChevronDown,
  LayoutDashboard,
  Users,
  UserPlus,
  FileSpreadsheet,
  Bell,
  CheckCircle2,
  History,
  Settings,
  Layers,
  GitBranch,
  Database,
  LogOut,
  Search,
} from 'lucide-react';
import { getDefaultHomeForRole } from '../pages/Login';
import { UnitelLogo } from './UnitelLogo';
import { getRoleLabel } from '../lib/roleStyles';

export interface TopbarProps {
  isGlass?: boolean;
}

interface NavItem {
  to: string;
  matchPrefixes?: string[];
  label: string;
  icon?: React.ElementType;
}

export const Topbar: React.FC<TopbarProps> = () => {
  const { role, currentUser, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'more' | 'admin' | null>(null);
  const navRef = useRef<HTMLElement>(null);

  const pathname = location.pathname;
  const landingTarget = role ? getDefaultHomeForRole(role) : '/login';

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
        setOpenDropdown(null);
      }
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  const frontDeskTabs: NavItem[] = [
    { to: '/front-desk/apply', matchPrefixes: ['/front-desk/apply', '/applicant/new', '/new-evaluation'], label: 'New Application', icon: UserPlus },
    { to: '/instant-check', matchPrefixes: ['/instant-check', '/approver/instant-check', '/front-desk/instant-check'], label: 'Instant Credit Check', icon: Search },
    { to: '/front-desk/applications', matchPrefixes: ['/front-desk/applications', '/applicant/applications'], label: 'My Applications', icon: FileSpreadsheet },
    { to: '/front-desk/notifications', matchPrefixes: ['/front-desk/notifications', '/applicant/notifications'], label: 'Notifications', icon: Bell },
  ];

  // Primary Approver tabs kept concise so labels never clip at 1024px/1280px/1440px
  const approverPrimaryTabs: NavItem[] = [
    { to: '/approver/dashboard', matchPrefixes: ['/approver/dashboard', '/dashboard'], label: 'Dashboard', icon: LayoutDashboard },
    { to: '/approver/portfolio', matchPrefixes: ['/approver/portfolio', '/portfolio'], label: 'Portfolio', icon: Users },
    { to: '/approver/queue', matchPrefixes: ['/approver/queue', '/approvals', '/queue'], label: 'Queue', icon: CheckCircle2 },
    { to: '/instant-check', matchPrefixes: ['/instant-check', '/approver/instant-check'], label: 'Credit Check', icon: Search },
    { to: '/approver/how-it-works', matchPrefixes: ['/approver/how-it-works', '/approver/flow', '/flow', '/how-it-works'], label: 'ML Flow', icon: GitBranch },
  ];

  const approverMoreTabs: NavItem[] = [
    { to: '/front-desk/apply', matchPrefixes: ['/front-desk/apply', '/applicant/new', '/new-evaluation'], label: 'New Application', icon: UserPlus },
    { to: '/front-desk/applications', matchPrefixes: ['/front-desk/applications', '/applicant/applications'], label: 'Submitted Applications', icon: FileSpreadsheet },
    { to: '/approver/audit-log', matchPrefixes: ['/approver/audit-log', '/audit-log'], label: 'Audit Log', icon: History },
    { to: '/approver/notifications', matchPrefixes: ['/approver/notifications', '/notifications'], label: 'Notifications', icon: Bell },
  ];

  const adminMenuTabs: NavItem[] = [
    { to: '/admin/users', matchPrefixes: ['/admin/users', '/approver/users'], label: 'User Accounts', icon: Users },
    { to: '/admin/points-panel', matchPrefixes: ['/admin/points-panel', '/approver/points-panel'], label: 'Points Panel', icon: Settings },
    { to: '/admin/segments', matchPrefixes: ['/admin/segments', '/approver/segments', '/segments'], label: 'Segments', icon: Layers },
    { to: '/admin/data-sources', matchPrefixes: ['/admin/data-sources', '/approver/data-sources'], label: 'Data Sources', icon: Database },
    { to: '/admin/settings', matchPrefixes: ['/admin/settings', '/approver/settings', '/admin', '/settings'], label: 'Admin Settings', icon: Settings },
  ];

  const isCurrentTabActive = (tab: NavItem) => {
    if (pathname === tab.to) return true;
    if (tab.matchPrefixes) {
      return tab.matchPrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
    }
    return pathname.startsWith(tab.to);
  };

  const isMoreActive = approverMoreTabs.some(isCurrentTabActive);
  const isAdminMenuActive = adminMenuTabs.some(isCurrentTabActive);

  const mobileTabs: NavItem[] =
    role === 'admin'
      ? [...approverPrimaryTabs, ...approverMoreTabs, ...adminMenuTabs]
      : role === 'approver'
        ? [...approverPrimaryTabs, ...approverMoreTabs]
        : frontDeskTabs;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-50 w-full relative overflow-visible">
      {/* Main dark-to-bright orange gradient shell with flowing silk waves */}
      <div className="relative header-wave-shell overflow-hidden">
        {/* Decorative flowing wave ribbons inside the header */}
        <svg
          viewBox="0 0 1440 110"
          fill="none"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="hdrSilk1" x1="0" y1="0" x2="1440" y2="90" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#8F2A03" stopOpacity="0.45" />
              <stop offset="48%" stopColor="#EA580C" stopOpacity="0.28" />
              <stop offset="78%" stopColor="#FB923C" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#FDBA74" stopOpacity="0.4" />
            </linearGradient>
            <linearGradient id="hdrSilk2" x1="560" y1="100" x2="1320" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EA580C" stopOpacity="0" />
              <stop offset="45%" stopColor="#FDBA74" stopOpacity="0.42" />
              <stop offset="72%" stopColor="#FEF3C7" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#FB923C" stopOpacity="0.25" />
            </linearGradient>
          </defs>
          {/* Soft dark left contour wave */}
          <path
            d="M0 0 H1440 V46 C1260 92, 1020 26, 760 72 C520 112, 240 44, 0 88 Z"
            fill="url(#hdrSilk1)"
            opacity="0.45"
          />
          {/* Glowing amber-orange ribbon sweeping upward right (matching screenshot) */}
          <path
            d="M520 110 C720 105, 920 55, 1140 16 C1260 -4, 1360 -2, 1440 14 L1440 62 C1330 28, 1210 22, 1070 46 C880 78, 700 108, 520 110 Z"
            fill="url(#hdrSilk2)"
          />
          {/* Delicate thin glowing wave accent line */}
          <path
            d="M680 98 C880 72, 1090 12, 1440 34"
            stroke="rgba(255,247,237,0.42)"
            strokeWidth="1.5"
          />
        </svg>

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 h-[72px] min-w-0">
          {/* 1. Left: White logo box + UNITEL text + subtle vertical divider */}
          <div className="flex items-center gap-4 shrink-0">
            <Link
              to={landingTarget}
              title="Return to workspace home"
              className="flex items-center group cursor-pointer py-1 transition-transform hover:-translate-y-0.5"
            >
              <UnitelLogo
                size="md"
                onDark
                subtitle={
                  role === 'front_desk'
                    ? 'Front Desk Portal'
                    : role === 'approver'
                    ? 'Approver Portal'
                    : 'Admin Control'
                }
              />
            </Link>
            <div className="hidden lg:block h-7 w-px bg-white/25" aria-hidden="true" />
          </div>

          {/* 2. Centre: Clean white nav items, active item as solid white pill */}
          <nav
            ref={navRef}
            className="hidden lg:flex items-center justify-center gap-1 xl:gap-2 flex-1 min-w-0 mx-1 xl:mx-3 relative h-full"
            aria-label="Portal Navigation"
          >
            {role === 'front_desk' ? (
              frontDeskTabs.map((tab) => {
                const active = isCurrentTabActive(tab);
                return (
                  <NavLink
                    key={tab.to}
                    to={tab.to}
                    className={`h-9 px-4 rounded-full inline-flex items-center justify-center text-xs font-heading whitespace-nowrap shrink-0 nav-pill-float ${
                      active
                        ? 'nav-pill-active font-bold border border-white'
                        : 'text-white hover:text-white hover:bg-white/18 font-semibold border border-transparent'
                    }`}
                  >
                    <span>{tab.label}</span>
                  </NavLink>
                );
              })
            ) : (
              <>
                {approverPrimaryTabs.map((tab) => {
                  const active = isCurrentTabActive(tab);
                  return (
                    <NavLink
                      key={tab.to}
                      to={tab.to}
                      className={`h-9 px-3.5 xl:px-4 rounded-full inline-flex items-center justify-center text-[11px] xl:text-xs font-heading whitespace-nowrap shrink-0 nav-pill-float ${
                        active
                          ? 'nav-pill-active font-bold border border-white'
                          : 'text-white hover:text-white hover:bg-white/18 font-semibold border border-transparent'
                      }`}
                    >
                      <span>{tab.label}</span>
                    </NavLink>
                  );
                })}

                {/* "More" Dropdown for Approver & Admin secondary pages */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenDropdown((v) => (v === 'more' ? null : 'more'))}
                    className={`h-9 px-3.5 xl:px-4 rounded-full inline-flex items-center gap-1 text-[11px] xl:text-xs font-heading whitespace-nowrap shrink-0 cursor-pointer nav-pill-float ${
                      isMoreActive || openDropdown === 'more'
                        ? 'nav-pill-active font-bold border border-white'
                        : 'text-white hover:text-white hover:bg-white/18 font-semibold border border-transparent'
                    }`}
                    aria-expanded={openDropdown === 'more'}
                  >
                    <span>More</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'more' ? 'rotate-180' : ''}`} />
                  </button>

                  {openDropdown === 'more' && (
                    <div className="fixed lg:absolute left-0 mt-2.5 w-56 rounded-2xl dropdown-float p-1.5 z-50">
                      {approverMoreTabs.map((item) => {
                        const Icon = item.icon;
                        const active = isCurrentTabActive(item);
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                              active
                                ? 'bg-[#FFE7D1] text-[#B93A06] font-bold'
                                : 'text-[#111827] hover:bg-[#FFF1E4] hover:text-[#B93A06]'
                            }`}
                          >
                            {Icon && <Icon className="w-3.5 h-3.5 shrink-0 text-[#EA580C]" />}
                            <span>{item.label}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Exclusive "Admin" Dropdown */}
                {role === 'admin' && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown((v) => (v === 'admin' ? null : 'admin'))}
                      className={`h-9 px-3.5 xl:px-4 rounded-full inline-flex items-center gap-1 text-[11px] xl:text-xs font-heading whitespace-nowrap shrink-0 cursor-pointer nav-pill-float ${
                        isAdminMenuActive || openDropdown === 'admin'
                          ? 'nav-pill-active font-bold border border-white'
                          : 'text-white hover:text-white hover:bg-white/18 font-semibold border border-transparent'
                      }`}
                      aria-expanded={openDropdown === 'admin'}
                    >
                      <span>Admin</span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openDropdown === 'admin' ? 'rotate-180' : ''}`} />
                    </button>

                    {openDropdown === 'admin' && (
                      <div className="fixed lg:absolute right-0 mt-2.5 w-52 rounded-2xl dropdown-float p-1.5 z-50">
                        {adminMenuTabs.map((item) => {
                          const Icon = item.icon;
                          const active = isCurrentTabActive(item);
                          return (
                            <NavLink
                              key={item.to}
                              to={item.to}
                              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                                active
                                  ? 'bg-[#FFE7D1] text-[#B93A06] font-bold'
                                  : 'text-[#111827] hover:bg-[#FFF1E4] hover:text-[#B93A06]'
                              }`}
                            >
                              {Icon && <Icon className="w-3.5 h-3.5 shrink-0 text-[#EA580C]" />}
                              <span>{item.label}</span>
                            </NavLink>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </nav>

          {/* 3. Right: User avatar + name + role pill + divider + Sign out */}
          <div className="flex items-center justify-end gap-2.5 shrink-0">
            {currentUser && (
              <div
                className="h-9 px-2 rounded-full flex items-center gap-2 text-white shrink-0"
                title={`${currentUser.full_name} (@${currentUser.username || 'user'}) — ${getRoleLabel(role)}`}
              >
                <div className="w-6 h-6 rounded-full flex items-center justify-center font-extrabold text-[11px] bg-white text-[#B93A06] shadow-xs shrink-0">
                  {currentUser.full_name.charAt(0).toUpperCase()}
                </div>
                <div className="hidden sm:flex items-center gap-2 text-left">
                  <span
                    className="text-[11px] font-bold text-white truncate max-w-[115px] xl:max-w-[190px] 2xl:max-w-none"
                    title={currentUser.full_name}
                  >
                    {currentUser.full_name}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/22 text-white border border-white/25 shrink-0 backdrop-blur-sm">
                    {getRoleLabel(role)}
                  </span>
                </div>
              </div>
            )}

            <div className="hidden sm:block h-6 w-px bg-white/25" aria-hidden="true" />

            <button
              type="button"
              onClick={handleLogout}
              className="h-8 px-2.5 rounded-full text-white hover:bg-white/20 text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-1.5 rounded-full border border-white/35 text-white hover:bg-white/20 transition-colors"
              title="Toggle Menu"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Responsive Mobile Dropdown Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden dropdown-float border-t border-[#FFD7B5] px-4 py-3 space-y-1">
          {mobileTabs.map((tab) => {
            const Icon = tab.icon;
            const active = isCurrentTabActive(tab);

            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-xs font-heading font-semibold transition-all ${
                  active
                    ? 'bg-orange-btn text-white font-bold shadow-sm'
                    : 'text-[#111827] hover:bg-[#FFE7D1] hover:text-[#B93A06]'
                }`}
              >
                {Icon && <Icon className="w-4 h-4 shrink-0" />}
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      )}
    </header>
  );
};
