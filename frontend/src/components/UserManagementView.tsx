'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Shield, KeyRound, Edit2, Trash2, CheckCircle2, AlertCircle, X, Building2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { Office, User, UserRole } from '@/types';

interface UserManagementViewProps {
  currentUserId: number;
}

export function UserManagementView({ currentUserId }: UserManagementViewProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [loading, setLoading] = useState(true);

  // Add User Form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('Front Desk Officer');
  const [selectedOfficeIds, setSelectedOfficeIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Edit Modal (includes Reset Password)
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editNewPassword, setEditNewPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, officesRes] = await Promise.all([
        apiRequest<{ users: User[] }>('/users'),
        apiRequest<{ offices: Office[] }>('/offices?status=Active'),
      ]);
      setUsers(usersRes.users);
      setOffices(officesRes.offices);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const toggleCreateOffice = (id: number) => {
    setSelectedOfficeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleEditOffice = (id: number) => {
    if (!editingUser) return;
    const current =
      editingUser.officeIds ?? (editingUser.officeId ? [editingUser.officeId] : []);
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    setEditingUser({
      ...editingUser,
      officeIds: next,
      officeId: next[0] ?? null,
    });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Initial password and confirm password do not match.' });
      return;
    }

    if (role === 'Corporate User' && selectedOfficeIds.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Please select at least one company/floor for the Corporate User account.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          confirmPassword,
          role,
          officeIds: role === 'Corporate User' ? selectedOfficeIds : [],
        }),
      });
      setFeedback({ type: 'success', text: res.message });
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setConfirmPassword('');
      setRole('Front Desk Officer');
      setSelectedOfficeIds([]);
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create user',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (target: User) => {
    setFeedback(null);
    const nextStatus = target.status === 'Active' ? 'Disabled' : 'Active';
    try {
      const res = await apiRequest<{ message: string }>(`/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback({ type: 'success', text: res.message });
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update status',
      });
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFeedback(null);

    const editOfficeIds =
      editingUser.officeIds ?? (editingUser.officeId ? [editingUser.officeId] : []);

    if (editingUser.role === 'Corporate User' && editOfficeIds.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Please select at least one company/floor for the Corporate User account.',
      });
      return;
    }

    if (editNewPassword && editNewPassword.length < 6) {
      setFeedback({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }

    setSavingEdit(true);
    try {
      const res = await apiRequest<{ message: string }>(`/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editingUser.fullName,
          email: editingUser.email,
          phone: editingUser.phone,
          role: editingUser.role,
          officeIds: editingUser.role === 'Corporate User' ? editOfficeIds : [],
          status: editingUser.status,
        }),
      });

      let successText = res.message;
      if (editNewPassword.trim()) {
        await apiRequest<{ message: string }>(`/users/${editingUser.id}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({ newPassword: editNewPassword }),
        });
        successText = 'User updated and password reset successfully';
      }

      setFeedback({ type: 'success', text: successText });
      setEditingUser(null);
      setEditNewPassword('');
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update user',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteUser = async (target: User) => {
    if (target.id === currentUserId) return;
    if (
      !window.confirm(
        `Delete ${target.fullName} (${target.email}) permanently? They will no longer be able to log in.`
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/users/${target.id}`, {
        method: 'DELETE',
      });
      setFeedback({ type: 'success', text: res.message });
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to delete user',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          User Management
        </h1>
        <p className="text-sm text-slate-500">
          Provision staff accounts, assign RBAC roles, toggle account status, and reset passwords.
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

      {/* Add User Form */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <div className="p-2 rounded-lg bg-brand-primary-light text-brand-primary">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Create Staff Account</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter Full Name"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter Email"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone *</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter Phone Number"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Initial Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter Password"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Confirm Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Enter Password"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Role *</label>
            <select
              value={role}
              onChange={(e) => {
                const nextRole = e.target.value as UserRole;
                setRole(nextRole);
                if (nextRole !== 'Corporate User') setSelectedOfficeIds([]);
              }}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
            >
              <option value="Front Desk Officer">Front Desk Officer</option>
              <option value="Admin">Admin</option>
              <option value="Corporate User">Corporate User</option>
            </select>
          </div>
          {role === 'Corporate User' && (
            <div className="sm:col-span-2 lg:col-span-3">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Company / Floors * ({selectedOfficeIds.length} selected)
                </label>
                {selectedOfficeIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedOfficeIds([])}
                    className="text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    Clear selection
                  </button>
                )}
              </div>
              {offices.length === 0 ? (
                <p className="text-xs text-amber-600 p-3 rounded-lg border border-amber-200 bg-amber-50">
                  No active companies found. Add companies in Office Directory first.
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-300 p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 bg-slate-50/50">
                  {offices.map((o) => {
                    const checked = selectedOfficeIds.includes(o.id);
                    return (
                      <label
                        key={o.id}
                        className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition select-none ${checked
                          ? 'bg-brand-primary-light/60 border-brand-primary text-slate-900 font-medium'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCreateOffice(o.id)}
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-brand-primary focus:ring-brand-primary"
                        />
                        <span className="leading-snug">
                          <span className="font-semibold">Floor {o.floorNumber}</span> — {o.companyName}
                          {o.suiteNumber ? ` (Suite ${o.suiteNumber})` : ''}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
          >
            <UserPlus className="w-4 h-4" />
            {submitting ? 'Creating...' : 'Create User Account'}
          </button>
        </div>
      </form>

      {/* User List Mobile Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading users...
          </div>
        ) : (
          users.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{u.fullName}</p>
                  <p className="text-xs text-slate-500 truncate">{u.email}</p>
                </div>
                <button
                  type="button"
                  disabled={u.id === currentUserId}
                  onClick={() => handleToggleStatus(u)}
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 transition ${u.status === 'Active'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                    } disabled:opacity-60 disabled:cursor-not-allowed`}
                >
                  {u.status}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-slate-400">Username</p>
                  <p className="font-mono text-slate-700 truncate">{u.username}</p>
                </div>
                <div>
                  <p className="text-slate-400">Phone</p>
                  <p className="text-slate-600 truncate">{u.phone}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${u.role === 'Admin'
                    ? 'bg-brand-primary-light text-brand-primary border border-brand-primary/20'
                    : u.role === 'Corporate User'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-sky-50 text-sky-700 border border-sky-200'
                    }`}
                >
                  <Shield className="w-3 h-3" />
                  {u.role}
                </span>

                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUser({ ...u });
                      setEditNewPassword('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={u.id === currentUserId}
                    onClick={() => handleDeleteUser(u)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-medium text-red-600 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* User List Table (Tablet / Laptop / Desktop) */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Staff Member</th>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  Loading users...
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{u.fullName}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{u.username}</td>
                  <td className="px-4 py-3 text-slate-600">{u.phone}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${u.role === 'Admin'
                          ? 'bg-brand-primary-light text-brand-primary border border-brand-primary/20'
                          : u.role === 'Corporate User'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-sky-50 text-sky-700 border border-sky-200'
                          }`}
                      >
                        <Shield className="w-3 h-3" />
                        {u.role}
                      </span>
                      {u.role === 'Corporate User' && (u.officeNames?.length || u.officeName) && (
                        <div className="flex flex-col gap-0.5">
                          {(u.officeNames && u.officeNames.length > 0
                            ? u.officeNames
                            : u.officeName
                              ? [u.officeName]
                              : []
                          ).map((name, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 text-xs text-slate-500"
                            >
                              <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                              {name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      disabled={u.id === currentUserId}
                      onClick={() => handleToggleStatus(u)}
                      title={
                        u.id === currentUserId
                          ? 'Cannot disable your own active account'
                          : 'Click to toggle status'
                      }
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold transition ${u.status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                        } disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      {u.status}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUser({ ...u });
                          setEditNewPassword('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={u.id === currentUserId}
                        onClick={() => handleDeleteUser(u)}
                        title={
                          u.id === currentUserId
                            ? 'Cannot delete your own active account'
                            : 'Delete user permanently'
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-medium text-red-600 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">Edit Staff Account</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingUser.fullName}
                  onChange={(e) => setEditingUser({ ...editingUser, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={editingUser.email}
                  onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  value={editingUser.phone}
                  onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                <select
                  value={editingUser.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setEditingUser({
                      ...editingUser,
                      role: nextRole,
                      officeId: nextRole === 'Corporate User' ? editingUser.officeId ?? null : null,
                      officeIds:
                        nextRole === 'Corporate User'
                          ? editingUser.officeIds ??
                          (editingUser.officeId ? [editingUser.officeId] : [])
                          : [],
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="Front Desk Officer">Front Desk Officer</option>
                  <option value="Admin">Admin</option>
                  <option value="Corporate User">Corporate User</option>
                </select>
              </div>
              {editingUser.role === 'Corporate User' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company / Floors * (
                    {(
                      editingUser.officeIds ??
                      (editingUser.officeId ? [editingUser.officeId] : [])
                    ).length}{' '}
                    selected)
                  </label>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-300 p-2 space-y-1.5 bg-slate-50/50">
                    {offices.map((o) => {
                      const currentIds =
                        editingUser.officeIds ??
                        (editingUser.officeId ? [editingUser.officeId] : []);
                      const checked = currentIds.includes(o.id);
                      return (
                        <label
                          key={o.id}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition select-none ${checked
                            ? 'bg-brand-primary-light/60 border-brand-primary text-slate-900 font-medium'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                            }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEditOffice(o.id)}
                            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-brand-primary focus:ring-brand-primary"
                          />
                          <span>
                            <span className="font-semibold">Floor {o.floorNumber}</span> —{' '}
                            {o.companyName}
                            {o.suiteNumber ? ` (Suite ${o.suiteNumber})` : ''}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="pt-2 border-t border-slate-100">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-brand-primary" />
                  Reset Password (Optional)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editNewPassword}
                  onChange={(e) => setEditNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingUser(null);
                  setEditNewPassword('');
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
