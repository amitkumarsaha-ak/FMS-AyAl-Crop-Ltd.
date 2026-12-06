'use client';

import React from 'react';
import { LogOut, Trash2, CreditCard, Building } from 'lucide-react';
import { formatCompanyCardLabel } from '@/lib/cardFormat';
import { Visitor, UserRole } from '@/types';

interface VisitorTableProps {
  visitors: Visitor[];
  userRole: UserRole;
  onCheckOut: (visitorId: number) => void;
  onDelete?: (visitorId: number) => void;
  loading?: boolean;
  emptyMessage?: string;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function VisitorTable({
  visitors,
  userRole,
  onCheckOut,
  onDelete,
  loading = false,
  emptyMessage = 'No visitor records match the current filter.',
}: VisitorTableProps) {
  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading visitor records...
      </div>
    );
  }

  if (visitors.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-3">Visitor</th>
            <th className="px-4 py-3">Purpose &amp; Company</th>
            <th className="px-4 py-3">Destination</th>
            <th className="px-4 py-3">Pass Card</th>
            <th className="px-4 py-3">Check-In / Out</th>
            {userRole !== 'Front Desk Officer' && <th className="px-4 py-3">Added By</th>}
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {visitors.map((v) => (
            <tr key={v.id} className="hover:bg-slate-50/70 transition">
              <td className="px-4 py-3 whitespace-nowrap">
                <p className="font-semibold text-slate-900">{v.fullName}</p>
                <p className="text-xs text-slate-500">{v.phone}</p>
              </td>
              <td className="px-4 py-3">
                <p className="text-slate-800 font-medium">{v.designationCompany}</p>
                <p className="text-xs text-slate-500">{v.purposeOfVisit}</p>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <div className="flex items-center gap-1.5 text-slate-800 font-medium">
                  <Building className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                  <span>Floor {v.floorNumber}</span>
                </div>
                <p className="text-xs text-slate-500 truncate max-w-[200px]">{v.officeName}</p>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-mono text-xs font-semibold">
                  <CreditCard className="w-3.5 h-3.5 text-brand-primary" />
                  {v.cardSeq != null
                    ? formatCompanyCardLabel(v.officeName, v.cardSeq)
                    : `#${v.cardNumber}`}
                </span>
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600 space-y-0.5">
                <p>
                  <span className="text-slate-400">In:</span> {formatDateTime(v.checkInAt)}
                </p>
                <p>
                  <span className="text-slate-400">Out:</span> {formatDateTime(v.checkOutAt)}
                </p>
              </td>
              {userRole !== 'Front Desk Officer' && (
                <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                  {v.addedByName}
                </td>
              )}
              <td className="px-4 py-3 whitespace-nowrap">
                {v.status === 'Checked-In' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    Inside
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                    Checked-Out
                  </span>
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-right">
                <div className="inline-flex items-center gap-2">
                  {v.status === 'Checked-In' && userRole !== 'Corporate User' && (
                    <button
                      type="button"
                      onClick={() => onCheckOut(v.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition shadow-sm"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Check-Out
                    </button>
                  )}
                  {userRole === 'Admin' && onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(v.id)}
                      title="Delete historical log (Admin only)"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
