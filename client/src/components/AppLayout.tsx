import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  ShieldPlus,
  SearchX,
  PackageCheck,
  Radar,
  FolderKanban,
  Bell,
  Handshake,
  UserCog,
  ShieldAlert,
  ClipboardCheck,
  CalendarCog,
  Users,
  BarChart3,
  Search,
  PackageOpen,
  Menu,
  X,
  LogOut,
  LogIn,
  Home,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BackendStatusBanner } from './BackendStatusBanner';
import { useAuth } from '../context/AuthContext';
import { cn } from '../utils/cn';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

const USER_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Register Item', to: '/register-item', icon: ShieldPlus },
  { label: 'Report Lost', to: '/report-lost', icon: SearchX },
  { label: 'Report Found', to: '/report-found', icon: PackageCheck },
  { label: 'Lost Items', to: '/lost-items', icon: Search },
  { label: 'Found Items', to: '/found-items', icon: PackageOpen },
  { label: 'Match Investigation', to: '/investigations', icon: Radar },
  { label: 'My Reports', to: '/my-reports', icon: FolderKanban },
  { label: 'Recovery Status', to: '/recovery', icon: Handshake },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Profile & Settings', to: '/profile', icon: UserCog },
];

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Admin Overview', to: '/admin', icon: ShieldAlert },
  { label: 'Users & Roles', to: '/admin/users', icon: Users },
  { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3 },
  { label: 'Review & Disputes', to: '/admin/reviews', icon: ClipboardCheck },
  { label: 'Events & Safe Desks', to: '/admin/events-locations', icon: CalendarCog },
];

export function AppLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();

  const renderNavLinks = (items: NavItem[]) =>
    items.map((item) => {
      const Icon = item.icon;
      const isActive =
        item.to === '/admin'
          ? location.pathname === '/admin'
          : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
      return (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={() => setSidebarOpen(false)}
          className={cn(
            'flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
            isActive
              ? 'bg-indigo-50 text-indigo-700 font-semibold ring-1 ring-indigo-200/70'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          )}
        >
          <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-indigo-700' : 'text-slate-400')} />
          <span className="truncate">{item.label}</span>
        </NavLink>
      );
    });

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
        <BrandLogo to="/" subtitle />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Detective Workspace
          </p>
          <nav aria-label="User Workspace Navigation" className="mt-2 space-y-1">
            {renderNavLinks(USER_NAV_ITEMS)}
          </nav>
        </div>

        <div>
          <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Moderation &amp; Admin
          </p>
          <nav aria-label="Admin Navigation" className="mt-2 space-y-1">
            {renderNavLinks(ADMIN_NAV_ITEMS)}
          </nav>
        </div>
      </div>

      <div className="border-t border-slate-200 p-3 space-y-2">
        <Link
          to="/"
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Home className="h-4 w-4 text-slate-400" />
          Public Landing Page
        </Link>

        {isAuthenticated && user ? (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 border border-slate-200/80">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800">{user.name}</p>
              <p className="truncate text-[11px] text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In / Register
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation sidebar"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">{title}</h1>
                {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <BackendStatusBanner compact />
              {actions}
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 space-y-6">
          <BackendStatusBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
