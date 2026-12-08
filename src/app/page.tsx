'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { TopHeader } from '@/components/layout/TopHeader';
import { AppFooter } from '@/components/layout/AppFooter';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { createClient } from '@/lib/supabase/client';

const CACHE_KEY = 'velocis_dashboard_cache_v2';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 Minutes TTL

interface DashboardCache {
  timestamp: number;
  projects: any[];
  categories: any[];
  activityLogs: any[];
  assetsCount: number;
  productsCount: number;
  productMediaCount: number;
  brandCounts: { name: string; count: number }[];
  statusBreakdown: { [status: string]: number };
}

export default function ExecutiveDashboard() {
  const [searchFilter, setSearchFilter] = useState('');
  const [projects, setProjects] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [assetsCount, setAssetsCount] = useState<number>(0);
  const [productsCount, setProductsCount] = useState<number>(0);
  const [productMediaCount, setProductMediaCount] = useState<number>(0);
  const [brandCounts, setBrandCounts] = useState<{ name: string; count: number }[]>([]);
  const [statusBreakdown, setStatusBreakdown] = useState<{ [status: string]: number }>({});

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>('');
  const [isCachedLoad, setIsCachedLoad] = useState(false);

  // Optimized Fetcher with Selective Projections & Aggregations
  const fetchFreshDashboardData = useCallback(async (forceBypassCache = false) => {
    if (forceBypassCache) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const supabase = createClient();

      const [
        { data: projectsData, error: projectsErr },
        { data: categoriesData, error: categoriesErr },
        { data: logsData, error: logsErr },
        { count: aCount, error: assetsErr },
        { count: pCount, error: productsErr },
        { count: pmCount, error: pmErr },
        { data: brandsData },
        { data: productsBrandData },
      ] = await Promise.all([
        supabase
          .from('projects')
          .select('id, project_code, name, category, revision, status, high_value, created_at')
          .order('created_at', { ascending: false }),

        supabase
          .from('categories')
          .select('id, code, name, icon, description, project_count, template_count')
          .order('name', { ascending: true }),

        supabase
          .from('activity_logs')
          .select('id, user_name, action, details, created_at')
          .order('created_at', { ascending: false })
          .limit(5),

        supabase.from('assets').select('*', { count: 'exact', head: true }),
        supabase.from('products').select('*', { count: 'exact', head: true }),
        supabase.from('product_media').select('*', { count: 'exact', head: true }),
        supabase.from('brands').select('id, name'),
        supabase.from('products').select('brand_id'),
      ]);

      if (projectsErr) throw projectsErr;
      if (categoriesErr) throw categoriesErr;
      if (logsErr) throw logsErr;
      if (assetsErr) throw assetsErr;
      if (productsErr) console.warn('Products count error:', productsErr.message);
      if (pmErr) console.warn('Product media count error:', pmErr.message);

      const loadedProjects = projectsData || [];
      const loadedCategories = categoriesData || [];
      const loadedLogs = logsData || [];
      const loadedAssetsCount = aCount || 0;
      const loadedProductsCount = pCount || 0;
      const loadedPmCount = pmCount || 0;

      const sMap: { [status: string]: number } = {};
      loadedProjects.forEach((p: any) => {
        const s = p.status || 'Active';
        sMap[s] = (sMap[s] || 0) + 1;
      });

      const bCountMap: { [brandId: string]: number } = {};
      (productsBrandData || []).forEach((p: any) => {
        if (p.brand_id) {
          bCountMap[p.brand_id] = (bCountMap[p.brand_id] || 0) + 1;
        }
      });

      const aggregatedBrands = (brandsData || [])
        .map((b: any) => ({
          name: b.name,
          count: bCountMap[b.id] || 0,
        }))
        .sort((a: any, b: any) => b.count - a.count);

      setProjects(loadedProjects);
      setCategories(loadedCategories);
      setActivityLogs(loadedLogs);
      setAssetsCount(loadedAssetsCount);
      setProductsCount(loadedProductsCount);
      setProductMediaCount(loadedPmCount);
      setBrandCounts(aggregatedBrands);
      setStatusBreakdown(sMap);

      const now = Date.now();
      const timeStr = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastUpdatedTime(timeStr);
      setIsCachedLoad(false);

      const cachePayload: DashboardCache = {
        timestamp: now,
        projects: loadedProjects,
        categories: loadedCategories,
        activityLogs: loadedLogs,
        assetsCount: loadedAssetsCount,
        productsCount: loadedProductsCount,
        productMediaCount: loadedPmCount,
        brandCounts: aggregatedBrands,
        statusBreakdown: sMap,
      };

      if (typeof window !== 'undefined') {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(cachePayload));
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const cachedRaw = sessionStorage.getItem(CACHE_KEY);
        if (cachedRaw) {
          const cached: DashboardCache = JSON.parse(cachedRaw);
          const age = Date.now() - cached.timestamp;

          if (age < CACHE_TTL_MS && cached.projects && cached.projects.length >= 0) {
            setProjects(cached.projects);
            setCategories(cached.categories || []);
            setActivityLogs(cached.activityLogs || []);
            setAssetsCount(cached.assetsCount || 0);
            setProductsCount(cached.productsCount || 0);
            setProductMediaCount(cached.productMediaCount || 0);
            setBrandCounts(cached.brandCounts || []);
            setStatusBreakdown(cached.statusBreakdown || {});
            setLastUpdatedTime(
              new Date(cached.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })
            );
            setIsCachedLoad(true);
            setIsLoading(false);
            return;
          }
        }
      } catch (e) {
        console.warn('Could not read dashboard cache:', e);
      }
    }

    fetchFreshDashboardData(false);
  }, [fetchFreshDashboardData]);

  useEffect(() => {
    const handleMutationEvent = () => {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(CACHE_KEY);
      }
      fetchFreshDashboardData(true);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('user_profile_updated', handleMutationEvent);
      window.addEventListener('velocis_data_updated', handleMutationEvent);
      window.addEventListener('product_catalog_updated', handleMutationEvent);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('user_profile_updated', handleMutationEvent);
        window.removeEventListener('velocis_data_updated', handleMutationEvent);
        window.removeEventListener('product_catalog_updated', handleMutationEvent);
      }
    };
  }, [fetchFreshDashboardData]);

  const handleManualRefresh = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(CACHE_KEY);
    }
    fetchFreshDashboardData(true);
  };

  const filteredProjects = projects.filter(
    (p: any) =>
      p.name?.toLowerCase().includes(searchFilter.toLowerCase()) ||
      p.project_code?.toLowerCase().includes(searchFilter.toLowerCase()) ||
      p.id?.toLowerCase().includes(searchFilter.toLowerCase()) ||
      p.category?.toLowerCase().includes(searchFilter.toLowerCase())
  );

  const totalHighValueProjects = projects.filter((p: any) => p.high_value).length;

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-[#f3f2ee]">
      <TopHeader
        breadcrumb={{ title: 'Executive Overview' }}
        onSearch={setSearchFilter}
      />

      <PageHeader
        eyebrow="Executive Command Center"
        title="Engineering Repository & Operations"
        description="Real-time overview of enterprise project documentation, indexed CAD/BIM deliverables, hardware catalog inventory, and audit telemetry."
        meta={
          <Badge variant={isCachedLoad ? 'success' : 'brand'} dot mono>
            {isCachedLoad ? 'Session Cache (0 DB Calls)' : 'Live DB Sync'}
            {lastUpdatedTime ? ` • ${lastUpdatedTime}` : ''}
          </Badge>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              icon="refresh"
              onClick={handleManualRefresh}
              loading={isRefreshing}
              disabled={isLoading}
            >
              {isRefreshing ? 'Syncing...' : 'Refresh Data'}
            </Button>
            <Link
              href="/projects?new=true"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#8c3f23] text-xs font-semibold text-white hover:bg-[#71311a] transition-colors shadow-2xs"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>New Project</span>
            </Link>
          </>
        }
      />

      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5 max-w-[1440px] w-full mx-auto">
        {/* KPI Summary Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-stone-200 rounded-lg p-4 shadow-xs hover:border-stone-300 transition-colors flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-500">Active Projects</span>
              <span className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-600 flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">folder_open</span>
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-semibold text-stone-900 tabular-nums tracking-tight">
                {isLoading ? '—' : projects.length}
              </div>
              <div className="text-[11px] text-stone-600 font-medium mt-1 flex items-center gap-1.5 tabular-nums">
                <span>Repository Total</span>
                <span className="text-stone-300">•</span>
                <span className="text-stone-800 font-semibold">
                  {statusBreakdown['In Design'] || 0} In Design
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-4 shadow-xs hover:border-stone-300 transition-colors flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-500">Indexed Asset Files</span>
              <span className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-600 flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">description</span>
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-semibold text-stone-900 tabular-nums tracking-tight">
                {isLoading ? '—' : assetsCount.toLocaleString()}
              </div>
              <div className="text-[11px] text-stone-500 font-mono mt-1">
                CAD, BIM, XLSX, Draw.io
              </div>
            </div>
          </div>

          <Link
            href="/library"
            className="bg-white border border-stone-200 rounded-lg p-4 shadow-xs hover:border-stone-400 transition-all flex flex-col justify-between group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-500 group-hover:text-[#8c3f23] transition-colors">
                Hardware PIM Models
              </span>
              <span className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-600 group-hover:bg-stone-900 group-hover:text-white group-hover:border-stone-900 transition-colors flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">devices</span>
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-semibold text-stone-900 group-hover:text-[#8c3f23] transition-colors tabular-nums tracking-tight">
                {isLoading ? '—' : productsCount}
              </div>
              <div className="text-[11px] text-stone-600 font-medium mt-1 flex items-center gap-1.5 tabular-nums">
                <span>{brandCounts.length} OEM Brands</span>
                <span className="text-stone-300">•</span>
                <span>{productMediaCount} Media Assets</span>
              </div>
            </div>
          </Link>

          <div className="bg-white border border-stone-200 rounded-lg p-4 shadow-xs hover:border-stone-300 transition-colors flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-500">High-Value Contracts</span>
              <span className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-600 flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">workspace_premium</span>
              </span>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-semibold text-stone-900 tabular-nums tracking-tight">
                {isLoading ? '—' : totalHighValueProjects}
              </div>
              <div className="text-[11px] text-stone-500 font-mono mt-1">
                $5M+ strategic threshold
              </div>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-4 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-500">Query Performance</span>
              <span className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-600 flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">bolt</span>
              </span>
            </div>
            <div className="mt-3">
              <div className="text-base font-semibold text-stone-900 font-mono">
                {isCachedLoad ? '0 DB Requests' : 'Live Sync'}
              </div>
              <div className="text-[11px] text-stone-500 mt-1">
                {isCachedLoad ? 'Instant session cache hit' : 'Selective projection fetch'}
              </div>
            </div>
          </div>
        </div>

        {/* Hardware PIM Brand Distribution Strip */}
        <Card>
          <CardHeader
            icon="inventory_2"
            title="Hardware PIM & Specification Repository"
            subtitle="Certified OEM hardware systems, normalized studio imagery, and technical datasheets"
            actions={
              <Badge variant="success" dot>
                Integrated
              </Badge>
            }
          />
          <CardBody className="py-3.5 px-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {brandCounts.length > 0 ? (
                brandCounts.map((b) => (
                  <Link
                    key={b.name}
                    href="/library"
                    className="px-2.5 py-1 rounded-md bg-stone-50 border border-stone-200 hover:border-stone-400 hover:bg-stone-50 text-xs font-medium text-stone-800 flex items-center gap-2 transition-colors"
                  >
                    <span>{b.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-stone-200/80 text-stone-800 text-[10px] font-mono font-semibold tabular-nums">
                      {b.count}
                    </span>
                  </Link>
                ))
              ) : (
                <span className="text-xs text-stone-500">Loading brand distribution...</span>
              )}
            </div>
            <Link
              href="/library"
              className="text-xs font-semibold text-[#8c3f23] hover:underline flex items-center gap-1 shrink-0"
            >
              <span>Browse Full Catalog</span>
              <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
            </Link>
          </CardBody>
        </Card>

        {/* Main Section: Left Project Table & Disciplines + Right Audit Stream & Executive Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left Column (2/3 width) */}
          <div className="lg:col-span-2 flex flex-col gap-5">
            {/* Projects Table Card */}
            <Card>
              <CardHeader
                icon="dataset"
                title={`Recent Project Documentation (${filteredProjects.length})`}
                subtitle="Active engineering packages and versioned deliverables"
                actions={
                  <Link
                    href="/projects"
                    className="text-xs font-semibold text-[#8c3f23] hover:underline flex items-center gap-1"
                  >
                    <span>View All</span>
                    <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                  </Link>
                }
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-stone-50 text-stone-600 text-[11px] uppercase tracking-wider font-semibold border-b border-stone-200">
                    <tr>
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-4">Project Title</th>
                      <th className="py-2.5 px-4">Discipline</th>
                      <th className="py-2.5 px-4">Rev</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 text-[13px] text-stone-700">
                    {isLoading ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-stone-500 text-xs">
                          <div className="flex items-center justify-center gap-2">
                            <span className="material-symbols-outlined animate-spin text-[#8c3f23] text-[18px]">
                              progress_activity
                            </span>
                            <span>Loading repository analytics...</span>
                          </div>
                        </td>
                      </tr>
                    ) : filteredProjects.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-stone-500 text-xs">
                          No projects matching query.
                        </td>
                      </tr>
                    ) : (
                      filteredProjects.map((project: any) => (
                        <tr
                          key={project.id}
                          className="hover:bg-stone-50 transition-colors group"
                        >
                          <td className="py-3 px-4 font-mono text-xs text-[#8c3f23] font-semibold whitespace-nowrap">
                            {project.project_code || project.id.substring(0, 8)}
                          </td>
                          <td className="py-3 px-4 font-semibold text-stone-900">
                            <Link
                              href={`/projects/${project.id}`}
                              className="hover:text-[#8c3f23] transition-colors"
                            >
                              {project.name}
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-xs text-stone-600">
                            {project.category}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-stone-700 font-semibold tabular-nums">
                            {project.revision || 'v1.0'}
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant={getStatusBadgeVariant(project.status)} dot>
                              {project.status || 'Active'}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Link
                              href={`/projects/${project.id}`}
                              className="px-2.5 py-1 rounded-md bg-white border border-stone-300 text-stone-800 hover:bg-stone-900 hover:text-white hover:border-stone-900 font-semibold text-xs transition-colors inline-flex items-center gap-1"
                            >
                              <span>Open</span>
                              <span className="material-symbols-outlined text-[14px]">
                                arrow_forward
                              </span>
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Discipline Categories Coverage Card */}
            <Card>
              <CardHeader
                icon="category"
                title="Engineering Disciplines Coverage"
                subtitle="Knowledge taxonomy across technical domains"
                actions={
                  <Link
                    href="/categories"
                    className="text-xs font-semibold text-[#8c3f23] hover:underline"
                  >
                    Explore All
                  </Link>
                }
              />
              <CardBody>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/categories?id=${cat.id}`}
                      className="border border-stone-200 hover:border-stone-400 rounded-lg p-3.5 bg-stone-50/70 hover:bg-white transition-all group flex flex-col gap-2.5 shadow-2xs"
                    >
                      <div className="flex justify-between items-center">
                        <div className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-700 flex items-center justify-center group-hover:bg-stone-900 group-hover:text-white group-hover:border-stone-900 transition-colors">
                          <span className="material-symbols-outlined text-[17px]">
                            {cat.icon || 'folder'}
                          </span>
                        </div>
                        <Badge variant="brand" mono>
                          {cat.code}
                        </Badge>
                      </div>
                      <div>
                        <h4 className="text-[13px] font-semibold text-stone-900 group-hover:text-[#8c3f23] transition-colors">
                          {cat.name}
                        </h4>
                        <p className="text-xs text-stone-500 mt-0.5 line-clamp-2 leading-relaxed">
                          {cat.description}
                        </p>
                      </div>
                      <div className="text-[11px] font-mono text-stone-500 pt-2 border-t border-stone-200/80 flex justify-between tabular-nums mt-auto">
                        <span>{cat.project_count || 0} Projects</span>
                        <span>{cat.template_count || 0} Templates</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Right Column (1/3 width) */}
          <div className="flex flex-col gap-5">
            {/* Repository Audit Activity Stream */}
            <Card>
              <CardHeader
                icon="history"
                title="Repository Audit Stream"
                actions={
                  <Badge variant="neutral" mono>
                    Live
                  </Badge>
                }
              />
              <CardBody className="flex flex-col gap-2.5">
                {activityLogs.length > 0 ? (
                  activityLogs.map((log) => {
                    const initials =
                      log.user_name
                        ?.split(' ')
                        .map((n: string) => n[0])
                        .join('')
                        .substring(0, 2)
                        .toUpperCase() || 'SYS';
                    const date = new Date(log.created_at);
                    const timeAgo = Math.floor((new Date().getTime() - date.getTime()) / 60000);
                    const displayTime =
                      timeAgo < 60
                        ? `${timeAgo || 1}m ago`
                        : timeAgo < 1440
                        ? `${Math.floor(timeAgo / 60)}h ago`
                        : `${Math.floor(timeAgo / 1440)}d ago`;

                    return (
                      <div
                        key={log.id}
                        className="flex items-start gap-3 text-xs p-2.5 rounded-md bg-stone-50 border border-stone-200/80"
                      >
                        <div className="w-7 h-7 rounded-full bg-stone-800 text-white flex items-center justify-center font-semibold text-[10px] shrink-0 font-mono">
                          {initials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-stone-700 leading-snug">
                            <span className="font-semibold text-stone-900">
                              {log.user_name || 'System'}
                            </span>{' '}
                            {log.action}
                            {log.details?.asset_name && (
                              <>
                                {' '}
                                <span className="font-mono text-[#8c3f23] font-semibold">
                                  {log.details.asset_name}
                                </span>
                              </>
                            )}
                          </p>
                          <span className="text-[10px] text-stone-500 font-mono mt-1 block tabular-nums">
                            {displayTime}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-xs text-stone-500 p-6 text-center border border-dashed border-stone-200 rounded-md bg-stone-50">
                    No recent activity logs recorded.
                  </div>
                )}
              </CardBody>
            </Card>

            {/* Portfolio Lifecycle Status Breakdown */}
            <Card>
              <CardHeader
                icon="pie_chart"
                title="Portfolio Status Breakdown"
                subtitle="Distribution across engineering delivery gates"
              />
              <CardBody className="flex flex-col gap-3">
                {Object.keys(statusBreakdown).length > 0 ? (
                  Object.entries(statusBreakdown)
                    .sort((a, b) => b[1] - a[1])
                    .map(([status, count]) => {
                      const pct = projects.length > 0 ? Math.round((count / projects.length) * 100) : 0;
                      const barColor =
                        status.toLowerCase() === 'approved' || status.toLowerCase() === 'completed'
                          ? 'bg-emerald-700'
                          : status.toLowerCase() === 'in design'
                          ? 'bg-[#8c3f23]'
                          : status.toLowerCase() === 'under review'
                          ? 'bg-amber-600'
                          : 'bg-stone-500';
                      return (
                        <div key={status} className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-stone-800">{status}</span>
                            <span className="font-mono text-[11px] text-stone-600 tabular-nums">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                ) : (
                  <div className="text-xs text-stone-500 py-4 text-center">
                    No project status records available.
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
