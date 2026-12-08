'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Button } from '@/components/ui/Button';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: password,
      });

      if (error) {
        setErrorMsg(error.message);
      } else {
        setSuccessMsg('Your password has been successfully updated.');
        setTimeout(() => {
          router.push('/login');
        }, 2000);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred updating your password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f2ee] flex flex-col justify-between select-none">
      <div className="bg-white border-b border-stone-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-stone-900 text-white flex items-center justify-center text-xs font-bold">
            VE
          </div>
          <span className="text-sm font-semibold text-stone-900">Velocis Engineering EKMS</span>
        </div>
        <Link href="/login" className="text-xs font-semibold text-[#8c3f23] hover:underline">
          Sign In
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-7 py-6 bg-stone-50 border-b border-stone-200 text-center flex flex-col items-center">
            <div className="w-11 h-11 bg-stone-900 rounded-lg flex items-center justify-center text-white mb-3">
              <span className="material-symbols-outlined text-[24px]">key</span>
            </div>
            <h1 className="text-lg font-semibold text-stone-900 tracking-tight">
              Set New Password
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Enter your new enterprise account password below.
            </p>
          </div>

          <div className="p-7 flex flex-col gap-5">
            {errorMsg && <AlertBanner variant="error" message={errorMsg} />}
            {successMsg && (
              <AlertBanner
                variant="success"
                message={`${successMsg} Redirecting to login...`}
              />
            )}

            <form onSubmit={handleUpdatePassword} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 text-[18px]">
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 transition-colors"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 text-[18px]">
                    lock_reset
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-9 pr-10 py-2 rounded-md bg-white border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15 transition-all"
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                icon="save"
                loading={loading}
                className="w-full mt-1"
              >
                {loading ? 'Updating Password...' : 'Save New Password'}
              </Button>
            </form>
          </div>
        </div>
      </div>

      <footer className="bg-[#e7e5e4] border-t border-stone-300 px-6 py-3 text-center text-[11px] text-stone-600">
        Velocis Engineering Knowledge Management System
      </footer>
    </div>
  );
}
