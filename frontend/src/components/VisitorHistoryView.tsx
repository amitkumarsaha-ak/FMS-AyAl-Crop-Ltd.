'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Download, Filter, RotateCcw } from 'lucide-react';
import { apiRequest, downloadVisitorsCsv } from '@/lib/api';
import { Visitor, UserRole } from '@/types';
import { VisitorTable } from './VisitorTable';

interface VisitorHistoryViewProps {
  userRole: UserRole;
  initialSearch?: string;
  onDataChanged: () => void;
}

export function VisitorHistoryView({
  userRole,
  initialSearch = '',
  onDataChanged,
}: VisitorHistoryViewProps) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [name, setName] = useState(initialSearch);
  const [phone, setPhone] = useState('');
  const [office, setOffice] = useState('');
  const [addedBy, setAddedBy] = useState('');
  const [status, setStatus] = useState('');

  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [addedByOptions, setAddedByOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ visitors: Visitor[] }>('/visitors')
      .then((res) => {
        if (!active) return;
        const names = Array.from(
          new Set(
            res.visitors
              .map((v) => v.addedByName?.trim())
              .filter((n): n is string => Boolean(n))
          )
        ).sort((a, b) => a.localeCompare(b));
        setAddedByOptions(names);
      })
      .catch(() => {
        // Ignore dropdown preload errors; main table fetch handles errors
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (initialSearch) {
      setName(initialSearch);
    }
  }, [initialSearch]);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (name.trim()) params.set('name', name.trim());
    if (phone.trim()) params.set('phone', phone.trim());
    if (office.trim()) params.set('office', office.trim());
    if (addedBy.trim()) params.set('addedBy', addedBy.trim());
    if (status) params.set('status', status);
    return params.toString();
  }, [startDate, endDate, name, phone, office, addedBy, status]);

  const fetchVisitors = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString();
      const res = await apiRequest<{ visitors: Visitor[] }>(`/visitors${qs ? `?${qs}` : ''}`);
      setVisitors(res.visitors);
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchVisitors();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchVisitors]);

  const handleCheckOut = async (visitorId: number) => {
    await apiRequest(`/visitors/${visitorId}/check-out`, { method: 'PATCH' });
    await fetchVisitors();
    onDataChanged();
  };

  const handleDelete = async (visitorId: number) => {
    if (!window.confirm('Delete this visitor log permanently?')) return;
    await apiRequest(`/visitors/${visitorId}`, { method: 'DELETE' });
    await fetchVisitors();
    onDataChanged();
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadVisitorsCsv(buildQueryString());
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setStartDate('');
    setEndDate('');
    setName('');
    setPhone('');
    setOffice('');
    setAddedBy('');
    setStatus('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Visitor Logs &amp; Reports
          </h1>
          <p className="text-sm text-slate-500">
            Search, filter, and export complete historical visitor records across the building.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Exporting...' : 'Export to CSV / Excel'}
        </button>
      </div>

      {/* Comprehensive Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Filter className="w-4 h-4 text-brand-primary" />
            Advanced Search &amp; Filters
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Visitor Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Search visitor name..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Phone Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Search phone..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Office / Company Name
            </label>
            <input
              type="text"
              value={office}
              onChange={(e) => setOffice(e.target.value)}
              placeholder="Tenant office or visitor company..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Added By</label>
            <select
              value={addedBy}
              onChange={(e) => setAddedBy(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            >
              <option value="">All Staff</option>
              {addedByOptions.map((staffName) => (
                <option key={staffName} value={staffName}>
                  {staffName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            >
              <option value="">All Statuses</option>
              <option value="Checked-In">Currently Inside</option>
              <option value="Checked-Out">Checked-Out</option>
            </select>
          </div>
          <div className="flex items-end">
            <div className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
              <span>Matching Records</span>
              <span className="font-bold text-slate-900 text-sm">{visitors.length}</span>
            </div>
          </div>
        </div>
      </div>

      <VisitorTable
        visitors={visitors}
        userRole={userRole}
        onCheckOut={handleCheckOut}
        onDelete={userRole === 'Admin' ? handleDelete : undefined}
        loading={loading}
      />
    </div>
  );
}
