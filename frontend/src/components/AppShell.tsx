'use client';

import React, { useState } from 'react';
import {
  LayoutDashboard,
  UserPlus,
  FileSpreadsheet,
  Building2,
  Users,
  ChevronLeft,
  ChevronRight,
  Bell,
  LogOut,
  Menu,
  X,
  Shield,
  Sun,
  Moon,
} from 'lucide-react';
import { User, DashboardStats } from '@/types';
import { useTheme } from './ThemeProvider';

export type NavSection = 'dashboard' | 'guests' | 'reports' | 'offices' | 'users';

interface AppShellProps {
  user: User;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onQuickSearch?: (query: string) => void;
  onLogout: () => void;
  stats: DashboardStats | null;
  children: React.ReactNode;
}

export function AppShell({
  user,
  activeSection,
  onNavigate,
  onLogout,
  stats,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const { mode, toggleTheme } = useTheme();

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
    hideForHost?: boolean;
    hideForFrontDesk?: boolean;
  }> = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'guests', label: 'Guest Check-In / Out', icon: UserPlus, hideForHost: true },
      { id: 'reports', label: 'Visitor Logs & Reports', icon: FileSpreadsheet, hideForFrontDesk: true },
      { id: 'offices', label: 'Office Directory', icon: Building2 },
      { id: 'users', label: 'User Management', icon: Users, adminOnly: true },
    ];

  const visibleNavItems = navItems.filter(
    (item) =>
      (!item.adminOnly || user.role === 'Admin') &&
      (!item.hideForHost || user.role !== 'Corporate User') &&
      (!item.hideForFrontDesk || user.role !== 'Front Desk Officer')
  );

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Sidebar Menu Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200">
        {(!collapsed || isMobile) && (
          <div className="flex items-center gap-2.5 text-slate-800 font-semibold text-sm tracking-wide">
            <Menu className="w-4 h-4 text-brand-primary" />
            <span>Menu</span>
          </div>
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                if (isMobile) setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${active
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              title={collapsed && !isMobile ? item.label : undefined}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-slate-200">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition"
          title="Sign Out"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface-base text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-[72px]' : 'w-64'
          }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[80vw] h-full">{renderSidebarContent(true)}</div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div
              className="inline-flex items-center rounded-lg px-2 sm:px-2.5 py-1.5 shrink-0"
              style={{ backgroundColor: '#FFFFFF' }}
            >
              <img
                src="/images/ayal-logo.png"
                alt="AYAL Crop Limited"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Dark / Light Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
            >
              {mode === 'dark' ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((s) => !s)}
                className="relative p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {(stats?.kpis.currentlyInside ?? 0) > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-primary" />
                )}
              </button>

              {showNotifications && (
                <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto mt-2 sm:w-72 bg-white rounded-xl border border-slate-200 shadow-lg p-4 z-40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Building Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <div className="p-2.5 rounded-lg bg-brand-primary-subtle text-xs text-slate-700">
                    <span className="font-semibold text-brand-primary">
                      {stats?.kpis.currentlyInside ?? 0} active visitors
                    </span>{' '}
                    currently inside the building.
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 text-xs text-slate-700">
                    <span className="font-semibold">
                      {stats?.building.availableCards ?? 50} visitor cards
                    </span>{' '}
                    available for check-in assignment.
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Pill */}
            <div className="flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-3 border-l border-slate-200">
              <div className="w-9 h-9 rounded-full bg-brand-primary text-white flex items-center justify-center text-xs font-bold">
                {user.fullName
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-sm font-semibold text-slate-900 leading-tight">
                  {user.fullName}
                </p>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Shield className="w-3 h-3 text-brand-primary" />
                  {user.role}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Workspace */}
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
