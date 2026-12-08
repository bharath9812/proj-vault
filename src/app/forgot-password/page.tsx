'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Button } from '@/components/ui/Button';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const origin =
        typeof window !== 'undefined'
          ? window.location.origin
          : 'http://localhost:3000';

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/reset-password`,
      });

      if (error) {
        setErrorMsg(error.message);
      } else {
        setSubmitted(true);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred requesting password reset.');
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
          Back to Sign In
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-7 py-6 bg-stone-50 border-b border-stone-200 text-center flex flex-col items-center">
            <div className="w-11 h-11 bg-stone-900 rounded-lg flex items-center justify-center text-white mb-3">
              <span className="material-symbols-outlined text-[24px]">lock_reset</span>
            </div>
            <h1 className="text-lg font-semibold text-stone-900 tracking-tight">
              Reset Account Password
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Enter your registered work email to receive recovery instructions.
            </p>
          </div>

          <div className="p-7 flex flex-col gap-5">
            {errorMsg && <AlertBanner variant="error" message={errorMsg} />}

            {submitted ? (
              <div className="flex flex-col items-center text-center gap-4 py-3">
                <div className="w-12 h-12 bg-stone-100 border border-stone-200 rounded-full flex items-center justify-center text-[#8c3f23]">
                  <span className="material-symbols-outlined text-[24px]">mark_email_read</span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-stone-900">Check Your Inbox</h3>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    We sent password reset instructions to{' '}
                    <strong className="text-stone-900">{email}</strong>.
                  </p>
                </div>
                <Link
                  href="/login"
                  className="mt-2 text-xs font-semibold text-[#8c3f23] hover:underline flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                  <span>Return to Sign In</span>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleReset} className="flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Work Email Address
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 text-[18px]">
                      mail
                    </span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="engineer@enterprise.com"
                      className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-stone-300 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15 transition-all"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  icon="send"
                  loading={loading}
                  className="w-full mt-1"
                >
                  {loading ? 'Sending Reset Link...' : 'Send Recovery Email'}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>

      <footer className="bg-[#e7e5e4] border-t border-stone-300 px-6 py-3 text-center text-[11px] text-stone-600">
        Velocis Engineering Knowledge Management System
      </footer>
    </div>
  );
}
