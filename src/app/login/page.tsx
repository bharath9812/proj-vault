'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Button } from '@/components/ui/Button';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes('Email not confirmed')) {
          setInfoMsg(
            'Please verify your email address. A confirmation link was sent to your inbox upon account creation.'
          );
        } else {
          setErrorMsg(error.message);
        }
        setLoading(false);
        return;
      }

      if (data.session) {
        router.push('/');
        router.refresh();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred during authentication.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f2ee] flex flex-col justify-between select-none">
      {/* Subtle Enterprise Top Strip */}
      <div className="bg-white border-b border-stone-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-stone-900 text-white flex items-center justify-center text-xs font-bold">
            VE
          </div>
          <span className="text-sm font-semibold text-stone-900">Velocis Engineering EKMS</span>
        </div>
        <span className="text-[11px] font-mono text-stone-500 bg-stone-100 border border-stone-200 px-2 py-0.5 rounded">
          Enterprise SSO / Auth
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-stone-200 rounded-xl shadow-sm overflow-hidden">
          {/* Card Header */}
          <div className="px-7 py-6 bg-stone-50 border-b border-stone-200 text-center flex flex-col items-center">
            <div className="w-11 h-11 bg-stone-900 rounded-lg flex items-center justify-center text-white mb-3 shadow-xs">
              <span className="material-symbols-outlined text-[24px]">token</span>
            </div>
            <h1 className="text-lg font-semibold text-stone-900 tracking-tight">
              Sign in to Velocis EKMS
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Engineering Knowledge Management & Hardware Specification Platform
            </p>
          </div>

          <div className="p-7 flex flex-col gap-5">
            {errorMsg && <AlertBanner variant="error" message={errorMsg} />}
            {infoMsg && <AlertBanner variant="info" message={infoMsg} />}

            <form onSubmit={handleLogin} className="flex flex-col gap-4">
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

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-semibold text-stone-700">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-[#8c3f23] hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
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

              <Button
                type="submit"
                variant="primary"
                size="md"
                icon="login"
                loading={loading}
                className="w-full mt-1"
              >
                {loading ? 'Authenticating...' : 'Sign In to Workspace'}
              </Button>
            </form>
          </div>

          <div className="px-7 py-4 bg-stone-50 border-t border-stone-200 text-center">
            <p className="text-[11px] text-stone-500 leading-relaxed">
              Access restricted to authorized enterprise personnel.
              <br />
              Accounts are provisioned exclusively by System Administrators.
            </p>
          </div>
        </div>
      </div>

      <footer className="bg-[#e7e5e4] border-t border-stone-300 px-6 py-3 text-center text-[11px] text-stone-600">
        Velocis Engineering Knowledge Management System • Secured via Supabase Auth & RLS
      </footer>
    </div>
  );
}
