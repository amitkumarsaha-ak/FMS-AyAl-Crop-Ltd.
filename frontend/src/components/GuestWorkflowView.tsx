'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Clock,
  UserCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { Office, VisitorCard, Visitor, User } from '@/types';
import { VisitorTable } from './VisitorTable';

interface GuestWorkflowViewProps {
  currentUser: User;
  onDataChanged: () => void;
}

const LEGAL_SUFFIXES = new Set([
  'plc',
  'ltd',
  'ltd.',
  'limited',
  'pvt',
  'pvt.',
  '(pvt.)',
  '(pvt)',
  'inc',
  'inc.',
  'corp',
  'corp.',
  '&',
]);

function getCompanyCardPrefix(companyName: string): string {
  const words = companyName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'CARD';
  if (words.length === 1) return words[0].toUpperCase();

  const meaningful = words.filter((w) => !LEGAL_SUFFIXES.has(w.toLowerCase()));
  const source = meaningful.length > 0 ? meaningful : words;
  return source.map((w) => w.replace(/[^a-zA-Z0-9]/g, '').charAt(0).toUpperCase()).join('') || 'CARD';
}

export function GuestWorkflowView({ currentUser, onDataChanged }: GuestWorkflowViewProps) {
  const [offices, setOffices] = useState<Office[]>([]);
  const [availableCards, setAvailableCards] = useState<Array<VisitorCard & { cardIndex: number }>>([]);
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [listFilter, setListFilter] = useState<'Checked-In' | 'ALL'>('Checked-In');

  // Form fields (Phone first, Full Name + additional names, Purpose optional, Company -> Company Cards)
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [additionalNames, setAdditionalNames] = useState<string[]>([]);
  const [purposeOfVisit, setPurposeOfVisit] = useState('');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [cardId, setCardId] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [loadingCards, setLoadingCards] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [loadingList, setLoadingList] = useState(true);

  const loadMetadataAndVisitors = useCallback(async () => {
    setLoadingList(true);
    try {
      const [officesRes, visitorsRes] = await Promise.all([
        apiRequest<{ offices: Office[] }>('/offices?status=Active'),
        apiRequest<{ visitors: Visitor[] }>(
          listFilter === 'Checked-In' ? '/visitors?status=Checked-In' : '/visitors'
        ),
      ]);
      setOffices(officesRes.offices);
      setVisitors(visitorsRes.visitors);
    } finally {
      setLoadingList(false);
    }
  }, [listFilter]);

  useEffect(() => {
    loadMetadataAndVisitors();
  }, [loadMetadataAndVisitors]);

  const loadCompanyCards = useCallback(async (companyId: string) => {
    if (!companyId) {
      setAvailableCards([]);
      setCardId('');
      return;
    }
    setLoadingCards(true);
    try {
      const cardsRes = await apiRequest<{ cards: VisitorCard[] }>(
        `/cards?officeId=${companyId}`
      );
      const available = cardsRes.cards
        .map((c, idx) => ({ ...c, cardIndex: idx + 1 }))
        .filter((c) => c.status === 'Available');
      setAvailableCards(available);
      setCardId(available.length > 0 ? String(available[0].id) : '');
    } finally {
      setLoadingCards(false);
    }
  }, []);

  useEffect(() => {
    loadCompanyCards(selectedCompanyId);
  }, [selectedCompanyId, loadCompanyCards]);

  const handleAddAdditionalName = () => {
    setAdditionalNames((prev) => [...prev, '']);
  };

  const handleUpdateAdditionalName = (index: number, value: string) => {
    setAdditionalNames((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const handleRemoveAdditionalName = (index: number) => {
    setAdditionalNames((prev) => prev.filter((_, i) => i !== index));
  };

  const selectedCompany = offices.find((o) => String(o.id) === selectedCompanyId);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!selectedCompanyId) {
      setFeedback({
        type: 'error',
        text: 'Please select a company first to view and choose its visitor pass card.',
      });
      return;
    }
    if (!cardId) {
      setFeedback({
        type: 'error',
        text: 'No available visitor pass cards for the selected company.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/visitors/check-in', {
        method: 'POST',
        body: JSON.stringify({
          phone: phone.trim(),
          fullName: fullName.trim(),
          additionalNames: additionalNames.map((n) => n.trim()).filter(Boolean),
          purposeOfVisit: purposeOfVisit.trim(),
          floorNumber: selectedCompany?.floorNumber,
          officeId: Number(selectedCompanyId),
          cardId: Number(cardId),
        }),
      });
      setFeedback({ type: 'success', text: res.message });
      setPhone('');
      setFullName('');
      setAdditionalNames([]);
      setPurposeOfVisit('');
      await Promise.all([loadMetadataAndVisitors(), loadCompanyCards(selectedCompanyId)]);
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to check in visitor',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async (visitorId: number) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/visitors/${visitorId}/check-out`, {
        method: 'PATCH',
      });
      setFeedback({ type: 'success', text: res.message });
      await Promise.all([loadMetadataAndVisitors(), loadCompanyCards(selectedCompanyId)]);
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to check out visitor',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Guest Check-In &amp; Check-Out
        </h1>
        <p className="text-sm text-slate-500">
          Register incoming visitors, select a company to issue its pass card, and process check-outs.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Check-In Form Card */}
      <form
        onSubmit={handleCheckIn}
        className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-brand-primary-light text-brand-primary">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">New Guest Check-In</h2>
              <p className="text-xs text-slate-500">
                Check-in timestamp and officer attribution are captured automatically.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-brand-primary" />
              Auto Timestamp
            </span>
            <span className="inline-flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-brand-primary" />
              Added by: <strong className="text-slate-700">{currentUser.fullName}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Phone Number First */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +880-1711-123456"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>

          {/* 2. Visitor Full Name with + button for additional names */}
          <div className="sm:col-span-2 lg:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Visitor Full Name *
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Tariqul Islam"
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
              />
              <button
                type="button"
                onClick={handleAddAdditionalName}
                title="Add additional visitor name"
                aria-label="Add additional visitor name"
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white transition shrink-0 shadow-sm"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {additionalNames.map((extraName, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="text"
                  value={extraName}
                  onChange={(e) => handleUpdateAdditionalName(index, e.target.value)}
                  placeholder={`Additional Visitor Name #${index + 2}`}
                  className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveAdditionalName(index)}
                  title="Delete additional visitor name"
                  aria-label="Delete additional visitor name"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* 3. Select Company (Company-wise Pass Cards) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Company *
            </label>
            <select
              required
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            >
              <option value="">-- Select Company --</option>
              {offices.map((o) => (
                <option key={o.id} value={o.id}>
                  Floor {o.floorNumber} - {o.companyName}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Company-wise Visiting Card */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Visiting Card (
              {selectedCompanyId ? `${availableCards.length} Available` : 'Select Company First'}) *
            </label>
            <select
              required
              disabled={!selectedCompanyId || loadingCards}
              value={cardId}
              onChange={(e) => setCardId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {!selectedCompanyId ? (
                <option value="">Select a company first...</option>
              ) : loadingCards ? (
                <option value="">Loading company cards...</option>
              ) : availableCards.length === 0 ? (
                <option value="">No available cards for this company</option>
              ) : (
                availableCards.map((c) => {
                  const prefix = selectedCompany
                    ? getCompanyCardPrefix(selectedCompany.companyName)
                    : 'CARD';
                  const num = String(c.cardIndex).padStart(2, '0');
                  return (
                    <option key={c.id} value={c.id}>
                      {prefix} -{num}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* 5. Purpose of Visit (Optional - NOT required) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Purpose of Visit (Optional)
            </label>
            <input
              type="text"
              value={purposeOfVisit}
              onChange={(e) => setPurposeOfVisit(e.target.value)}
              placeholder="e.g. Vendor Contract Meeting"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || !selectedCompanyId || !cardId}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <UserPlus className="w-4 h-4" />
            {submitting ? 'Checking In...' : 'Check In Visitor & Issue Card'}
          </button>
        </div>
      </form>

      {/* Active Visitors & Quick Check-Out */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {listFilter === 'Checked-In' ? 'Currently Inside Building' : 'All Recent Visitors'}
          </h2>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setListFilter('Checked-In')}
              className={`px-3 py-1.5 rounded-md transition ${
                listFilter === 'Checked-In'
                  ? 'bg-brand-primary text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Currently Inside
            </button>
            <button
              type="button"
              onClick={() => setListFilter('ALL')}
              className={`px-3 py-1.5 rounded-md transition ${
                listFilter === 'ALL'
                  ? 'bg-brand-primary text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Logs
            </button>
          </div>
        </div>

        <VisitorTable
          visitors={visitors}
          userRole={currentUser.role}
          onCheckOut={handleCheckOut}
          loading={loadingList}
          emptyMessage="No visitors are currently checked in."
        />
      </div>
    </div>
  );
}
