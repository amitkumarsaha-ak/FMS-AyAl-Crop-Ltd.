'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  LogIn,
  LogOut,
  Users,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  History,
  X,
  Download,
  Building2,
  CreditCard,
  ArrowUpRight,
  UserPlus,
  Clock,
  AlertTriangle,
  Layers,
  Moon,
  CheckCircle2,
} from 'lucide-react';
import { DashboardStats, KpiMetricKey, Visitor, UserRole } from '@/types';
import { apiRequest, downloadVisitorsCsv } from '@/lib/api';
import { VisitorTable } from './VisitorTable';

interface DashboardViewProps {
  stats: DashboardStats | null;
  userRole: UserRole;
  onRefreshStats: () => void;
  onNavigateToCheckIn: () => void;
  onNavigateToReports: () => void;
}

interface KpiCardDef {
  key: KpiMetricKey;
  label: string;
  subtitle: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
}

export function DashboardView({
  stats,
  userRole,
  onRefreshStats,
  onNavigateToCheckIn,
  onNavigateToReports,
}: DashboardViewProps) {
  const [selectedMetric, setSelectedMetric] = useState<KpiCardDef | null>(null);
  const [selectedFloorFilter, setSelectedFloorFilter] = useState<number | null>(null);
  const [drillVisitors, setDrillVisitors] = useState<Visitor[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [quietTab, setQuietTab] = useState<'no_visitors' | 'no_cards'>('no_visitors');
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const kpiCards: KpiCardDef[] = [
    {
      key: 'today_checkin',
      label: "Today's Check-In",
      subtitle: 'Total entered today',
      value: stats?.kpis.todayCheckIn ?? 0,
      icon: LogIn,
    },
    {
      key: 'today_checkout',
      label: "Today's Check-Out",
      subtitle: 'Total exited today',
      value: stats?.kpis.todayCheckOut ?? 0,
      icon: LogOut,
    },
    {
      key: 'currently_inside',
      label: 'Currently Inside',
      subtitle: 'Active visitors in building',
      value: stats?.kpis.currentlyInside ?? 0,
      icon: Users,
    },
    {
      key: 'today_total',
      label: "Today's Total Visitors",
      subtitle: 'All visitor activity today',
      value: stats?.kpis.todayTotal ?? 0,
      icon: CalendarCheck,
    },
    {
      key: 'weekly',
      label: 'Weekly Visitors',
      subtitle: 'Checked in this week',
      value: stats?.kpis.weeklyVisitors ?? 0,
      icon: CalendarDays,
    },
    {
      key: 'monthly',
      label: 'Monthly Visitors',
      subtitle: 'Checked in this month',
      value: stats?.kpis.monthlyVisitors ?? 0,
      icon: CalendarRange,
    },
    {
      key: 'all_time',
      label: 'All-Time Total Visitors',
      subtitle: 'Complete building history',
      value: stats?.kpis.allTimeTotal ?? 0,
      icon: History,
    },
  ];

  const fetchDrillVisitors = useCallback(async (metricKey: KpiMetricKey, floorFilter: number | null) => {
    const res = await apiRequest<{ visitors: Visitor[] }>(`/visitors?metric=${metricKey}`);
    const filtered =
      floorFilter !== null
        ? res.visitors.filter((v) => v.floorNumber === floorFilter)
        : res.visitors;
    setDrillVisitors(filtered);
  }, []);

  const openDrillDown = useCallback(
    async (card: KpiCardDef, floorFilter: number | null = null) => {
      setSelectedMetric(card);
      setSelectedFloorFilter(floorFilter);
      setDrillLoading(true);
      try {
        await fetchDrillVisitors(card.key, floorFilter);
      } finally {
        setDrillLoading(false);
      }
    },
    [fetchDrillVisitors]
  );

  const handleDrillCheckOut = async (visitorId: number) => {
    await apiRequest(`/visitors/${visitorId}/check-out`, { method: 'PATCH' });
    onRefreshStats();
    if (selectedMetric) {
      await fetchDrillVisitors(selectedMetric.key, selectedFloorFilter);
    }
  };

  const handleDrillDelete = async (visitorId: number) => {
    if (!window.confirm('Delete this visitor log permanently?')) return;
    await apiRequest(`/visitors/${visitorId}`, { method: 'DELETE' });
    onRefreshStats();
    if (selectedMetric) {
      await fetchDrillVisitors(selectedMetric.key, selectedFloorFilter);
    }
  };

  // Building hours: 09:00 AM - 06:00 PM
  const currentlyInsideCount = stats?.kpis.currentlyInside ?? 0;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const openMinutes = 9 * 60;
  const closeMinutes = 18 * 60;
  const minsUntilClose = closeMinutes - currentMinutes;

  const formatDuration = (totalMins: number) => {
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  };

  let closingBannerTone: 'normal' | 'warning' | 'alert' = 'normal';
  let closingHeadline = '';
  let closingSubtext = '';

  if (currentMinutes < openMinutes) {
    closingBannerTone = currentlyInsideCount > 0 ? 'warning' : 'normal';
    closingHeadline = `Pre-Opening • Opens in ${formatDuration(openMinutes - currentMinutes)} (9:00 AM)`;
    closingSubtext = `${currentlyInsideCount} visitor(s) currently inside`;
  } else if (minsUntilClose > 0) {
    closingBannerTone = minsUntilClose <= 60 && currentlyInsideCount > 0 ? 'warning' : 'normal';
    closingHeadline = `Closing in ${formatDuration(minsUntilClose)} (6:00 PM)`;
    closingSubtext = `${currentlyInsideCount} visitor(s) still inside`;
  } else if (currentlyInsideCount > 0) {
    closingBannerTone = 'alert';
    closingHeadline = 'After-Hours Alert • Office hours ended (6:00 PM)';
    closingSubtext = `${currentlyInsideCount} visitor(s) still checked in`;
  } else {
    closingBannerTone = 'normal';
    closingHeadline = 'After-Hours • Building closed (6:00 PM)';
    closingSubtext = 'All visitors checked out for the day';
  }

  const currentlyInsideCard = kpiCards[2];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Building Operations Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Real-time analytics for AYAL Crop Limited. Click any KPI card to inspect
            the exact visitor list.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {(userRole === 'Admin' || userRole === 'Corporate User') && (
            <button
              type="button"
              onClick={onNavigateToReports}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
            >
              Full History &amp; Export
            </button>
          )}
          {userRole !== 'Corporate User' && (
            <button
              type="button"
              onClick={onNavigateToCheckIn}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition"
            >
              <UserPlus className="w-4 h-4" />
              Check-In Guest
            </button>
          )}
        </div>
      </div>

      {/* Building Closing / After-Hours Countdown Banner */}
      <div
        className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          closingBannerTone === 'alert'
            ? 'bg-rose-50 border-rose-200 text-rose-900'
            : closingBannerTone === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-slate-50 border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`p-2 rounded-lg ${
              closingBannerTone === 'alert'
                ? 'bg-rose-100 text-rose-600'
                : closingBannerTone === 'warning'
                  ? 'bg-amber-100 text-amber-600'
                  : 'bg-white text-brand-primary border border-slate-200'
            }`}
          >
            {closingBannerTone === 'alert' ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <Clock className="w-4 h-4" />
            )}
          </div>
          <div>
            <p className="text-sm font-semibold">{closingHeadline}</p>
            <p
              className={`text-xs ${
                closingBannerTone === 'alert'
                  ? 'text-rose-700'
                  : closingBannerTone === 'warning'
                    ? 'text-amber-700'
                    : 'text-slate-500'
              }`}
            >
              {closingSubtext} • Local time:{' '}
              {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        </div>

        {currentlyInsideCount > 0 && (
          <button
            type="button"
            onClick={() => openDrillDown(currentlyInsideCard)}
            className={`self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              closingBannerTone === 'alert'
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : closingBannerTone === 'warning'
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            Inspect Inside ({currentlyInsideCount})
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 7 Clickable KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isSelected = selectedMetric?.key === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => openDrillDown(card)}
              className={`group text-left p-5 rounded-xl border transition-all duration-150 shadow-sm hover:shadow-md hover:-translate-y-0.5 ${
                isSelected
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-brand-primary/40'
              }`}
            >
              <div className="flex items-start justify-between">
                <div
                  className={`p-2.5 rounded-lg ${
                    isSelected
                      ? 'bg-white/15 text-white'
                      : 'bg-brand-primary-light text-brand-primary'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium opacity-75 group-hover:opacity-100 ${
                    isSelected ? 'text-white' : 'text-brand-primary'
                  }`}
                >
                  View list
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="mt-4">
                <p className="text-3xl font-bold tracking-tight">{card.value}</p>
                <p
                  className={`text-sm font-semibold mt-1 ${
                    isSelected ? 'text-white' : 'text-slate-800'
                  }`}
                >
                  {card.label}
                </p>
                <p
                  className={`text-xs mt-0.5 ${
                    isSelected ? 'text-white/75' : 'text-slate-500'
                  }`}
                >
                  {card.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Building Capacity & Pass Card Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Corporate Tower
            </p>
            <h3 className="text-lg font-bold text-slate-900">
              {stats?.building.activeOffices ?? 0} Active Tenant Offices
            </h3>
            <p className="text-sm text-slate-500">
              All building floors configured with company-wise visitor pass routing.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-brand-primary-subtle text-brand-primary">
            <Building2 className="w-7 h-7" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
          <div className="space-y-1 flex-1 pr-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Physical Visitor Pass Inventory
            </p>
            <h3 className="text-lg font-bold text-slate-900">
              {stats?.building.availableCards ?? 0} of {stats?.building.totalCards ?? 50} Cards
              Available
            </h3>
            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-2">
              <div
                className="bg-brand-primary h-full rounded-full transition-all"
                style={{
                  width: `${
                    stats
                      ? Math.round(
                          ((stats.building.totalCards - stats.building.availableCards) /
                            stats.building.totalCards) *
                            100
                        )
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-brand-primary-subtle text-brand-primary">
            <CreditCard className="w-7 h-7" />
          </div>
        </div>
      </div>

      {/* Building & Tenant Insights: Visual Floor Stack + Quiet Offices */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Visual Building Floor Stack */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-brand-primary-subtle text-brand-primary">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Visual Building Floor Stack
                </h3>
                <p className="text-xs text-slate-500">
                  Top-to-bottom live occupancy across all {stats?.building.totalFloors ?? 19} floors
                </p>
              </div>
            </div>
            <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
              Click active floor to view visitors
            </span>
          </div>

          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {(stats?.floorStack ?? []).map((floor) => {
              const hasVisitors = floor.insideVisitorsCount > 0;
              const maxVisitorsOnAnyFloor = Math.max(
                1,
                ...(stats?.floorStack ?? []).map((f) => f.insideVisitorsCount)
              );
              const barPercent = hasVisitors
                ? Math.max(12, Math.round((floor.insideVisitorsCount / maxVisitorsOnAnyFloor) * 100))
                : 0;

              return (
                <button
                  key={floor.floorNumber}
                  type="button"
                  disabled={!hasVisitors}
                  onClick={() => hasVisitors && openDrillDown(currentlyInsideCard, floor.floorNumber)}
                  title={
                    floor.officeNames.length > 0
                      ? `Offices: ${floor.officeNames.join(', ')}`
                      : 'No active offices on this floor'
                  }
                  className={`w-full text-left flex items-center gap-3 px-3 py-2 rounded-lg border transition ${
                    hasVisitors
                      ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50 cursor-pointer'
                      : 'bg-slate-50/60 border-slate-100 cursor-default'
                  }`}
                >
                  <span
                    className={`w-9 text-center py-0.5 rounded text-xs font-bold shrink-0 ${
                      hasVisitors
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    F{floor.floorNumber}
                  </span>

                  <div className="min-w-[110px] sm:min-w-[140px]">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {floor.label}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {floor.activeOfficesCount}{' '}
                      {floor.activeOfficesCount === 1 ? 'active office' : 'active offices'}
                    </p>
                  </div>

                  <div className="flex-1 hidden sm:block">
                    <div className="w-full h-2 bg-slate-200/70 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{ width: `${barPercent}%` }}
                      />
                    </div>
                  </div>

                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                      hasVisitors
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {floor.insideVisitorsCount} inside
                  </span>
                </button>
              );
            })}
            {(!stats?.floorStack || stats.floorStack.length === 0) && (
              <p className="text-xs text-slate-400 py-8 text-center">
                Floor stack data will appear once building floors are loaded.
              </p>
            )}
          </div>
        </div>

        {/* Quiet / Zero-Activity Offices */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <div className="flex items-center gap-2.5 mb-3">
            <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
              <Moon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Quiet / Zero-Activity Offices
              </h3>
              <p className="text-xs text-slate-500">
                Active tenants with no check-ins today or no pass cards
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg mb-3">
            <button
              type="button"
              onClick={() => setQuietTab('no_visitors')}
              className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-semibold transition ${
                quietTab === 'no_visitors'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              No Visitors Today ({stats?.quietOffices?.noVisitorsToday.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setQuietTab('no_cards')}
              className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-semibold transition ${
                quietTab === 'no_cards'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              No Cards ({stats?.quietOffices?.noCardsAssigned.length ?? 0})
            </button>
          </div>

          <div className="space-y-2 max-h-[365px] overflow-y-auto pr-1 flex-1">
            {quietTab === 'no_visitors' ? (
              (stats?.quietOffices?.noVisitorsToday ?? []).length > 0 ? (
                stats!.quietOffices!.noVisitorsToday.map((office) => (
                  <div
                    key={office.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-100 bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {office.companyName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Floor {office.floorNumber}
                        {office.suiteNumber ? ` • Suite ${office.suiteNumber}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600 shrink-0">
                      0 today
                    </span>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mb-2" />
                  <p className="text-xs font-semibold text-slate-700">
                    Every active office had visitors today!
                  </p>
                </div>
              )
            ) : (stats?.quietOffices?.noCardsAssigned ?? []).length > 0 ? (
              stats!.quietOffices!.noCardsAssigned.map((office) => (
                <div
                  key={office.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-amber-100 bg-amber-50/60"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {office.companyName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Floor {office.floorNumber}
                      {office.suiteNumber ? ` • Suite ${office.suiteNumber}` : ''}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">
                    0 cards
                  </span>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mb-2" />
                <p className="text-xs font-semibold text-slate-700">
                  All active offices have visitor pass cards assigned.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPI Drill-Down Modal */}
      {selectedMetric && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedMetric.label}
                  {selectedFloorFilter !== null ? ` — Floor ${selectedFloorFilter}` : ''}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedMetric.subtitle} • {drillVisitors.length} record(s)
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => downloadVisitorsCsv(`metric=${selectedMetric.key}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMetric(null);
                    setSelectedFloorFilter(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              <VisitorTable
                visitors={drillVisitors}
                userRole={userRole}
                onCheckOut={handleDrillCheckOut}
                onDelete={userRole === 'Admin' ? handleDrillDelete : undefined}
                loading={drillLoading}
                emptyMessage={`No visitors found for "${selectedMetric.label}".`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
