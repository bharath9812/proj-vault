'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useSidebar } from '@/context/SidebarContext';

interface NavItem {
  label: string;
  href: string;
  icon: string;
}

const WORKSPACE_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/', icon: 'dashboard' },
  { label: 'Projects', href: '/projects', icon: 'folder_open' },
  { label: 'Engineering Library', href: '/library', icon: 'menu_book' },
];

const STANDARDS_ITEMS: NavItem[] = [
  { label: 'Disciplines', href: '/categories', icon: 'category' },
  { label: 'Templates', href: '/templates', icon: 'description' },
  { label: 'System Admin', href: '/admin', icon: 'admin_panel_settings' },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isCollapsed, toggleSidebar, mobileOpen, setMobileOpen } = useSidebar();
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, setMobileOpen]);

  useEffect(() => {
    const supabase = createClient();

    const fetchSession = () => {
      supabase.auth
        ?.getSession()
        ?.then((res: any) => {
          setUser(res?.data?.session?.user ?? null);
        })
        ?.catch(() => {});
    };

    fetchSession();

    const authListener = supabase.auth?.onAuthStateChange((_event: any, session: any) => {
      setUser(session?.user ?? null);
    });

    const handleProfileUpdate = () => {
      fetchSession();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('user_profile_updated', handleProfileUpdate);
    }

    return () => {
      authListener?.data?.subscription?.unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('user_profile_updated', handleProfileUpdate);
      }
    };
  }, []);

  const handleSignOut = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setUser(null);
      router.push('/login');
      router.refresh();
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const initials = user?.user_metadata?.full_name
    ? user.user_metadata.full_name
        .split(' ')
        .filter(Boolean)
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : user?.email
    ? user.email.slice(0, 2).toUpperCase()
    : 'VE';

  const userName = user?.user_metadata?.full_name || 'Enterprise User';
  const userRole = user?.user_metadata?.role || user?.app_metadata?.role || 'Engineer';

  const renderNavSection = (title: string, items: NavItem[]) => (
    <div className="flex flex-col gap-0.5">
      {!isCollapsed && (
        <div className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
          {title}
        </div>
      )}
      {items.map((item) => {
        const isActive =
          pathname === item.href ||
          (item.href !== '/' && pathname.startsWith(item.href));

        if (isCollapsed) {
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative group mx-2 flex items-center justify-center py-2.5 rounded-md transition-colors ${
                isActive
                  ? 'bg-stone-800 text-white border border-stone-700'
                  : 'text-stone-400 hover:bg-stone-800/70 hover:text-stone-100'
              }`}
              title={item.label}
            >
              <span
                className={`material-symbols-outlined text-[20px] ${
                  isActive ? 'icon-fill text-stone-100' : ''
                }`}
              >
                {item.icon}
              </span>
              <div className="hidden lg:block absolute left-full ml-2.5 px-2.5 py-1 bg-stone-900 border border-stone-700 text-white text-xs font-semibold rounded shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-60">
                {item.label}
              </div>
            </Link>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`mx-2.5 flex items-center gap-3 px-3 py-2 rounded-md text-[13px] font-medium transition-colors ${
              isActive
                ? 'bg-stone-800 text-white font-semibold border-l-2 border-[#d97757]'
                : 'text-stone-400 hover:bg-stone-800/60 hover:text-stone-100'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[19px] shrink-0 ${
                isActive ? 'icon-fill text-stone-100' : 'text-stone-400'
              }`}
            >
              {item.icon}
            </span>
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-stone-950/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed h-full left-0 top-0 bg-[#1c1917] border-r border-stone-800 flex flex-col z-50 select-none transition-all duration-200 ease-out ${
          isCollapsed ? 'lg:w-[64px]' : 'lg:w-[252px]'
        } w-[252px] ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 px-3.5 border-b border-stone-800 flex items-center justify-between shrink-0">
          {isCollapsed ? (
            <div className="w-full flex items-center justify-center">
              <button
                type="button"
                onClick={toggleSidebar}
                className="w-8 h-8 rounded-md bg-stone-800 border border-stone-700 hover:border-stone-500 text-stone-100 font-bold text-xs flex items-center justify-center transition-colors"
                title="Expand Sidebar"
              >
                VE
              </button>
            </div>
          ) : (
            <>
              <Link href="/" className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-md bg-stone-800 border border-stone-700 flex items-center justify-center text-stone-100 font-bold text-xs shrink-0">
                  VE
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-stone-100 truncate leading-tight">
                    Velocis EKMS
                  </div>
                  <div className="text-[10px] text-stone-400 truncate font-mono uppercase tracking-wider">
                    Enterprise Suite
                  </div>
                </div>
              </Link>

              <button
                type="button"
                onClick={() => {
                  if (mobileOpen) setMobileOpen(false);
                  else toggleSidebar();
                }}
                className="p-1.5 rounded-md text-stone-400 hover:text-white hover:bg-stone-800 transition-colors shrink-0"
                title="Collapse Sidebar"
                aria-label="Collapse Sidebar"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {mobileOpen ? 'close' : 'dock_to_right'}
                </span>
              </button>
            </>
          )}
        </div>

        {/* Main Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 flex flex-col gap-3">
          {renderNavSection('Workspace', WORKSPACE_ITEMS)}
          {renderNavSection('Standards & Governance', STANDARDS_ITEMS)}
        </nav>

        {/* Expand Toggle (when collapsed on desktop) */}
        {isCollapsed && (
          <div className="hidden lg:flex justify-center py-2 border-t border-stone-800/80">
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-1.5 rounded-md text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
            >
              <span className="material-symbols-outlined text-[18px]">dock_to_left</span>
            </button>
          </div>
        )}

        {/* User Account Footer */}
        <div className="mt-auto border-t border-stone-800 bg-[#141210] p-2.5 shrink-0">
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <Link
                href="/profile"
                className="relative group w-8 h-8 rounded-full bg-stone-800 border border-stone-700 text-stone-100 flex items-center justify-center text-xs font-semibold hover:border-stone-500 transition-colors"
                title={`${userName} (${userRole})`}
              >
                {initials}
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-stone-400 hover:text-rose-400 hover:bg-stone-800 p-1.5 rounded-md transition-colors"
                title="Sign Out"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/profile"
                className="flex items-center gap-2.5 min-w-0 flex-1 hover:bg-stone-800/80 p-1.5 rounded-md transition-colors group"
                title="Manage Profile & Security"
              >
                <div className="w-8 h-8 rounded-full bg-stone-800 border border-stone-700 text-stone-100 flex items-center justify-center text-xs font-semibold shrink-0 group-hover:border-stone-500 transition-colors">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-100 truncate group-hover:text-white">
                    {userName}
                  </p>
                  <p className="text-[10px] text-stone-400 truncate">{userRole}</p>
                </div>
              </Link>

              <button
                type="button"
                onClick={handleSignOut}
                className="text-stone-400 hover:text-rose-400 hover:bg-stone-800 p-1.5 rounded-md transition-colors shrink-0"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
