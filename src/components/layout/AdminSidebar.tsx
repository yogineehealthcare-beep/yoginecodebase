import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Award, ChevronLeft, ChevronRight, ExternalLink, FileText, Image as ImageIcon,
  Layers, LayoutDashboard, Leaf, LogOut, MessageSquare, Package, Settings, ShoppingBag, Stethoscope, Ticket, Truck, Users,
} from 'lucide-react';
import { cn } from '../../utils';
import { Logo } from '../common';

const navItems = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/categories', label: 'Categories', icon: Layers },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/admin/shipping', label: 'DTDC Shipping', icon: Truck },
  { to: '/admin/coupons', label: 'Coupons', icon: Ticket },
  { to: '/admin/banners', label: 'Banners', icon: ImageIcon },
  { to: '/admin/doctor', label: 'Doctor Profile', icon: Stethoscope },
  { to: '/admin/botanicals', label: 'Potent Botanicals', icon: Leaf },
  { to: '/admin/certificates', label: 'Certificates', icon: Award },
  { to: '/admin/reviews', label: 'Reviews', icon: MessageSquare },
  { to: '/admin/content', label: 'Content & FAQ', icon: FileText },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export interface AdminSidebarProps {
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onLogout: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  onNavigate,
  onLogout,
}) => {
  return (
    <div className="h-full bg-primary-dark text-cream flex flex-col select-none">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        {!collapsed && <Logo size="sm" variant="light" />}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-cream/75 hover:bg-white/10 hover:text-white cursor-pointer ml-auto"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-white shadow-sm border border-white/10'
                    : 'text-cream/75 hover:bg-white/10 hover:text-white',
                  collapsed && 'justify-center px-2',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1">
        <Link
          to="/"
          className={cn(
            'flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-gold hover:bg-white/10 transition-colors',
            collapsed && 'justify-center px-2',
          )}
        >
          <ExternalLink className="h-4 w-4 shrink-0" />
          {!collapsed && <span>View Storefront</span>}
        </Link>
        <button
          type="button"
          onClick={onLogout}
          className={cn(
            'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-red-300 hover:bg-red-950/50 transition-colors cursor-pointer',
            collapsed && 'justify-center px-2',
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );
};
