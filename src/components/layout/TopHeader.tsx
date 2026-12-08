'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useSidebar } from '@/context/SidebarContext';
import { HelpModal } from '@/components/layout/HelpModal';

interface TopHeaderProps {
  breadcrumb?: {
    category?: string;
    categoryHref?: string;
    title: string;
  };
  onSearch?: (query: string) => void;
}

export function TopHeader({ breadcrumb, onSearch }: TopHeaderProps) {
  const router = useRouter();
  const { toggleMobile } = useSidebar();
  const [searchQuery, setSearchQuery] = useState('');
  const [user, setUser] = useState<any>(null);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [recentLogs, setRecentLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setUserDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(target)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const term = searchQuery.trim();
    if (!term || term.length < 2) {
      setSearchResults([]);
      setIsSearchOpen(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc('global_search', {
          query_text: term,
        });

        if (error) {
          console.warn('Global RPC search error:', error.message);
        } else {
          setSearchResults(data || []);
          setIsSearchOpen(true);
        }
      } catch (err) {
        console.error('Search request failed:', err);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleToggleNotifications = async () => {
    const nextState = !notificationsOpen;
    setNotificationsOpen(nextState);
    setUserDropdownOpen(false);
    if (nextState && recentLogs.length === 0) {
      setLoadingLogs(true);
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('activity_logs')
          .select('id, user_name, action, details, created_at')
          .order('created_at', { ascending: false })
          .limit(6);
        setRecentLogs(data || []);
      } catch (err) {
        console.warn('Could not load notifications:', err);
      } finally {
        setLoadingLogs(false);
      }
    }
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    if (onSearch) {
      onSearch(e.target.value);
    }
  };

  const handleSelectSearchResult = (url: string) => {
    setIsSearchOpen(false);
    setSearchQuery('');
    router.push(url);
  };

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setUser(null);
      router.push('/login');
      router.refresh();
    } catch (error) {
      console.error('Error logging out:', error);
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

  return (
    <>
      <header className="sticky top-0 z-30 bg-white border-b border-stone-200 shadow-[0_1px_2px_rgba(28,25,23,0.03)] flex justify-between items-center h-14 px-4 sm:px-6 w-full select-none shrink-0 gap-3">
        {/* Left: Mobile Drawer Trigger + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={toggleMobile}
            className="lg:hidden p-1.5 rounded-md border border-stone-200 text-stone-600 hover:bg-stone-100 hover:text-stone-900 shrink-0"
            aria-label="Open Navigation Menu"
          >
            <span className="material-symbols-outlined text-[20px]">menu</span>
          </button>

          {breadcrumb ? (
            <div className="hidden sm:flex items-center text-xs text-stone-500 min-w-0 shrink-0 max-w-[280px] md:max-w-[340px]">
              {breadcrumb.category && (
                <>
                  <Link
                    href={breadcrumb.categoryHref || '/projects'}
                    className="hover:text-[#8c3f23] font-medium transition-colors shrink-0"
                  >
                    {breadcrumb.category}
                  </Link>
                  <span className="material-symbols-outlined text-[15px] mx-1 text-stone-400 shrink-0">
                    chevron_right
                  </span>
                </>
              )}
              <span className="font-semibold text-stone-900 truncate">
                {breadcrumb.title}
              </span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-stone-900">
                Engineering Workspace
              </span>
              <span className="px-1.5 py-0.5 rounded bg-stone-100 border border-stone-200 text-[10px] font-mono font-semibold text-stone-600">
                EKMS
              </span>
            </div>
          )}

          {/* Global Command Search */}
          <div ref={searchRef} className="relative flex-1 max-w-md sm:ml-2">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 text-[17px]">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              onFocus={() => {
                if (searchResults.length > 0) setIsSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setIsSearchOpen(false);
              }}
              placeholder="Search projects, assets, hardware, codes..."
              className="w-full pl-9 pr-8 py-1.5 rounded-md bg-stone-50 border border-stone-200 text-xs text-stone-900 placeholder-stone-500 focus:bg-white focus:outline-none focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15 transition-all"
            />
            {isSearching ? (
              <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c3f23] text-[15px] animate-spin">
                progress_activity
              </span>
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setIsSearchOpen(false);
                  if (onSearch) onSearch('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800"
                aria-label="Clear search"
              >
                <span className="material-symbols-outlined text-[15px]">close</span>
              </button>
            ) : null}

            {/* Results Dropdown Overlay */}
            {isSearchOpen && (
              <div
                className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-stone-200 rounded-lg shadow-xl z-50 max-h-96 overflow-y-auto divide-y divide-stone-100"
                onMouseDown={(e) => e.preventDefault()}
              >
                {searchResults.length > 0 ? (
                  searchResults.map((res) => {
                    const iconName =
                      res.type === 'project'
                        ? 'folder_open'
                        : res.type === 'asset'
                        ? 'description'
                        : 'category';
                    const badgeColor =
                      res.type === 'project'
                        ? 'bg-[#faf3f0] text-[#8c3f23] border-[#e5c9bd]'
                        : 'bg-stone-100 text-stone-700 border-stone-200';

                    return (
                      <div
                        key={`${res.type}-${res.id}`}
                        onClick={() => handleSelectSearchResult(res.url)}
                        className="p-2.5 hover:bg-stone-50 cursor-pointer transition-colors flex items-start gap-3 group"
                      >
                        <div className="w-7 h-7 rounded-md bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-600 shrink-0 mt-0.5 group-hover:bg-[#8c3f23] group-hover:text-white group-hover:border-[#8c3f23] transition-colors">
                          <span className="material-symbols-outlined text-[15px]">
                            {iconName}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-semibold text-stone-900 truncate group-hover:text-[#8c3f23] transition-colors">
                              {res.title}
                            </h4>
                            <span
                              className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border uppercase tracking-wider shrink-0 ${badgeColor}`}
                            >
                              {res.type}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500 truncate mt-0.5 font-mono">
                            {res.subtitle}
                          </p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="p-5 text-center text-xs text-stone-500">
                    No matching records found across repository tables.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Notifications Popover */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={handleToggleNotifications}
              className={`p-1.5 rounded-md transition-colors relative border ${
                notificationsOpen
                  ? 'bg-stone-100 border-stone-300 text-stone-900'
                  : 'border-transparent text-stone-500 hover:text-stone-900 hover:bg-stone-100'
              }`}
              title="Recent Audit Activity"
              aria-label="Recent Audit Activity"
            >
              <span className="material-symbols-outlined text-[20px]">
                notifications
              </span>
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#8c3f23]" />
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white border border-stone-200 rounded-lg shadow-xl z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#fafaf9] border-b border-stone-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-900">
                    Recent Repository Activity
                  </span>
                  <Link
                    href="/"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-[11px] font-semibold text-[#8c3f23] hover:underline"
                  >
                    View Dashboard
                  </Link>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-stone-100">
                  {loadingLogs ? (
                    <div className="p-5 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
                      <span className="material-symbols-outlined animate-spin text-[16px] text-[#8c3f23]">
                        progress_activity
                      </span>
                      <span>Loading activity...</span>
                    </div>
                  ) : recentLogs.length > 0 ? (
                    recentLogs.map((log) => (
                      <div key={log.id} className="px-3.5 py-2.5 hover:bg-stone-50 text-xs">
                        <p className="text-stone-700 leading-snug">
                          <span className="font-semibold text-stone-900">
                            {log.user_name || 'System'}
                          </span>{' '}
                          {log.action}
                          {log.details?.asset_name && (
                            <span className="font-mono text-[#8c3f23] font-medium">
                              {' '}
                              {log.details.asset_name}
                            </span>
                          )}
                        </p>
                        <span className="text-[10px] font-mono text-stone-500 mt-0.5 block">
                          {new Date(log.created_at).toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-5 text-center text-xs text-stone-500">
                      No recent activity recorded.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Documentation & Help */}
          <button
            type="button"
            onClick={() => {
              setHelpOpen(true);
              setUserDropdownOpen(false);
              setNotificationsOpen(false);
            }}
            className="text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors p-1.5 rounded-md border border-transparent"
            title="Documentation & Guide"
            aria-label="Documentation & Guide"
          >
            <span className="material-symbols-outlined text-[20px]">
              help_outline
            </span>
          </button>

          <div className="w-px h-5 bg-stone-200 mx-0.5 hidden sm:block" />

          {/* User Profile & Logout Dropdown */}
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setUserDropdownOpen(!userDropdownOpen);
                setNotificationsOpen(false);
              }}
              className="flex items-center gap-2 hover:bg-stone-100 px-1.5 py-1 rounded-md transition-colors border border-transparent hover:border-stone-200"
            >
              <div className="w-7 h-7 rounded-full bg-stone-900 text-white flex items-center justify-center text-[11px] font-semibold shrink-0">
                {initials}
              </div>
              <span className="hidden md:block text-xs font-medium text-stone-700 max-w-[120px] truncate">
                {user?.user_metadata?.full_name || 'Account'}
              </span>
              <span className="material-symbols-outlined text-[16px] text-stone-500 hidden md:block">
                expand_more
              </span>
            </button>

            {userDropdownOpen && (
              <div className="absolute right-0 mt-2 w-60 bg-white border border-stone-200 rounded-lg shadow-xl py-1 z-50">
                <div className="px-3.5 py-2.5 bg-[#fafaf9] border-b border-stone-200">
                  <p className="text-xs font-semibold text-stone-900 truncate">
                    {user?.user_metadata?.full_name || 'Enterprise User'}
                  </p>
                  <p className="text-[11px] text-stone-500 truncate font-mono">
                    {user?.email || 'authenticated'}
                  </p>
                </div>

                <Link
                  href="/profile"
                  className="w-full text-left px-3.5 py-2 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2.5"
                  onClick={() => setUserDropdownOpen(false)}
                >
                  <span className="material-symbols-outlined text-[16px] text-stone-500">
                    person
                  </span>
                  <span>My Profile & Credentials</span>
                </Link>

                <Link
                  href="/admin"
                  className="w-full text-left px-3.5 py-2 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2.5"
                  onClick={() => setUserDropdownOpen(false)}
                >
                  <span className="material-symbols-outlined text-[16px] text-stone-500">
                    admin_panel_settings
                  </span>
                  <span>System Administration</span>
                </Link>

                <div className="border-t border-stone-100 my-1" />

                <button
                  type="button"
                  onClick={() => {
                    setUserDropdownOpen(false);
                    handleLogout();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 font-semibold transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    logout
                  </span>
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <HelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
