import { useEffect, useMemo, useRef, useState } from 'react';
import { getFocusable, trapTabKey } from '@/lib/focusTrap';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Calculator,
  Car,
  ChevronDown,
  FileText,
  Files,
  Fuel,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  ShieldCheck,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AlertsProvider } from '../context/AlertsProvider';
import OperationHelp from './OperationHelp';
import NotificationBell from './NotificationBell';
import Breadcrumbs from './Breadcrumbs';
import { groupNavByModule, navForRoles, navLabel } from '../config/navigation';
import {
  ROLE_LABELS,
  homeForRoles,
  isDualConductorMechanic,
  isDualDocenteFacultad,
} from '../config/roles';

const SHORT_ROLE: Record<string, string> = {
  'Secretaría / Administrativo': 'Secretaría',
  'Responsable de Facultad': 'Facultad',
};

function getModuleIcon(moduleName: string) {
  const m = moduleName.toLowerCase();
  if (m.includes('operación') || m.includes('diaria') || m.includes('dashboard') || m.includes('inicio')) {
    return LayoutGrid;
  }
  if (m.includes('solicitud') || m.includes('autoriz')) {
    return FileText;
  }
  if (m.includes('flota') || m.includes('vehícul') || m.includes('transporte')) {
    return Car;
  }
  if (m.includes('conductor') || m.includes('chofer') || m.includes('participante')) {
    return UserCheck;
  }
  if (m.includes('garita') || m.includes('control') || m.includes('despacho')) {
    return ShieldCheck;
  }
  if (m.includes('liquidac') || m.includes('viátic') || m.includes('haber')) {
    return Calculator;
  }
  if (m.includes('combust') || m.includes('estacion')) {
    return Fuel;
  }
  if (m.includes('manten') || m.includes('taller')) {
    return Wrench;
  }
  if (m.includes('docum') || m.includes('archivo')) {
    return Files;
  }
  if (m.includes('consulta') || m.includes('report') || m.includes('auditor') || m.includes('trazab')) {
    return BarChart3;
  }
  return Layers;
}

export default function AppShell() {
  const { user, roleIds, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef<HTMLElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [desktop, setDesktop] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 961px)').matches
  );

  const items = useMemo(() => navForRoles(roleIds), [roleIds]);
  const grouped = useMemo(() => groupNavByModule(items), [items]);
  const home = homeForRoles(roleIds);
  const roles = roleIds
    .map((r) => SHORT_ROLE[ROLE_LABELS[r]] ?? ROLE_LABELS[r])
    .join(' · ');
  const drawerOpen = desktop || menuOpen;
  const fullName = `${user?.first_name ?? ''} ${user?.last_name ?? ''}`.trim();
  const initials = `${user?.first_name?.[0] || 'U'}${user?.last_name?.[0] || ''}`.toUpperCase();

  useEffect(() => {
    const media = window.matchMedia('(min-width: 961px)');
    const sync = () => {
      setDesktop(media.matches);
      if (media.matches) setMenuOpen(false);
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!menuOpen || desktop) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previousFocus = document.activeElement as HTMLElement | null;
    const menuTrigger = menuTriggerRef.current;
    const frame = requestAnimationFrame(() => {
      if (menuRef.current) (getFocusable(menuRef.current)[0] ?? menuRef.current).focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setMenuOpen(false); }
      if (menuRef.current) trapTabKey(menuRef.current, event);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKeyDown);
      (previousFocus?.isConnected ? previousFocus : menuTrigger)?.focus();
    };
  }, [menuOpen, desktop]);

  useEffect(() => {
    const page = items.find(item => item.path === location.pathname);
    document.title = `${page?.label ?? 'Inicio'} | SIGMOV - ULEAM`;
    const frame = requestAnimationFrame(() => document.getElementById('contenido-principal')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [location.pathname, items]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <AlertsProvider>
      <div className="shell">
        <a href="#contenido-principal" className="skip-link">
          Saltar al contenido
        </a>

        {/* Topbar: Minimalist light header on desktop and mobile */}
        <header className="shell-topbar">
          <button
            type="button"
            ref={menuTriggerRef}
            className="shell-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="shell-sidebar"
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <Link to={home} className="shell-topbar-brand" title="Ir al inicio">
            <span className="shell-topbar-mark" aria-hidden="true">
              <img src="/logo-uleam-cara.png" alt="" />
            </span>
            <span>
              <strong>SIGMOV</strong>
              <small>Gestión y Movilidad · ULEAM</small>
            </span>
          </Link>

          <div className="shell-topbar-left">
            <Breadcrumbs homePath={home} />
          </div>

          <div className="shell-topbar-right">
            <NotificationBell placement="down" />
          </div>
        </header>

        <aside
          id="shell-sidebar"
          ref={menuRef}
          tabIndex={-1}
          role={!desktop && menuOpen ? 'dialog' : undefined}
          aria-modal={!desktop && menuOpen ? true : undefined}
          className={`shell-sidebar${menuOpen ? ' is-open' : ''}`}
          aria-label="Navegación principal"
          aria-hidden={!drawerOpen}
          {...(!drawerOpen ? { inert: true } : {})}
        >
          <div className="shell-brand">
            <Link to={home} className="shell-brand-link" onClick={closeMenu} title="Ir al inicio">
              <span className="shell-brand-plate">
                <img
                  src="/brand/logo-uleam-horizontal-clear.png"
                  alt="Universidad Laica Eloy Alfaro de Manabí"
                  className="shell-brand-logo"
                />
              </span>
            </Link>
            {(isDualConductorMechanic(roleIds) ||
              isDualDocenteFacultad(roleIds)) && (
              <p className="shell-dual-note">Doble rol activo</p>
            )}
          </div>

          <nav className="shell-nav" aria-label="Módulos">
            <p className="shell-nav-section" aria-hidden="true">
              Panel
            </p>
            <NavLink
              to={home}
              end
              className={({ isActive }) =>
                `shell-nav-link${isActive ? ' is-active' : ''}`
              }
              onClick={closeMenu}
            >
              <LayoutGrid size={18} aria-hidden="true" />
              <span>Inicio</span>
            </NavLink>

            <p className="shell-nav-section" aria-hidden="true">
              Módulos
            </p>
            {Object.entries(grouped).map(([module, links]) => {
              const ModuleIcon = getModuleIcon(module);
              const groupOpen = links.some((link) =>
                location.pathname.startsWith(link.path)
              );
              return (
                <details
                  key={module}
                  className="shell-nav-group"
                  open={groupOpen || undefined}
                >
                  <summary>
                    <span className="flex items-center gap-2">
                      <ModuleIcon size={16} aria-hidden="true" />
                      <span>{module}</span>
                    </span>
                    <ChevronDown size={14} aria-hidden="true" />
                  </summary>
                  <ul>
                    {links.map((link) => (
                      <li key={link.id}>
                        <NavLink
                          to={link.path}
                          className={({ isActive }) =>
                            `shell-nav-link${isActive ? ' is-active' : ''}`
                          }
                          onClick={closeMenu}
                        >
                          <span>{navLabel(link, true)}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })}

            <button
              type="button"
              className="shell-logout-link"
              onClick={() => void handleLogout()}
            >
              <LogOut size={18} aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          </nav>

          <footer className="shell-user">
            <div className="shell-user-profile">
              <div className="shell-avatar-circle" aria-hidden="true">
                {initials}
              </div>
              <div className="shell-user-info">
                <span className="shell-user-name" title={fullName || 'Usuario'}>
                  {fullName || user?.first_name || 'Usuario'}
                </span>
                <span className="shell-user-role" title={roles}>
                  {roles}
                </span>
              </div>
            </div>
          </footer>
        </aside>

        {menuOpen && (
          <button
            type="button"
            className="shell-backdrop"
            aria-label="Cerrar menú"
            onClick={closeMenu}
          />
        )}

        <main id="contenido-principal" className="shell-main" tabIndex={-1} inert={!desktop && menuOpen}>
          <Outlet />
          <OperationHelp key={location.pathname} />
        </main>
      </div>
    </AlertsProvider>
  );
}
