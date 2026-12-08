'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { TopHeader } from '@/components/layout/TopHeader';
import { AppFooter } from '@/components/layout/AppFooter';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { createClient } from '@/lib/supabase/client';

interface EngineeringTemplateItem {
  id: string;
  code: string;
  title: string;
  discipline: string;
  format: string;
  revision: string;
  summary: string;
  assetsCount: number;
  projectHref?: string;
}

const REFERENCE_BASELINES: EngineeringTemplateItem[] = [
  {
    id: 'tpl-aud-standard',
    code: 'TPL-AV-STD',
    title: 'Auditorium & AV Matrix Reference Package',
    discipline: 'Audio Visual & ELV',
    format: 'Draw.io + SheetJS BOQ',
    revision: 'v2.4',
    summary:
      'Interactive display, dual PTZ tracking cameras, Dante ceiling microphones, 8x8 4K60 matrix switching, and 22U rack topology.',
    assetsCount: 4,
  },
  {
    id: 'tpl-uc-huddle',
    code: 'TPL-UC-MTR',
    title: 'Unified Communications Conference Standard',
    discipline: 'Audio Visual & ELV',
    format: 'Hardware BOM + CAD',
    revision: 'v1.8',
    summary:
      'Standardized all-in-one video bar + touch console deployment package with PoE+ switching and acoustic mounting spec.',
    assetsCount: 3,
  },
  {
    id: 'tpl-dc-tier4',
    code: 'TPL-DC-T4',
    title: 'Tier IV Facility Power & Cooling Spec',
    discipline: 'Data Centers & Cloud',
    format: 'Markdown + PlantUML',
    revision: 'v3.0',
    summary:
      'Dual-bus UPS topology, chilled water loop redundancy, high-density cabinet power distribution, and BMS telemetry integration.',
    assetsCount: 6,
  },
  {
    id: 'tpl-bas-smart',
    code: 'TPL-BAS-01',
    title: 'Smart Building BACnet / IP Integration Baseline',
    discipline: 'Building Automation Systems (BAS)',
    format: 'Draw.io + XLSX Schedule',
    revision: 'v1.4',
    summary:
      'Floor-by-floor HVAC DDC controller addressing, occupancy lighting interlocks, and centralized BMS monitoring schedule.',
    assetsCount: 4,
  },
  {
    id: 'tpl-sec-access',
    code: 'TPL-SEC-ACS',
    title: 'Enterprise Physical Security & CCTV Matrix Standard',
    discipline: 'Cyber & Physical Security',
    format: 'PDF + PlantUML + BOQ',
    revision: 'v2.1',
    summary:
      'NVR storage retention calculation template, PoE camera VLAN segmentation, and dual-factor access control door schedule.',
    assetsCount: 5,
  },
];

export function TemplatesClient() {
  const [templates, setTemplates] = useState<EngineeringTemplateItem[]>(REFERENCE_BASELINES);
  const [selectedDiscipline, setSelectedDiscipline] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;
    async function loadTemplatesAndProjects() {
      try {
        const supabase = createClient();
        const [{ data: dbTemplates }, { data: projectsData }] = await Promise.all([
          supabase
            .from('category_templates')
            .select('id, name, spec_groups, category:product_categories(name)')
            .order('name', { ascending: true }),
          supabase
            .from('projects')
            .select('id, project_code, category')
            .order('created_at', { ascending: false })
            .limit(20),
        ]);

        if (!active) return;

        const projects = projectsData || [];
        const findMatchingProjectHref = (discipline: string): string | undefined => {
          const d = discipline.toLowerCase();
          const match =
            projects.find((p: any) => (p.category || '').toLowerCase() === d) ||
            projects.find((p: any) =>
              d.split(/\s+/).some((w) => w.length > 3 && (p.category || '').toLowerCase().includes(w))
            ) ||
            projects[0];

          if (!match) return undefined;
          return `/projects/${encodeURIComponent(match.project_code || match.id)}`;
        };

        const mappedDbTemplates: EngineeringTemplateItem[] = (dbTemplates || []).map((t: any, idx: number) => {
          const groups = Array.isArray(t.spec_groups) ? t.spec_groups : [];
          const groupNames = groups.map((g: any) => g.group).filter(Boolean).slice(0, 4).join(', ');
          const catName = t.category?.name || 'Hardware & AV Systems';
          return {
            id: t.id,
            code: `DB-TPL-${String(idx + 1).padStart(2, '0')}`,
            title: t.name,
            discipline: catName,
            format: `${groups.length} Spec Groups`,
            revision: 'v1.0',
            summary: groupNames
              ? `Database specification template covering: ${groupNames}.`
              : 'Standardized technical specification template stored in Supabase.',
            assetsCount: groups.length,
            projectHref: findMatchingProjectHref(catName),
          };
        });

        const baselinesWithLinks = REFERENCE_BASELINES.map((tpl) => ({
          ...tpl,
          projectHref: findMatchingProjectHref(tpl.discipline),
        }));

        setTemplates([...mappedDbTemplates, ...baselinesWithLinks]);
      } catch (err) {
        console.warn('Templates load warning:', err);
      }
    }

    loadTemplatesAndProjects();
    return () => {
      active = false;
    };
  }, []);

  const disciplines = ['All', ...Array.from(new Set(templates.map((t) => t.discipline)))];

  const filtered = templates.filter((t) => {
    if (selectedDiscipline !== 'All' && t.discipline !== selectedDiscipline) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-[#f3f2ee]">
      <TopHeader
        breadcrumb={{ category: 'Standards', categoryHref: '/categories', title: 'Templates' }}
        onSearch={setSearchQuery}
      />

      <PageHeader
        eyebrow="Engineering Standards"
        title="Standardized Blueprints & BOQ Templates"
        description="Reusable reference architectures, Bill of Quantities (BOQ) schemas, and pre-validated system topologies ready for new project initialization."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Templates' }]}
        actions={
          <Link
            href="/projects?new=true"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#8c3f23] text-white hover:bg-[#71311a] text-xs font-semibold transition-colors shadow-2xs"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Initialize Project from Standard</span>
          </Link>
        }
      />

      <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        <div className="bg-white border border-stone-200 rounded-lg px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {disciplines.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDiscipline(d)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors border cursor-pointer ${selectedDiscipline === d
                  ? 'bg-[#1c1917] text-white border-[#1c1917]'
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
              >
                {d}
              </button>
            ))}
          </div>
          <span className="text-xs text-stone-500 tabular-nums">
            <strong className="text-stone-900">{filtered.length}</strong> Reference Templates
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => (
            <Card key={tpl.id} className="flex flex-col justify-between hover:border-stone-400 transition-colors">
              <div>
                <CardHeader
                  icon="description"
                  title={tpl.code}
                  actions={
                    <Badge variant="success" mono>
                      {tpl.revision}
                    </Badge>
                  }
                />
                <CardBody className="flex flex-col gap-3">
                  <div>
                    <span className="text-[11px] font-semibold text-[#8c3f23] uppercase tracking-wider">
                      {tpl.discipline}
                    </span>
                    <h3 className="text-sm font-semibold text-stone-900 mt-0.5 leading-snug">
                      {tpl.title}
                    </h3>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">{tpl.summary}</p>
                  <div className="flex items-center justify-between text-[11px] font-mono text-stone-500 pt-2 border-t border-stone-100">
                    <span>{tpl.format}</span>
                    <span>{tpl.assetsCount} Starter Items</span>
                  </div>
                </CardBody>
              </div>
              <div className="px-4 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-between">
                <Link
                  href={tpl.projectHref || '/projects'}
                  className="text-xs font-semibold text-stone-700 hover:text-[#8c3f23] flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">visibility</span>
                  <span>{tpl.projectHref ? 'Inspect Reference' : 'Browse Projects'}</span>
                </Link>
                <Link
                  href="/projects?new=true"
                  className="px-2.5 py-1 rounded-md bg-stone-900 text-white hover:bg-stone-800 text-xs font-semibold transition-colors"
                >
                  Use Template
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
