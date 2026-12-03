'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { apiRequest, clearAuthSession, getStoredToken } from '@/lib/api';
import { User, DashboardStats } from '@/types';
import { LoginPage } from '@/components/LoginPage';
import { AppShell, NavSection } from '@/components/AppShell';
import { DashboardView } from '@/components/DashboardView';
import { GuestWorkflowView } from '@/components/GuestWorkflowView';
import { VisitorHistoryView } from '@/components/VisitorHistoryView';
import { OfficeDirectoryView } from '@/components/OfficeDirectoryView';
import { UserManagementView } from '@/components/UserManagementView';

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const [stats, setStats] = useState<DashboardStats | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const data = await apiRequest<DashboardStats>('/dashboard/stats');
      setStats(data);
    } catch {
      // handled by auth check if 401
    }
  }, []);

  useEffect(() => {
    const restoreSession = async () => {
      const token = getStoredToken();
      if (!token) {
        setCheckingAuth(false);
        return;
      }
      try {
        const res = await apiRequest<{ user: User }>('/auth/me');
        setUser(res.user);
        await loadStats();
      } catch {
        clearAuthSession();
        setUser(null);
      } finally {
        setCheckingAuth(false);
      }
    };
    restoreSession();
  }, [loadStats]);

  const handleLoginSuccess = async (loggedInUser: User) => {
    setUser(loggedInUser);
    setActiveSection('dashboard');
    await loadStats();
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    setStats(null);
  };

  const handleQuickSearch = (query: string) => {
    if (user?.role === 'Front Desk Officer') return;
    setQuickSearchQuery(query);
    setActiveSection('reports');
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-base">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Loading AYAL FMS Portal...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <AppShell
      user={user}
      activeSection={activeSection}
      onNavigate={(section) => {
        if (section === 'users' && user.role !== 'Admin') return;
        if (section === 'guests' && user.role === 'Corporate User') return;
        if (section === 'reports' && user.role === 'Front Desk Officer') return;
        setActiveSection(section);
      }}
      onQuickSearch={handleQuickSearch}
      onLogout={handleLogout}
      stats={stats}
    >
      {activeSection === 'dashboard' && (
        <DashboardView
          stats={stats}
          userRole={user.role}
          onRefreshStats={loadStats}
          onNavigateToCheckIn={() => setActiveSection('guests')}
          onNavigateToReports={() => setActiveSection('reports')}
        />
      )}

      {activeSection === 'guests' && (
        <GuestWorkflowView currentUser={user} onDataChanged={loadStats} />
      )}

      {activeSection === 'reports' && user.role !== 'Front Desk Officer' && (
        <VisitorHistoryView
          userRole={user.role}
          initialSearch={quickSearchQuery}
          onDataChanged={loadStats}
        />
      )}

      {activeSection === 'offices' && (
        <OfficeDirectoryView userRole={user.role} onDataChanged={loadStats} />
      )}

      {activeSection === 'users' && user.role === 'Admin' && (
        <UserManagementView currentUserId={user.id} />
      )}
    </AppShell>
  );
}
