import {
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  Compass,
  Gift,
  House,
  LayoutDashboard,
  ListChecks,
  Map,
  Menu,
  Plus,
  Recycle,
  Settings,
  Truck,
  UserRound,
  UsersRound,
  Workflow,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Confirm, Dialog } from '../components/ui';
import { teamLabel, type Role } from '../domain/model';
import { useStore } from './store';
import css from './layout.module.css';

const citizenNav = [
  ['Home', '/citizen', House],
  ['My reports', '/citizen/reports', ClipboardList],
  ['Report', '/citizen/report', Plus],
  ['Rewards', '/citizen/rewards', Gift],
  ['Profile', '/profile', UserRound],
] as const;
const employeeNav = [
  ['Today', '/employee', House],
  ['Route', '/employee/route', Map],
  ['Schedule', '/employee/schedule', CalendarDays],
  ['History', '/employee/history', ListChecks],
  ['Profile', '/profile', UserRound],
] as const;
const adminNav = [
  ['Overview', '/admin', LayoutDashboard],
  ['Complaints', '/admin/complaints', ClipboardList],
  ['Employees', '/admin/employees', UsersRound],
  ['Vehicles', '/admin/vehicles', Truck],
  ['Schedules', '/admin/schedules', CalendarDays],
  ['Monitoring', '/admin/monitoring', Compass],
  ['Routes', '/admin/routes', Workflow],
  ['Analytics', '/admin/analytics', ChartNoAxesCombined],
  ['Settings', '/admin/settings', Settings],
] as const;
export const roleName: Record<Role, string> = {
  citizen: 'Citizen',
  employee: 'Employee',
  admin: 'Admin',
};
export const home = (role?: Role) => (role ? '/' + role : '/');

export function Brand({ to = '/' }: { to?: string }) {
  const { db } = useStore();
  return (
    <Link to={to} className={css.brand}>
      <span className={css.brandMark}>
        <Recycle size={23} aria-hidden="true" />
      </span>
      <span>{db.settings.name}</span>
    </Link>
  );
}
export function ResetButton({
  className = 'secondary',
}: {
  className?: string;
}) {
  const store = useStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} type="button" onClick={() => setOpen(true)}>
        Reset demo
      </button>
      {open && (
        <Confirm
          title="Reset demo?"
          text="This restores the original fictional records and signs out the current demo account."
          accept="Reset demo"
          onClose={() => setOpen(false)}
          onConfirm={() => {
            void store.resetDemo().then(() => {
              setOpen(false);
              navigate('/', { replace: true });
            });
          }}
        />
      )}
    </>
  );
}
export function SwitchButton() {
  const store = useStore();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="secondary"
      onClick={() => {
        store.session(null);
        navigate('/');
      }}
    >
      Switch role
    </button>
  );
}
function Nav({ role, close }: { role: Role; close?: () => void }) {
  const items =
    role === 'admin'
      ? adminNav
      : role === 'employee'
        ? employeeNav
        : citizenNav;
  return (
    <nav
      aria-label={
        role === 'admin' ? 'Admin navigation' : roleName[role] + ' navigation'
      }
      className={role === 'admin' ? css.adminNav : css.fieldNav}
    >
      {items.map(([label, to, Icon], index) => (
        <NavLink
          key={to}
          to={to}
          end={index === 0}
          onClick={close}
          className={({ isActive }) =>
            [
              isActive ? css.active : '',
              label === 'Report' ? css.reportNav : '',
            ].join(' ')
          }
        >
          <Icon size={20} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
export function StorageNotice() {
  const { storage } = useStore();
  if (storage === 'ok') return null;
  return (
    <div className="notice" role="alert">
      {storage === 'corrupt' ? (
        <>
          <span>
            Saved demo data could not be read. Reset to restore the original
            examples.
          </span>
          <ResetButton />
        </>
      ) : (
        'Browser storage is unavailable. This session is temporary.'
      )}
    </div>
  );
}
export function PublicLayout({ children }: { children: ReactNode }) {
  const { flash } = useStore();
  return (
    <>
      <a className="primary skip" href="#main">
        Skip to content
      </a>
      <header className={css.publicHeader}>
        <Brand />
        <span className={css.demo}>
          <span />
          Demo data
        </span>
      </header>
      <main id="main" className={css.publicMain}>
        <StorageNotice />
        <span className={css.live} role="status">
          {flash}
        </span>
        {children}
      </main>
    </>
  );
}
export function RoleGate({ role }: { role?: Role }) {
  const { person } = useStore();
  if (!person) return <Navigate to="/" replace />;
  return role && person.role !== role ? <SafeReturn /> : <Outlet />;
}
export function SafeReturn({ missing = false }: { missing?: boolean }) {
  const { person } = useStore();
  return (
    <div className={css.safe}>
      <span className="iconBox">
        <Compass size={24} aria-hidden="true" />
      </span>
      <h1 tabIndex={-1}>
        {missing ? 'We couldn’t find that page' : 'This page isn’t available'}
      </h1>
      <p className="muted">
        {missing
          ? 'Check the address or return to your home screen.'
          : 'Return to your home screen to see records for your account.'}
      </p>
      <Link className="primary" to={home(person?.role)}>
        Return home
      </Link>
    </div>
  );
}
export function SignedLayout() {
  const { person, db, flash } = useStore();
  const [menu, setMenu] = useState(false);
  if (!person) return <Navigate to="/" replace />;
  const admin = person.role === 'admin';
  const alertCount = db.alerts.filter(
    (item) => item.recipientId === person.id && !item.read,
  ).length;
  return (
    <div className={admin ? css.adminShell : css.fieldShell}>
      <a className="primary skip" href="#main">
        Skip to content
      </a>
      {admin && (
        <aside className={css.sidebar}>
          <Brand to="/admin" />
          <div className={css.sidebarLabel}>SUPERVISOR WORKSPACE</div>
          <Nav role="admin" />
          <div className={css.sidebarFoot}>
            <span className="iconBox">
              <UserRound size={20} />
            </span>
            <div>
              <strong>{person.name}</strong>
              <small>Supervisor</small>
            </div>
          </div>
        </aside>
      )}
      <div className={css.body}>
        <header className={css.header}>
          <div className={css.headerIdentity}>
            {admin && (
              <button
                type="button"
                className={`iconButton ${css.menu}`}
                onClick={() => setMenu(true)}
                aria-label="Open admin menu"
              >
                <Menu size={23} />
              </button>
            )}
            <span className={admin ? css.mobileBrand : undefined}>
              <Brand to={home(person.role)} />
            </span>
            {admin && (
              <span className={css.desktopTitle}>Supervisor workspace</span>
            )}
            {person.role === 'employee' && (
              <small className={css.team}>
                {teamLabel(db, person.teamId ?? '')}
              </small>
            )}
          </div>
          <div className={css.headerActions}>
            <span className={css.demo}>
              <span />
              Demo data
            </span>
            <SwitchButton />
            <Link
              className={`iconButton ${css.inbox}`}
              aria-label={`Inbox, ${alertCount} unread`}
              to="/inbox"
            >
              <Bell size={21} />
              {alertCount > 0 && <span aria-hidden="true">{alertCount}</span>}
            </Link>
            {admin && (
              <Link className="iconButton" aria-label="Profile" to="/profile">
                <UserRound size={21} />
              </Link>
            )}
          </div>
        </header>
        <main className={css.main} id="main">
          <StorageNotice />
          <span className={css.live} role="status">
            {flash}
          </span>
          <RouteContent key={person.id} />
        </main>
        {!admin && <Nav role={person.role} />}
      </div>
      {menu && (
        <Dialog title="Supervisor navigation" onClose={() => setMenu(false)}>
          <Nav role="admin" close={() => setMenu(false)} />
        </Dialog>
      )}
    </div>
  );
}
function RouteContent() {
  const { pathname } = useLocation();
  const { db, read } = useStore();
  const slow = db.scenario.slow;
  const [loaded, setLoaded] = useState<string>();
  const waiting = slow && loaded !== pathname;
  useEffect(() => {
    if (!slow) return;
    let current = true;
    void read().then(() => {
      if (current) setLoaded(pathname);
    });
    return () => {
      current = false;
    };
  }, [pathname, read, slow]);
  useEffect(() => {
    if (waiting) return;
    window.scrollTo(0, 0);
    document
      .querySelector<HTMLElement>('main h1')
      ?.focus({ preventScroll: true });
  }, [pathname, waiting]);
  return waiting ? (
    <div className="loader" role="status">
      Loading demo records…
    </div>
  ) : (
    <Outlet key={pathname} />
  );
}
