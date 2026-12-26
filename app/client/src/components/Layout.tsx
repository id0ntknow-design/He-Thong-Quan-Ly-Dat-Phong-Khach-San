import {
  AlertCircle,
  BarChart3,
  CalendarCheck2,
  Check,
  ChevronDown,
  ClipboardList,
  Compass,
  FolderTree,
  Hotel,
  KeyRound,
  LogIn,
  LogOut,
  Search,
  ShieldCheck,
  UserCircle2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { UserRole } from '../api/types.ts';
import { DEMO_ACCOUNTS, getHomePathForRole, useAuth } from '../context/AuthContext.tsx';

interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
}

const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  CUSTOMER: [
    { to: '/search', label: 'Tìm phòng', Icon: Search },
    { to: '/bookings', label: 'Đơn của tôi', Icon: CalendarCheck2 },
  ],
  PARTNER: [
    { to: '/partner/reception', label: 'Lễ tân', Icon: KeyRound },
    { to: '/partner/hotels', label: 'Khách sạn', Icon: Hotel },
    { to: '/partner/reports', label: 'Báo cáo', Icon: BarChart3 },
  ],
  ADMIN: [
    { to: '/admin/analytics', label: 'Thống kê & Đối soát', Icon: BarChart3 },
    { to: '/admin/users', label: 'Người dùng', Icon: Users },
    { to: '/admin/hotels', label: 'Duyệt khách sạn', Icon: ShieldCheck },
    { to: '/admin/catalog', label: 'Danh mục', Icon: FolderTree },
    { to: '/admin/audit-logs', label: 'Nhật ký hoạt động', Icon: ClipboardList },
  ],
};

const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: 'Khách đặt phòng',
  PARTNER: 'Đối tác',
  ADMIN: 'Quản trị',
};

const WORKSPACE_SECTION_LABELS: Record<'PARTNER' | 'ADMIN', string> = {
  PARTNER: 'Vận hành khách sạn',
  ADMIN: 'Quản trị hệ thống',
};

export function Layout({ children }: { children: ReactNode }) {
  const { user, loginAsDemo, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const demoMenu = useRef<HTMLDetailsElement>(null);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);

  const workspaceRole: 'PARTNER' | 'ADMIN' | null = pathname.startsWith('/partner/')
    ? 'PARTNER'
    : pathname.startsWith('/admin/')
      ? 'ADMIN'
      : null;
  const activeWorkspace = workspaceRole !== null && workspaceRole === user?.role ? workspaceRole : null;
  const isWorkspace = activeWorkspace !== null;
  const navItems = user ? ROLE_NAV_ITEMS[user.role] : [{ to: '/search', label: 'Tìm phòng', Icon: Search }];

  // Close open header menus on Escape key or click outside
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (demoMenu.current) demoMenu.current.open = false;
        if (accountMenu.current) accountMenu.current.open = false;
      }
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (demoMenu.current?.open && target && !demoMenu.current.contains(target)) {
        demoMenu.current.open = false;
      }
      if (accountMenu.current?.open && target && !accountMenu.current.contains(target)) {
        accountMenu.current.open = false;
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  async function handleQuickSwitch(role: UserRole) {
    setSwitchError(null);
    setSwitchingRole(role);
    try {
      const profile = await loginAsDemo(role);
      if (demoMenu.current) demoMenu.current.open = false;
      navigate(getHomePathForRole(profile.role));
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : 'Chuyển tài khoản demo thất bại');
    } finally {
      setSwitchingRole(null);
    }
  }

  function handleLogout() {
    if (accountMenu.current) accountMenu.current.open = false;
    logout();
    navigate('/login');
  }

  const navigation = (
    <nav className="app-nav" aria-label={isWorkspace ? WORKSPACE_SECTION_LABELS[activeWorkspace] : 'Điều hướng chính'}>
      {navItems.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} className="app-nav-link">
          <Icon size={18} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );

  const shellClassName = activeWorkspace
    ? `app-shell app-workspace app-${activeWorkspace.toLowerCase()}`
    : 'app-shell app-customer';

  return (
    <div className={shellClassName}>
      <a href="#main-content" className="app-skip">
        Đến nội dung chính
      </a>

      <header className="app-header">
        <div className="app-header-inner">
          <Link to={user ? getHomePathForRole(user.role) : '/search'} className="app-brand">
            <span className="app-brand-mark">
              <Compass size={19} aria-hidden="true" />
            </span>
            <span className="app-brand-text">
              <span>VinaStay</span>
              <span className="app-brand-sub">
                {activeWorkspace ? WORKSPACE_SECTION_LABELS[activeWorkspace] : 'Đặt phòng Việt Nam'}
              </span>
            </span>
          </Link>

          {activeWorkspace && (
            <span className="app-role-pill">{ROLE_LABELS[activeWorkspace]}</span>
          )}

          {!isWorkspace && navigation}

          <div className="app-account">
            <details ref={demoMenu} className="app-dropdown">
              <summary aria-label="Chuyển tài khoản demo">
                <span className="app-summary-label">Demo</span>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <div className="app-account-menu">
                <div className="app-account-menu-header">
                  <p className="app-account-menu-title">Chuyển nhanh vai trò</p>
                </div>
                {DEMO_ACCOUNTS.map((account) => {
                  const isActive = user?.email === account.email;
                  return (
                    <button
                      key={account.role}
                      type="button"
                      disabled={Boolean(switchingRole)}
                      aria-pressed={isActive}
                      onClick={() => void handleQuickSwitch(account.role)}
                    >
                      <span>{switchingRole === account.role ? 'Đang chuyển…' : ROLE_LABELS[account.role]}</span>
                      {isActive && <Check size={14} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </details>

            {user ? (
              <details ref={accountMenu} className="app-dropdown" key={user.id}>
                <summary>
                  <UserCircle2 size={16} aria-hidden="true" />
                  <span className="app-summary-label">{user.fullName}</span>
                  <ChevronDown size={14} aria-hidden="true" />
                </summary>
                <div className="app-account-menu">
                  <div className="app-account-menu-header">
                    <p className="app-account-menu-title">{ROLE_LABELS[user.role]}</p>
                    <p className="app-account-menu-user">{user.fullName}</p>
                  </div>
                  <button type="button" className="app-account-logout" onClick={handleLogout}>
                    <LogOut size={15} aria-hidden="true" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </details>
            ) : (
              <Link to="/login" className="app-sign-in">
                <LogIn size={15} aria-hidden="true" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>

        {switchError && (
          <p className="app-switch-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{switchError}</span>
          </p>
        )}
      </header>

      <div className="app-body">
        {isWorkspace && (
          <aside className="app-sidebar" aria-label={WORKSPACE_SECTION_LABELS[activeWorkspace]}>
            <p className="app-sidebar-label">{WORKSPACE_SECTION_LABELS[activeWorkspace]}</p>
            {navigation}
          </aside>
        )}
        <main id="main-content" tabIndex={-1} className="app-main">
          {children}
        </main>
      </div>

      {!isWorkspace && (
        <footer className="app-footer">
          <div className="app-footer-inner">
            <div className="app-footer-brand">
              <Compass size={16} aria-hidden="true" />
              <span>VinaStay</span>
            </div>
            <div className="app-footer-meta">
              <span>Đặt phòng khách sạn tại Việt Nam</span>
              <span>Xác nhận tức thì · Giá hiển thị minh bạch</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
