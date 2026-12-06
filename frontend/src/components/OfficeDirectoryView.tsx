'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Building2,
  Plus,
  Search,
  Edit2,
  Trash2,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatCompanyCardLabel } from '@/lib/cardFormat';
import { Office, UserRole, VisitorCard } from '@/types';

interface OfficeDirectoryViewProps {
  userRole: UserRole;
  onDataChanged: () => void;
}

export function OfficeDirectoryView({ userRole, onDataChanged }: OfficeDirectoryViewProps) {
  const [offices, setOffices] = useState<Office[]>([]);
  const [registeredFloors, setRegisteredFloors] = useState<number[]>([]);
  const [floorFilter, setFloorFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Register Office Form (Admin only)
  const [floorNumber, setFloorNumber] = useState<number>(1);
  const [companyNames, setCompanyNames] = useState<string[]>(['']);
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit Modal
  const [editingOffice, setEditingOffice] = useState<Office | null>(null);

  // Add Card Modal
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [selectedCardOfficeIds, setSelectedCardOfficeIds] = useState<number[]>([]);
  const [addCardCount, setAddCardCount] = useState<number>(5);
  const [existingCards, setExistingCards] = useState<VisitorCard[]>([]);
  const [loadingCompanyCards, setLoadingCompanyCards] = useState(false);
  const [addingCards, setAddingCards] = useState(false);
  const [deletingCardId, setDeletingCardId] = useState<number | null>(null);
  const [cardModalError, setCardModalError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const availableFloors = useMemo(
    () => Array.from({ length: 19 }, (_, idx) => idx + 1).filter((f) => !registeredFloors.includes(f)),
    [registeredFloors]
  );

  useEffect(() => {
    if (availableFloors.length > 0 && !availableFloors.includes(floorNumber)) {
      setFloorNumber(availableFloors[0]);
    }
  }, [availableFloors, floorNumber]);

  const fetchOffices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (floorFilter) params.set('floorNumber', floorFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      const res = await apiRequest<{ offices: Office[]; registeredFloors?: number[] }>(
        `/offices${qs ? `?${qs}` : ''}`
      );
      setOffices(res.offices);
      if (res.registeredFloors) {
        setRegisteredFloors(res.registeredFloors);
      }
    } finally {
      setLoading(false);
    }
  }, [floorFilter, search]);

  useEffect(() => {
    const t = setTimeout(fetchOffices, 150);
    return () => clearTimeout(t);
  }, [fetchOffices]);

  const loadCardsForCompanies = useCallback(async (officeIds: number[]) => {
    if (officeIds.length === 0) {
      setExistingCards([]);
      return;
    }
    setLoadingCompanyCards(true);
    try {
      const results = await Promise.all(
        officeIds.map((id) => apiRequest<{ cards: VisitorCard[] }>(`/cards?officeId=${id}`))
      );
      const uniqueMap = new Map<number, VisitorCard>();
      for (const res of results) {
        for (const card of res.cards) {
          uniqueMap.set(card.id, card);
        }
      }
      const sorted = Array.from(uniqueMap.values()).sort(
        (a, b) => (a.cardSeq ?? Number(a.cardNumber)) - (b.cardSeq ?? Number(b.cardNumber))
      );
      setExistingCards(sorted);
    } catch {
      setExistingCards([]);
    } finally {
      setLoadingCompanyCards(false);
    }
  }, []);

  useEffect(() => {
    if (cardModalOpen) {
      loadCardsForCompanies(selectedCardOfficeIds);
    }
  }, [cardModalOpen, selectedCardOfficeIds, loadCardsForCompanies]);

  const handleAddCompanyField = () => {
    setCompanyNames((prev) => [...prev, '']);
  };

  const handleUpdateCompanyField = (index: number, value: string) => {
    setCompanyNames((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const handleRemoveCompanyField = (index: number) => {
    setCompanyNames((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (availableFloors.length === 0) {
      setFeedback({
        type: 'error',
        text: 'All 19 floors are already registered. Delete a company first to re-register a floor.',
      });
      return;
    }

    const cleanedNames = companyNames.map((n) => n.trim()).filter((n) => n.length > 0);
    if (cleanedNames.length === 0) {
      setFeedback({ type: 'error', text: 'Please enter at least one company name.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/offices', {
        method: 'POST',
        body: JSON.stringify({
          floorNumber,
          companyNames: cleanedNames,
          contactPerson: contactPerson.trim(),
          contactPhone: contactPhone.trim(),
        }),
      });
      setFeedback({ type: 'success', text: res.message });
      setCompanyNames(['']);
      setContactPerson('');
      setContactPhone('');
      await fetchOffices();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to register office',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOffice) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/offices/${editingOffice.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          floorNumber: editingOffice.floorNumber,
          companyName: editingOffice.companyName,
          contactPerson: editingOffice.contactPerson,
          contactPhone: editingOffice.contactPhone,
        }),
      });
      setFeedback({ type: 'success', text: res.message });
      setEditingOffice(null);
      await fetchOffices();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update office',
      });
    }
  };

  const handleDeleteOffice = async (office: Office) => {
    if (
      !window.confirm(
        `Delete "${office.companyName}" (Floor ${office.floorNumber}) from Office Directory? Visitor history will NOT be deleted.`
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/offices/${office.id}`, {
        method: 'DELETE',
      });
      setFeedback({ type: 'success', text: res.message });
      await fetchOffices();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to delete office',
      });
    }
  };

  const openAddCardModal = (officeId?: number) => {
    setSelectedCardOfficeIds(officeId ? [officeId] : []);
    setAddCardCount(5);
    setCardModalError(null);
    setCardModalOpen(true);
  };

  const handleDeleteCard = async (cardId: number) => {
    setCardModalError(null);
    setDeletingCardId(cardId);
    try {
      await apiRequest<{ message: string }>(`/cards/${cardId}`, {
        method: 'DELETE',
      });
      await loadCardsForCompanies(selectedCardOfficeIds);
      await fetchOffices();
      onDataChanged();
    } catch (err) {
      setCardModalError(err instanceof ApiError ? err.message : 'Failed to delete visitor card');
    } finally {
      setDeletingCardId(null);
    }
  };

  const toggleCardOfficeSelection = (officeId: number) => {
    setSelectedCardOfficeIds((prev) =>
      prev.includes(officeId) ? prev.filter((id) => id !== officeId) : [...prev, officeId]
    );
  };

  const handleAddCardsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCardOfficeIds.length === 0) return;
    setFeedback(null);
    setAddingCards(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/offices/${selectedCardOfficeIds[0]}/cards`,
        {
          method: 'POST',
          body: JSON.stringify({
            count: addCardCount,
            officeIds: selectedCardOfficeIds,
          }),
        }
      );
      setFeedback({ type: 'success', text: res.message });
      setCardModalOpen(false);
      await fetchOffices();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to add visitor cards',
      });
      setCardModalError(err instanceof ApiError ? err.message : 'Failed to add visitor cards');
    } finally {
      setAddingCards(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Office Directory</h1>
        <p className="text-sm text-slate-500">
          Manage corporate tenants, floor-level office contacts, and company-wise visitor pass cards.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-sm ${feedback.type === 'success'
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

      {/* Admin Only: Register Office Form */}
      {userRole === 'Admin' && (
        <form
          onSubmit={handleRegister}
          className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="p-2 rounded-lg bg-brand-primary-light text-brand-primary">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Register New Office</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Floor Number *
              </label>
              <select
                value={availableFloors.length > 0 ? floorNumber : ''}
                onChange={(e) => setFloorNumber(Number(e.target.value))}
                disabled={availableFloors.length === 0}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary disabled:bg-slate-100 disabled:text-slate-500"
              >
                {availableFloors.length === 0 ? (
                  <option value="">All floors registered</option>
                ) : (
                  availableFloors.map((f) => (
                    <option key={f} value={f}>
                      Floor {f}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Office / Company Name *
              </label>
              {companyNames.map((name, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => handleUpdateCompanyField(index, e.target.value)}
                    placeholder={
                      index === 0
                        ? 'Enter Company Name'
                        : `Additional Company Name #${index + 1}`
                    }
                    className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                  />
                  {index === 0 && (
                    <button
                      type="button"
                      onClick={handleAddCompanyField}
                      title="Add another company on this floor"
                      aria-label="Add another company on this floor"
                      className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white transition shrink-0 shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                  {companyNames.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCompanyField(index)}
                      title="Remove company name"
                      aria-label="Remove company name"
                      className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contact Person Name
              </label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Enter Contact Number"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contact Phone
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Enter Phone Number"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || availableFloors.length === 0}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Registering...' : 'Register Office'}
            </button>
          </div>
        </form>
      )}

      {/* Search, Floor Filter & Add Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-center justify-between shadow-sm">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search office name or contact person..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
          />
        </div>

        <select
          value={floorFilter}
          onChange={(e) => setFloorFilter(e.target.value)}
          className="w-full sm:w-48 px-3.5 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
        >
          <option value="">All Floors</option>
          {Array.from({ length: 19 }, (_, idx) => idx + 1).map((f) => (
            <option key={f} value={String(f)}>
              Floor {f}
            </option>
          ))}
        </select>

        {userRole === 'Admin' && (
          <button
            type="button"
            disabled={offices.length === 0}
            onClick={() => openAddCardModal()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition disabled:opacity-50"
          >
            <CreditCard className="w-4 h-4" />
            Add Card
          </button>
        )}
      </div>

      {/* Office Directory Mobile Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading office directory...
          </div>
        ) : offices.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            No offices registered yet.
          </div>
        ) : (
          offices.map((office) => (
            <div
              key={office.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-brand-primary">
                    Floor {office.floorNumber}
                  </span>
                  <h3 className="font-semibold text-slate-900 truncate">{office.companyName}</h3>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                  <CreditCard className="w-3.5 h-3.5 text-brand-primary" />
                  {office.availableCardsCount ?? 0} / {office.totalCardsCount ?? 0}
                </span>
              </div>

              {userRole === 'Admin' && (office.contactPerson || office.contactPhone) && (
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <div>
                    <p className="text-slate-400">Contact Person</p>
                    <p className="truncate">{office.contactPerson || '—'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Phone</p>
                    <p className="truncate">{office.contactPhone || '—'}</p>
                  </div>
                </div>
              )}

              {userRole === 'Admin' && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openAddCardModal(office.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-brand-primary/30 bg-brand-primary-light/50 hover:bg-brand-primary-light text-xs font-semibold text-brand-primary transition"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Add Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingOffice({ ...office })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOffice(office)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-medium text-red-600 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Office Directory Table (Tablet / Laptop / Desktop) */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Floor</th>
              <th className="px-4 py-3">Office / Company Name</th>
              {userRole === 'Admin' && <th className="px-4 py-3">Contact Person</th>}
              {userRole === 'Admin' && <th className="px-4 py-3">Contact Phone</th>}
              <th className="px-4 py-3">Visitor Cards</th>
              {userRole === 'Admin' && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={userRole === 'Admin' ? 6 : 3}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  Loading office directory...
                </td>
              </tr>
            ) : offices.length === 0 ? (
              <tr>
                <td
                  colSpan={userRole === 'Admin' ? 6 : 3}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No offices registered yet.
                </td>
              </tr>
            ) : (
              offices.map((office) => (
                <tr key={office.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-4 py-3 whitespace-nowrap font-semibold text-brand-primary">
                    Floor {office.floorNumber}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">{office.companyName}</td>
                  {userRole === 'Admin' && (
                    <td className="px-4 py-3 text-slate-700">{office.contactPerson || '—'}</td>
                  )}
                  {userRole === 'Admin' && (
                    <td className="px-4 py-3 text-slate-600">{office.contactPhone || '—'}</td>
                  )}
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                      <CreditCard className="w-3.5 h-3.5 text-brand-primary" />
                      {office.availableCardsCount ?? 0} / {office.totalCardsCount ?? 0} available
                    </span>
                  </td>
                  {userRole === 'Admin' && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openAddCardModal(office.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-brand-primary/30 bg-brand-primary-light/50 hover:bg-brand-primary-light text-xs font-semibold text-brand-primary transition"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Add Card
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingOffice({ ...office })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOffice(office)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-medium text-red-600 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Office Modal */}
      {editingOffice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">Edit Office Details</h3>
              <button
                type="button"
                onClick={() => setEditingOffice(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Floor</label>
                <select
                  value={editingOffice.floorNumber}
                  onChange={(e) =>
                    setEditingOffice({ ...editingOffice, floorNumber: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {Array.from({ length: 19 }, (_, idx) => idx + 1).map((f) => (
                    <option key={f} value={f}>
                      Floor {f}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Office / Company Name
                </label>
                <input
                  type="text"
                  required
                  value={editingOffice.companyName}
                  onChange={(e) =>
                    setEditingOffice({ ...editingOffice, companyName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  value={editingOffice.contactPerson}
                  onChange={(e) =>
                    setEditingOffice({ ...editingOffice, contactPerson: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Phone
                </label>
                <input
                  type="tel"
                  value={editingOffice.contactPhone}
                  onChange={(e) =>
                    setEditingOffice({ ...editingOffice, contactPhone: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingOffice(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Card Modal (Company-wise) */}
      {cardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <form
            onSubmit={handleAddCardsSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-brand-primary" />
                <h3 className="text-lg font-bold text-slate-900">Add Company Visitor Cards</h3>
              </div>
              <button
                type="button"
                onClick={() => setCardModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Companies * ({selectedCardOfficeIds.length} selected)
                  </label>
                  {selectedCardOfficeIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCardOfficeIds([])}
                      className="text-xs text-slate-500 hover:text-slate-700 underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-300 bg-white divide-y divide-slate-100">
                  {offices.map((o) => {
                    const checked = selectedCardOfficeIds.includes(o.id);
                    return (
                      <label
                        key={o.id}
                        className={`flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer transition ${checked ? 'bg-brand-primary-light/40 text-slate-900 font-medium' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCardOfficeSelection(o.id)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-primary focus:ring-brand-primary/30"
                        />
                        <span className="truncate">
                          Floor {o.floorNumber} - {o.companyName}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Select multiple floors for the same company to share one set of visitor cards.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Existing Cards ({existingCards.length})
                </label>
                {cardModalError && (
                  <p className="mb-1.5 text-xs text-red-600 font-medium">{cardModalError}</p>
                )}
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 min-h-[44px] max-h-36 overflow-y-auto flex flex-wrap gap-1.5 items-center">
                  {loadingCompanyCards ? (
                    <span className="text-xs text-slate-500">Loading cards...</span>
                  ) : existingCards.length === 0 ? (
                    <span className="text-xs text-slate-500">No cards assigned yet.</span>
                  ) : (
                    existingCards.map((c, idx) => {
                      const cardOffice =
                        offices.find((o) => o.id === c.officeId) ??
                        offices.find((o) => o.id === selectedCardOfficeIds[0]);
                      const label = cardOffice
                        ? formatCompanyCardLabel(cardOffice.companyName, c.cardSeq ?? idx + 1)
                        : `#${String(c.cardSeq ?? idx + 1).padStart(2, '0')}`;
                      return (
                        <span
                          key={c.id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-semibold border ${c.status === 'Available'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                        >
                          <span>{label}</span>
                          {c.status !== 'In-Use' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCard(c.id)}
                              disabled={deletingCardId === c.id}
                              title={`Delete ${label}`}
                              aria-label={`Delete ${label}`}
                              className="ml-0.5 text-slate-400 hover:text-red-600 disabled:opacity-40 transition"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Number of New Cards to Add *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={50}
                  value={addCardCount}
                  onChange={(e) =>
                    setAddCardCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                  }
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCardModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingCards || selectedCardOfficeIds.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                {addingCards ? 'Adding...' : 'Add Cards'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
