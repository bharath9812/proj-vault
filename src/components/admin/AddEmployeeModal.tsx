'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Button } from '@/components/ui/Button';

interface AddEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function AddEmployeeModal({
  isOpen,
  onClose,
  onSuccess,
}: AddEmployeeModalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/admin/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          email,
          newPassword: password,
          fullName,
        }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setErrorMsg(data.error || 'Failed to create employee account.');
      } else {
        setSuccessMsg(`Employee account provisioned for ${fullName} (${email}).`);
        setFullName('');
        setEmail('');
        setPassword('');
        if (onSuccess) onSuccess();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred creating employee account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Provision New Employee Account"
      subtitle="Create verified enterprise credentials via Supabase Auth Admin"
      icon="person_add"
      maxWidthClass="max-w-md"
    >
      <div className="p-5 flex flex-col gap-4">
        {errorMsg && <AlertBanner variant="error" message={errorMsg} />}
        {successMsg && <AlertBanner variant="success" message={successMsg} />}

        <form onSubmit={handleAddEmployee} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Full Employee Name
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-[18px]">
                badge
              </span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Sarah Jenkins"
                className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Employee Email Address
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-[18px]">
                mail
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="s.jenkins@enterprise.com"
                className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1.5">
              Initial Password
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-[18px]">
                lock
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-9 pr-10 py-2 rounded-md bg-white border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
            <p className="text-[11px] text-stone-500 mt-1">
              Employees can update their password anytime from their Profile page.
            </p>
          </div>

          <div className="flex justify-end gap-2 mt-1 pt-3 border-t border-stone-200">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" icon="person_add" loading={loading}>
              {loading ? 'Provisioning...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
