'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { TopHeader } from '@/components/layout/TopHeader';
import { AppFooter } from '@/components/layout/AppFooter';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { AddEmployeeModal } from '@/components/admin/AddEmployeeModal';

export default function AdminPage() {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [users, setUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  // Password Reset Modal State
  const [resetUser, setResetUser] = useState<any | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  // Delete Confirm State
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  // 1. Verify Admin Access (Strict RBAC Protection)
  useEffect(() => {
    async function checkAdminAuth() {
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session || !session.user) {
          router.push('/login');
          return;
        }

        const userRole =
          session.user.user_metadata?.role || session.user.app_metadata?.role;
        const normalizedRole = userRole?.toString().toLowerCase();
        const isAdminUser =
          normalizedRole === 'admin' || normalizedRole === 'system admin';

        if (!isAdminUser) {
          router.push('/');
          return;
        }

        setIsAdmin(true);
        fetchUsers();
      } catch (err) {
        console.error('Auth verification error:', err);
        router.push('/');
      }
    }

    checkAdminAuth();
  }, [router]);

  const fetchUsers = async () => {
    setLoadingUsers(true);
    try {
      const res = await fetch('/api/admin/employees');
      const data = await res.json();
      if (data.users) {
        setUsers(data.users);
      }
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser || !newPassword) return;

    setResetting(true);
    setResetMsg(null);
    setResetError(null);
    try {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reset_password',
          userId: resetUser.id,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setResetError(data.error || 'Failed to reset password');
      } else {
        setResetMsg(`Password updated successfully for ${resetUser.fullName}!`);
        setNewPassword('');
        setTimeout(() => {
          setResetUser(null);
          setResetMsg(null);
        }, 1400);
      }
    } catch (err: any) {
      setResetError(err.message || 'Failed to reset password');
    } finally {
      setResetting(false);
    }
  };

  const confirmDeleteUser = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    try {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          userId: target.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setBannerMsg({
          variant: 'error',
          message: data.error || 'Failed to delete user account',
        });
      } else {
        setBannerMsg({
          variant: 'success',
          message: `Account for ${target.fullName} (${target.email}) permanently removed.`,
        });
        fetchUsers();
      }
    } catch (err: any) {
      setBannerMsg({
        variant: 'error',
        message: err.message || 'Error deleting account',
      });
    }
  };

  if (isAdmin === null) {
    return (
      <div className="h-full bg-[#faf9f6] flex items-center justify-center text-xs font-semibold text-stone-800">
        <div className="flex items-center gap-2 bg-white border border-stone-200 px-4 py-3 rounded-lg shadow-xs">
          <span className="material-symbols-outlined animate-spin text-[#8c3f23] text-[18px]">
            progress_activity
          </span>
          <span>Verifying Administrator Permissions...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-[#f3f2ee]">
      <TopHeader breadcrumb={{ category: 'Governance', categoryHref: '/', title: 'System Admin' }} />

      <PageHeader
        eyebrow="System Administration"
        title="EKMS Security, Employee Provisioning & Storage Controls"
        description="Manage internal enterprise user accounts, enforce Row-Level Security policies, and audit storage bucket posture."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'System Admin' }]}
        actions={
          <Button
            variant="primary"
            size="sm"
            icon="person_add"
            onClick={() => setShowModal(true)}
          >
            Provision New Employee
          </Button>
        }
      />

      <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {bannerMsg && (
          <AlertBanner
            variant={bannerMsg.variant}
            message={bannerMsg.message}
            onDismiss={() => setBannerMsg(null)}
          />
        )}

        {/* Security & RLS Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader icon="security" title="Row-Level Security (RLS)" />
            <CardBody className="flex flex-col justify-between gap-3">
              <p className="text-xs text-stone-600 leading-relaxed">
                Enforced across PostgreSQL tables:{' '}
                <code className="font-mono text-stone-800 bg-stone-100 px-1 rounded">assets</code>,{' '}
                <code className="font-mono text-stone-800 bg-stone-100 px-1 rounded">projects</code>,{' '}
                <code className="font-mono text-stone-800 bg-stone-100 px-1 rounded">
                  asset_versions
                </code>
                .
              </p>
              <Badge variant="success" dot mono className="self-start">
                Active & Enforced
              </Badge>
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon="cloud_upload" title="Supabase Storage Buckets" />
            <CardBody className="flex flex-col justify-between gap-3">
              <p className="text-xs text-stone-600 leading-relaxed">
                Binary files stored strictly in{' '}
                <code className="font-mono text-stone-800 bg-stone-100 px-1 rounded">assets</code>{' '}
                and{' '}
                <code className="font-mono text-stone-800 bg-stone-100 px-1 rounded">
                  product-media
                </code>
                . Database tracks metadata only.
              </p>
              <Badge variant="brand" dot mono className="self-start">
                Direct Client Upload Enabled
              </Badge>
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon="badge" title="User Access Governance" />
            <CardBody className="flex flex-col justify-between gap-3">
              <p className="text-xs text-stone-600 leading-relaxed">
                Public registration is disabled. Enterprise accounts can only be provisioned by
                authorized System Administrators.
              </p>
              <Badge variant="neutral" dot mono className="self-start">
                Admin Provisioning Only
              </Badge>
            </CardBody>
          </Card>
        </div>

        {/* Employee Account Management Table Card */}
        <Card>
          <CardHeader
            icon="badge"
            title={`Employee Account Management (${users.length})`}
            subtitle="Live Supabase Auth directory, credential resets, and access control"
            actions={
              <Button variant="outline" size="xs" icon="refresh" onClick={fetchUsers}>
                Refresh
              </Button>
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-stone-50 text-stone-600 text-[11px] font-semibold uppercase tracking-wider border-b border-stone-200">
                <tr>
                  <th className="py-2.5 px-4">User / Full Name</th>
                  <th className="py-2.5 px-4">Email Address</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Created</th>
                  <th className="py-2.5 px-4">Last Sign In</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/80 text-[13px] text-stone-700">
                {loadingUsers ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-stone-500 text-xs">
                      <div className="flex items-center justify-center gap-2">
                        <span className="material-symbols-outlined animate-spin text-[#8c3f23] text-[18px]">
                          progress_activity
                        </span>
                        <span>Loading Supabase directory...</span>
                      </div>
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-stone-500 text-xs">
                      No active users found in Supabase Auth.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const initials =
                      u.fullName
                        ?.split(' ')
                        .map((n: string) => n[0])
                        .join('')
                        .substring(0, 2)
                        .toUpperCase() || 'EM';
                    const createdDate = new Date(u.createdAt).toLocaleDateString();
                    const lastSignIn = u.lastSignInAt
                      ? new Date(u.lastSignInAt).toLocaleDateString() +
                      ' ' +
                      new Date(u.lastSignInAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                      : 'Never';

                    return (
                      <tr key={u.id} className="hover:bg-stone-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-stone-900 text-white flex items-center justify-center text-[10px] font-semibold shrink-0">
                              {initials}
                            </div>
                            <span className="font-semibold text-stone-900">{u.fullName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-stone-600">{u.email}</td>
                        <td className="py-3 px-4">
                          <Badge variant={u.role === 'Admin' ? 'brand' : 'neutral'} mono>
                            {u.role}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-xs text-stone-500 tabular-nums">
                          {createdDate}
                        </td>
                        <td className="py-3 px-4 text-xs text-stone-500 font-mono tabular-nums">
                          {lastSignIn}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setResetUser(u);
                                setResetError(null);
                                setResetMsg(null);
                              }}
                              className="px-2.5 py-1 rounded-md bg-white border border-stone-300 text-stone-800 hover:bg-stone-900 hover:text-white hover:border-stone-900 text-xs font-semibold transition-colors inline-flex items-center gap-1"
                              title="Reset Password"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                lock_reset
                              </span>
                              <span>Reset Password</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              className="p-1.5 rounded-md text-stone-500 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                              title="Delete Account"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-stone-50 border-t border-stone-200 text-xs text-stone-600 flex items-start gap-3">
            <span className="material-symbols-outlined text-stone-500 text-[20px] shrink-0">
              mark_email_unread
            </span>
            <div>
              <p className="font-semibold text-stone-900 mb-0.5">
                Email Verification & Password Security Policy
              </p>
              <p className="leading-relaxed">
                When a new employee is provisioned with their Name, Work Email, and Initial Password,
                Supabase confirms or dispatches verification credentials for enterprise login.
              </p>
            </div>
          </div>
        </Card>
      </main>

      <AppFooter />

      {/* Reset Password Modal */}
      <Modal
        isOpen={!!resetUser}
        onClose={() => setResetUser(null)}
        title="Reset Employee Password"
        subtitle={resetUser ? `${resetUser.fullName} (${resetUser.email})` : ''}
        icon="lock_reset"
        maxWidthClass="max-w-md"
      >
        <div className="p-5 flex flex-col gap-4">
          {resetMsg && <AlertBanner variant="success" message={resetMsg} />}
          {resetError && <AlertBanner variant="error" message={resetError} />}

          <form onSubmit={handleResetPassword} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Employee Account
              </label>
              <p className="text-xs font-semibold text-stone-900 bg-stone-50 p-2.5 rounded-md border border-stone-200 font-mono">
                {resetUser?.fullName} ({resetUser?.email})
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new strong password"
                className="w-full px-3 py-2 rounded-md bg-white border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
              <Button variant="outline" size="sm" onClick={() => setResetUser(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={resetting}>
                {resetting ? 'Updating...' : 'Update Password'}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Employee Account"
        message={`Are you sure you want to permanently delete the account for ${deleteTarget?.fullName || ''
          } (${deleteTarget?.email || ''})?`}
        confirmText="Delete Account"
        isDestructive
        onConfirm={confirmDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />

      <AddEmployeeModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onSuccess={() => fetchUsers()}
      />
    </div>
  );
}
