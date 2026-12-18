import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../stores/authStore";
import { UserRole } from "../types/auth";
import { useState, useEffect } from "react";
import { getCobrosRechazadosServices } from "../services/pricing.services";
import { FaClipboardList, FaUserTie, FaFileInvoiceDollar, FaClipboardCheck } from "react-icons/fa6";
import { MdDashboard, MdWarehouse, MdPointOfSale, MdHourglassEmpty, MdAttachMoney, MdLocalOffer, MdBuild, MdLogout } from "react-icons/md";
import { HiOfficeBuilding, HiUsers, HiUserCircle, HiSpeakerphone } from "react-icons/hi";
import { BsBuilding, BsGrid, BsCreditCard2Front } from "react-icons/bs";
import { FaChartLine, FaLayerGroup } from "react-icons/fa";
import { IoMdSettings } from "react-icons/io";
import MiContainerLogo from "../assets/img/MiContainerLogo.png";
import CancellationAlerts from "./CancellationAlerts";

interface LinkItem {
  name: string;
  href?: string;
  icon: string;
  roles?: UserRole[];
  children?: LinkItem[];
}

const links: LinkItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: "dashboard" },
  { name: "Vender", href: "/vender", icon: "vender", roles: [UserRole.ADMIN, UserRole.OPERATOR] },
  { name: "Ventas en curso", href: "/ventas", icon: "ventas", roles: [UserRole.ADMIN, UserRole.OPERATOR] },
  { name: "Bajas", href: "/bajas", icon: "bajas", roles: [UserRole.ADMIN, UserRole.OPERATOR] },
  { name: "Mi Perfil", href: "/profile", icon: "profile" },
  {
    name: "Sucursales",
    href: "/branch",
    icon: "branch",
    roles: [UserRole.ADMIN],
    children: [
      {
        name: "Edificios",
        href: "/building",
        icon: "building",
        roles: [UserRole.ADMIN, UserRole.OPERATOR],
        children: [
          {
            name: "Espacios",
            href: "/storage-rooms",
            icon: "storage",
            roles: [UserRole.ADMIN, UserRole.OPERATOR],
          },
        ],
      },
    ],
  },
  {
    name: "Inventario",
    href: "/inventory",
    icon: "inventory",
    roles: [UserRole.ADMIN, UserRole.OPERATOR],
  },
  // "Reservas MP" UNIFICADA con "Ventas en curso" (11/07/2026, pedido de Lucas): era la misma
  // colección en 2 pantallas. Queda /ventas con la pantalla completa (stats + filtros +
  // Activar/Reasignar/Dar de baja/Eliminar). La ruta /reservations sigue viva como alias.
  {
    name: "Reservas a futuro / diferidas",
    href: "/waitlist",
    icon: "waitlist",
    roles: [UserRole.ADMIN, UserRole.OPERATOR],
  },
  {
    name: "Órdenes",
    href: "/orders",
    icon: "orders",
    roles: [UserRole.ADMIN, UserRole.OPERATOR],
  },
  {
    name: "Clientes",
    href: "/customers",
    icon: "customers",
    roles: [UserRole.ADMIN, UserRole.OPERATOR],
  },
  {
    name: "Operadores",
    href: "/operators",
    icon: "operators",
    roles: [UserRole.ADMIN],
  },
  // "Precios" (pantalla /pricing-engine) RETIRADA del menú el 11/07/2026: estaba rota
  // (contrato front↔back inexistente, TypeError al cargar) y Tarifas maneja los precios reales.
  {
    name: "Mailing / WSP avisos",
    href: "/avisos",
    icon: "avisos",
    roles: [UserRole.ADMIN, UserRole.OPERATOR],
  },
  {
    name: "Tarifas",
    href: "/tarifas",
    icon: "tarifas",
    roles: [UserRole.ADMIN],
  },
  {
    name: "Promoción web",
    href: "/promocion",
    icon: "promo",
    roles: [UserRole.ADMIN],
  },
  // MOROSIDAD (16/12/2026): estudio de cobranza. El servidor decide quién lo ve (solo dueños).
  { name: "Morosidad", href: "/morosidad", icon: "morosidad", roles: [UserRole.ADMIN] },
  { name: "Auditoría", href: "/auditoria", icon: "auditoria", roles: [UserRole.ADMIN] },
  { name: "Mantenimiento", href: "/mantenimiento", icon: "mantenimiento", roles: [UserRole.ADMIN] },
  // DEBUG — solo el PROGRAMADOR (Lucas). Herramientas de diagnóstico; crece con el tiempo.
  { name: "Debug", href: "/debug", icon: "mantenimiento", roles: [UserRole.PROGRAMADOR] },
];

// Componente para renderizar items del menú con soporte para submenús
function MenuItem({
  link,
  userRole,
  level = 0,
  onLinkClick,
  alertCount = 0,
}: {
  link: LinkItem;
  userRole?: UserRole;
  level?: number;
  onLinkClick?: () => void;
  alertCount?: number; // pagos rechazados -> el item titila con contador rojo
}) {
  const [isOpen, setIsOpen] = useState(false);

  // Verificar permisos (PROGRAMADOR = súper-rol: ve TODO el menú)
  if (link.roles && link.roles.length > 0) {
    const esProgramador = userRole === UserRole.PROGRAMADOR;
    if (!userRole || (!esProgramador && !link.roles.includes(userRole as UserRole))) {
      return null;
    }
  }

  const hasChildren = link.children && link.children.length > 0;
  const paddingLeft = `${level * 1}rem`;

  // Función para renderizar el icono
  const renderIcon = (icon: string) => {
    switch (icon) {
      case "dashboard":
        return <MdDashboard className="text-xl text-green-600" />;
      case "vender":
        return <FaFileInvoiceDollar className="text-xl text-green-600" />;
      case "ventas":
        return <MdPointOfSale className="text-xl text-green-600" />;
      case "bajas":
        return <MdLogout className="text-xl text-green-600" />;
      case "profile":
        return <HiUserCircle className="text-xl text-green-600" />;
      case "branch":
        return <HiOfficeBuilding className="text-xl text-green-600" />;
      case "building":
        return <BsBuilding className="text-xl text-green-600" />;
      case "inventory":
        return <BsGrid className="text-xl text-green-600" />;
      case "storage":
        return <MdWarehouse className="text-xl text-green-600" />;
      case "reservations":
        return <BsCreditCard2Front className="text-xl text-green-600" />;
      case "orders":
        return <FaClipboardList className="text-xl text-green-600" />;
      case "customers":
        return <HiUsers className="text-xl text-green-600" />;
      case "operators":
        return <FaUserTie className="text-xl text-green-600" />;
      case "pricing":
        return <IoMdSettings className="text-xl text-green-600" />;
      case "waitlist":
        return <MdHourglassEmpty className="text-xl text-green-600" />;
      case "avisos":
        return <HiSpeakerphone className="text-xl text-green-600" />;
      case "tarifas":
        return <MdAttachMoney className="text-xl text-green-600" />;
      case "promo":
        return <MdLocalOffer className="text-xl text-green-600" />;
      case "morosidad":
        return <FaChartLine className="text-xl text-green-600" />;
      case "auditoria":
        return <FaClipboardCheck className="text-xl text-green-600" />;
      case "mantenimiento":
        return <MdBuild className="text-xl text-green-600" />;
      case "floor":
        return <FaChartLine className="text-xl text-green-600" />;
      case "sizeperm":
        return <FaLayerGroup className="text-xl text-green-600" />;
      default:
        return <span>{icon}</span>;
    }
  };

  if (hasChildren) {
    return (
      <li>
        <div className="flex items-center">
          {link.href ? (
            <NavLink
              to={link.href}
              onClick={onLinkClick}
              className={({ isActive }) =>
                `flex-1 text-sm capitalize font-normal rounded-lg flex items-center p-2 transition-colors duration-150 group ${
                  isActive
                    ? 'bg-green-100 text-green-800 font-semibold'
                    : 'text-gray-600 hover:bg-green-50 hover:text-gray-900'
                }`
              }
              style={{ paddingLeft }}
            >
              <span className="mr-3">{renderIcon(link.icon)}</span>
              <span>{link.name}</span>
            </NavLink>
          ) : (
            <div
              className="flex-1 text-base capitalize text-gray-900 font-normal flex items-center p-2"
              style={{ paddingLeft }}
            >
              <span className="mr-3">{renderIcon(link.icon)}</span>
              <span>{link.name}</span>
            </div>
          )}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 hover:bg-green-50 rounded-lg"
          >
            <svg
              className={`w-4 h-4 transition-transform ${
                isOpen ? "rotate-180" : ""
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
        </div>
        {isOpen && link.children && (
          <ul className="space-y-1 mt-1">
            {link.children.map((child) => (
              <MenuItem
                key={child.href || child.name}
                link={child}
                userRole={userRole}
                level={level + 1}
                onLinkClick={onLinkClick}
              />
            ))}
          </ul>
        )}
      </li>
    );
  }

  // ID para el tour de onboarding
  const tourId = link.href === '/inventory' ? 'tour-nav-inventory'
    : link.href === '/orders' ? 'tour-nav-orders'
    : undefined;

  return (
    <li id={tourId}>
      <NavLink
        to={link.href!}
        onClick={onLinkClick}
        className={({ isActive }) =>
          `text-sm capitalize font-normal rounded-lg flex items-center p-2 transition-colors duration-150 group ${
            isActive
              ? 'bg-green-100 text-green-800 font-semibold'
              : alertCount > 0
              ? 'text-red-700 bg-red-50 hover:bg-red-100 font-semibold'
              : 'text-gray-600 hover:bg-green-50 hover:text-gray-900'
          }`
        }
        style={{ paddingLeft }}
      >
        <span className={`mr-3 ${alertCount > 0 ? 'titila' : ''}`}>{renderIcon(link.icon)}</span>
        <span>{link.name}</span>
        {alertCount > 0 && (
          <span
            className="ml-auto titila bg-red-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none"
            title={`${alertCount} baulera(s) con un pago rechazado o con deuda — tocá para verlas`}
          >
            {alertCount}
          </span>
        )}
      </NavLink>
    </li>
  );
}

export default function DashboardLayout() {
  const { user, logout, isLoading } = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Pagos rechazados (MP): si hay, el item Inventario titila con el contador.
  // El backend lo cachea 10 min -> esta llamada es liviana; se refresca cada 10 min.
  const [rechazadosCount, setRechazadosCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => {
      getCobrosRechazadosServices()
        .then((r) => { if (alive) setRechazadosCount(r.total || 0); })
        .catch(() => { /* sin alerta si falla; no bloquea el panel */ });
    };
    load();
    const t = setInterval(load, 10 * 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-green-700"></div>
      </div>
    );
  }

  return (
    <>
      <CancellationAlerts />
      <nav className="bg-white border-b border-gray-200 fixed z-30 w-full">
        <div className="px-3 py-3 lg:px-5 lg:pl-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center justify-start">
              <button
                onClick={toggleSidebar}
                aria-expanded={isSidebarOpen}
                aria-controls="sidebar"
                className="lg:hidden mr-2 text-gray-600 hover:text-green-700 cursor-pointer p-2 hover:bg-green-50 focus:bg-green-50 focus:ring-2 focus:ring-green-100 rounded"
              >
                {!isSidebarOpen ? (
                  <svg
                    className="w-6 h-6"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      fillRule="evenodd"
                      d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z"
                      clipRule="evenodd"
                    ></path>
                  </svg>
                ) : (
                  <svg
                    className="w-6 h-6"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      fillRule="evenodd"
                      d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                      clipRule="evenodd"
                    ></path>
                  </svg>
                )}
              </button>
              <Link
                to="/"
                className="text-xl font-bold flex items-center lg:ml-2.5"
              >
                {/* Logo */}
                <img
                  src={MiContainerLogo}
                  alt="Mi Container Logo"
                  className="h-15"
                />
              </Link>
            </div>
            <div className="flex items-center space-x-4">
              {/* Información del usuario */}
              <div className="flex items-center space-x-3">
                <div className="text-right">
                  <div className="text-sm font-medium text-gray-900">
                    {user?.name}
                  </div>
                  <div className="text-xs text-gray-500">
                    <span
                      className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        user?.role === UserRole.PROGRAMADOR
                          ? "bg-violet-100 text-violet-800"
                          : user?.role === UserRole.ADMIN
                          ? "bg-red-100 text-red-800"
                          : user?.role === UserRole.OPERATOR
                          ? "bg-yellow-100 text-yellow-800"
                          : "bg-green-100 text-green-800"
                      }`}
                    >
                      {user?.role === UserRole.PROGRAMADOR ? 'PROGRAMADOR' : user?.role}
                    </span>
                  </div>
                </div>
                <div className="bg-green-700 text-white p-2 rounded-full w-12 h-12 flex items-center justify-center">
                  {user?.avatar || "U"}
                </div>
                <button
                  onClick={logout}
                  className="text-gray-400 hover:text-green-600 text-sm"
                  title="Cerrar sesión"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>
      <div className="flex overflow-hidden bg-white pt-16">
        <aside
          id="sidebar"
          className={`fixed z-20 h-full top-0 left-0 pt-16 flex-shrink-0 flex-col w-64 transition-transform duration-300 ${
            isSidebarOpen ? "flex translate-x-0" : "-translate-x-full lg:translate-x-0"
          } lg:flex`}
          aria-label="Sidebar"
        >
          <div className="relative flex-1 flex flex-col min-h-0 border-r border-gray-200 bg-white pt-0">
            <div className="flex-1 flex flex-col pt-5 pb-4 overflow-y-auto">
              <div className="flex-1 px-3 bg-white">
                {/* Enlaces */}
                <ul className="space-y-2">
                  {links.map((link) => (
                    <MenuItem
                      key={link.href || link.name}
                      link={link}
                      userRole={user?.role as UserRole}
                      onLinkClick={() => setIsSidebarOpen(false)}
                      alertCount={link.href === '/inventory' ? rechazadosCount : 0}
                    />
                  ))}
                </ul>
              </div>
            </div>
            {/* Botón de cerrar sesión */}
            <div className="px-3 py-4 border-t border-gray-200">
              <button
                onClick={() => {
                  logout();
                  setIsSidebarOpen(false);
                }}
                className="w-full text-base text-gray-900 font-normal rounded-lg flex items-center p-2 hover:bg-red-50 group"
              >
                <svg
                  className="w-5 h-5 mr-3 text-gray-500 group-hover:text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                  />
                </svg>
                <span className="group-hover:text-red-600">Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </aside>
        {isSidebarOpen && (
          <div
            className="bg-gray-900 opacity-50 fixed inset-0 z-10 lg:hidden"
            id="sidebarBackdrop"
            onClick={toggleSidebar}
          ></div>
        )}
        <div
          id="main-content"
          className="h-full w-full bg-gray-50 relative overflow-y-auto lg:ml-64"
        >
          <main>
            <div className="pt-6 px-4">
              <div className="w-full min-h-[calc(100vh-230px)]">
                <div className="bg-white shadow rounded-lg p-4 sm:p-6 xl:p-8">
                  <Outlet />
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
