'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { TopHeader } from '@/components/layout/TopHeader';
import { AppFooter } from '@/components/layout/AppFooter';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { createClient } from '@/lib/supabase/client';

export function CategoriesClient() {
  const [categories, setCategories] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const idParam = new URLSearchParams(window.location.search).get('id');
      if (idParam) {
        setSelectedCode(idParam);
      }
    }

    async function loadData() {
      setLoading(true);
      try {
        const supabase = createClient();
        const [{ data: cats }, { data: projs }] = await Promise.all([
          supabase.from('categories').select('*').order('name', { ascending: true }),
          supabase
            .from('projects')
            .select('id, project_code, name, category, client, location, status, revision')
            .order('created_at', { ascending: false }),
        ]);
        setCategories(cats || []);
        setProjects(projs || []);
      } catch (err) {
        console.warn('Categories load warning:', err);
        setCategories([]);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const filteredCategories = categories.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name?.toLowerCase().includes(q) ||
      c.code?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q)
    );
  });

  const selectedCategoryObj = categories.find((c) => c.code === selectedCode || c.id === selectedCode);
  const matchingProjects =
    selectedCode === 'ALL'
      ? projects
      : projects.filter(
        (p) =>
          p.category?.toLowerCase() === selectedCategoryObj?.name?.toLowerCase() ||
          p.category?.toLowerCase().includes(selectedCategoryObj?.code?.toLowerCase() || '')
      );

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-[#f3f2ee]">
      <TopHeader
        breadcrumb={{ category: 'Standards', categoryHref: '/', title: 'Engineering Disciplines' }}
        onSearch={setSearchQuery}
      />

      <PageHeader
        eyebrow="Domain Taxonomy"
        title="Engineering Disciplines & Practice Areas"
        description="Structured technical domains governing project classification, blueprint standards, and certified hardware coverage."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Disciplines' }]}
        actions={
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1c1917] text-white hover:bg-[#292524] text-xs font-semibold transition-colors shadow-xs"
          >
            <span className="material-symbols-outlined text-[16px]">menu_book</span>
            <span>Open Hardware Library</span>
          </Link>
        }
      />

      <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {/* Disciplines Cards Grid */}
        {!loading && filteredCategories.length === 0 ? (
          <EmptyState
            icon="category"
            title="No Engineering Disciplines Found"
            description="No discipline categories matched your search query or have been indexed in the database yet."
          />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading
            ? [1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white border border-stone-200 rounded-lg p-5 h-44 animate-pulse"
              />
            ))
            : filteredCategories.map((cat) => {
              const isSelected = selectedCode === cat.code || selectedCode === cat.id;
              const liveCount = projects.filter(
                (p) => p.category?.toLowerCase() === cat.name?.toLowerCase()
              ).length;

              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCode(isSelected ? 'ALL' : cat.code)}
                  className={`bg-white border rounded-lg p-5 shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-4 ${isSelected
                    ? 'border-[#8c3f23] ring-2 ring-[#8c3f23]/15'
                    : 'border-stone-200 hover:border-stone-300'
                    }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="w-9 h-9 rounded-md bg-stone-900 text-white flex items-center justify-center">
                        <span className="material-symbols-outlined text-[19px]">
                          {cat.icon || 'category'}
                        </span>
                      </div>
                      <Badge variant="brand" mono>
                        {cat.code}
                      </Badge>
                    </div>
                    <h3 className="text-sm font-semibold text-stone-900">{cat.name}</h3>
                    <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500 tabular-nums">
                    <span>
                      <strong className="text-stone-900">
                        {liveCount || cat.project_count || cat.projectCount || 0}
                      </strong>{' '}
                      Projects
                    </span>
                    <span>
                      <strong className="text-stone-900">
                        {cat.template_count || cat.templateCount || 0}
                      </strong>{' '}
                      Templates
                    </span>
                    <span className="text-[#8c3f23] font-semibold">
                      {isSelected ? 'Filtered ✓' : 'Filter →'}
                    </span>
                  </div>
                </div>
              );
            })}
        </div>
        )}

        {/* Projects in Selected Discipline */}
        <Card>
          <CardHeader
            icon="folder_open"
            title={
              selectedCategoryObj
                ? `Projects in ${selectedCategoryObj.name} (${matchingProjects.length})`
                : `All Projects Across Disciplines (${matchingProjects.length})`
            }
            actions={
              selectedCode !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedCode('ALL')}
                  className="text-xs font-semibold text-[#8c3f23] hover:underline"
                >
                  Show All Disciplines
                </button>
              )
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-semibold uppercase tracking-wider text-stone-600">
                <tr>
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Project Title</th>
                  <th className="py-2.5 px-4">Discipline</th>
                  <th className="py-2.5 px-4">Client</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/80 text-[13px] text-stone-700">
                {matchingProjects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-stone-500">
                      No projects indexed under this discipline yet.
                    </td>
                  </tr>
                ) : (
                  matchingProjects.map((proj) => (
                    <tr key={proj.id} className="hover:bg-stone-50 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#8c3f23]">
                        {proj.project_code || proj.id}
                      </td>
                      <td className="py-3 px-4 font-semibold text-stone-900">{proj.name}</td>
                      <td className="py-3 px-4 text-xs text-stone-600">{proj.category}</td>
                      <td className="py-3 px-4 text-xs text-stone-700">{proj.client}</td>
                      <td className="py-3 px-4">
                        <Badge variant={getStatusBadgeVariant(proj.status)} dot>
                          {proj.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          href={`/projects/${encodeURIComponent(proj.project_code || proj.id)}`}
                          className="px-2.5 py-1 rounded-md bg-white border border-stone-300 hover:bg-stone-900 hover:text-white hover:border-stone-900 text-stone-800 text-xs font-semibold transition-colors inline-flex items-center gap-1"
                        >
                          <span>Open</span>
                          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </main>

      <AppFooter />
    </div>
  );
}
