'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { TopHeader } from '@/components/layout/TopHeader';
import { AppFooter } from '@/components/layout/AppFooter';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge, getStatusBadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Project } from '@/lib/data';
import { createClient } from '@/lib/supabase/client';

const DEFAULT_DISCIPLINES = [
  'Audio Visual & ELV',
  'Networking & Telecommunications',
  'Building Automation Systems (BAS)',
  'Cloud & Data Centers',
  'Cyber & Physical Security',
  'Infrastructure',
];

function buildInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EN';
  return parts.map((p) => p[0]).join('').toUpperCase().slice(0, 2);
}

interface QueuedFile {
  id: string;
  name: string;
  section: string;
  rendererType:
  | 'pdf'
  | 'excel'
  | 'drawio'
  | 'plantuml'
  | 'image'
  | 'markdown'
  | 'text'
  | 'code'
  | 'download';
  size: string;
  sizeBytes?: number;
  fileDataUrl?: string;
  source?: string;
}

export function ProjectsCatalogClient() {
  const [projectsList, setProjectsList] = useState<Project[]>([]);
  const [disciplines, setDisciplines] = useState<string[]>(DEFAULT_DISCIPLINES);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ name: string; initials: string }>({
    name: 'Engineer',
    initials: 'EN',
  });
  const [activeTab, setActiveTab] = useState<'all' | 'my' | 'high'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // New Project Form State
  const [showNewModal, setShowNewModal] = useState(false);
  const [newCode, setNewCode] = useState(() => `PRJ-${new Date().getFullYear()}-101`);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Audio Visual & ELV');
  const [newClient, setNewClient] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Multi-File Attachment Queue State
  const [attachFilesEnabled, setAttachFilesEnabled] = useState(true);
  const [attachedFiles, setAttachedFiles] = useState<QueuedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Confirm Dialog State
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
  });

  // Auto-open modal when arriving via ?new=true
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('new') === 'true') {
        setShowNewModal(true);
      }
      const catParam = params.get('category');
      if (catParam) {
        setCategoryFilter(catParam);
      }
    }
  }, []);

  // Fetch Live Projects, Disciplines & Session User from Supabase
  useEffect(() => {
    async function loadProjects() {
      setIsLoading(true);
      try {
        const supabase = createClient();
        const [
          { data },
          { data: categoriesData },
          { data: sessionData },
        ] = await Promise.all([
          supabase
            .from('projects')
            .select('*, assets(count)')
            .order('created_at', { ascending: false }),
          supabase
            .from('categories')
            .select('name')
            .order('name', { ascending: true }),
          supabase.auth.getSession(),
        ]);

        const sessionUser = sessionData?.session?.user;
        const resolvedName =
          sessionUser?.user_metadata?.full_name ||
          sessionUser?.email?.split('@')[0] ||
          'Engineer';
        const resolvedInitials = buildInitials(resolvedName);
        setCurrentUser({ name: resolvedName, initials: resolvedInitials });

        if (categoriesData && categoriesData.length > 0) {
          const dbNames = Array.from(
            new Set(categoriesData.map((c: any) => c.name).filter(Boolean))
          ) as string[];
          if (dbNames.length > 0) {
            setDisciplines(dbNames);
            setNewCategory((prev) => (dbNames.includes(prev) ? prev : dbNames[0]));
          }
        }

        let mergedProjects: Project[] = [];

        if (data && data.length > 0) {
          mergedProjects = data.map((item: any) => ({
            id: item.project_code || item.id,
            name: item.name,
            category: item.category || 'Engineering',
            client: item.client || '—',
            location: item.location || '—',
            revision: item.revision || 'v1.0',
            status: item.status || 'In Design',
            engineer: {
              name: item.engineer_name || resolvedName,
              initials: item.engineer_initials || buildInitials(item.engineer_name || resolvedName),
            },
            lastUpdated: 'Recently',
            fileCount: item.assets?.[0]?.count || 0,
            highValue: item.high_value ?? true,
            myProject: true,
            description: item.description || '',
          }));
        }

        // Merge with local storage cache
        try {
          const storedStr = localStorage.getItem('ekms_created_projects');
          if (storedStr) {
            const storedList = JSON.parse(storedStr);
            storedList.forEach((localItem: any) => {
              if (
                !mergedProjects.some(
                  (p) =>
                    p.id.toLowerCase() === (localItem.id || localItem.project_code)?.toLowerCase()
                )
              ) {
                mergedProjects.unshift({
                  id: localItem.project_code || localItem.id,
                  name: localItem.name,
                  category: localItem.category || 'Engineering',
                  client: localItem.client || '—',
                  location: localItem.location || '—',
                  revision: 'v1.0',
                  status: 'In Design',
                  engineer: { name: resolvedName, initials: resolvedInitials },
                  lastUpdated: 'Recently',
                  fileCount: localItem.files ? localItem.files.length : 0,
                  highValue: true,
                  myProject: true,
                  description: localItem.description || '',
                });
              }
            });
          }
        } catch (e) {
          console.warn('Error reading local cache projects:', e);
        }

        const uniqueProjectsMap = new Map<string, Project>();
        mergedProjects.forEach((p) => {
          const k = p.id.toLowerCase();
          if (!uniqueProjectsMap.has(k)) {
            uniqueProjectsMap.set(k, p);
          }
        });

        setProjectsList(Array.from(uniqueProjectsMap.values()));
      } catch (err) {
        console.error('Exception querying Supabase projects:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadProjects();

    const handleProfileUpdate = () => {
      loadProjects();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('user_profile_updated', handleProfileUpdate);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('user_profile_updated', handleProfileUpdate);
      }
    };
  }, []);

  const addFilesToQueue = (filesList: FileList | File[]) => {
    const filesArray = Array.from(filesList);
    if (filesArray.length === 0) return;

    filesArray.forEach((f, idx) => {
      const lowerName = f.name.toLowerCase();
      let detectedRenderer: QueuedFile['rendererType'] = 'text';
      let detectedSection = 'Specifications';

      if (lowerName.endsWith('.dwg') || lowerName.endsWith('.drawio')) {
        detectedRenderer = 'drawio';
        detectedSection = 'Drawings';
      } else if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.csv')) {
        detectedRenderer = 'excel';
        detectedSection = 'BOQ';
      } else if (lowerName.endsWith('.puml')) {
        detectedRenderer = 'plantuml';
        detectedSection = 'Specifications';
      } else if (lowerName.endsWith('.md')) {
        detectedRenderer = 'markdown';
        detectedSection = 'Specifications';
      } else if (
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.log') ||
        lowerName.endsWith('.conf') ||
        lowerName.endsWith('.sh') ||
        lowerName.endsWith('.json') ||
        lowerName.endsWith('.yaml') ||
        lowerName.endsWith('.yml') ||
        lowerName.endsWith('.ini')
      ) {
        detectedRenderer = 'text';
        detectedSection = 'Specifications';
      } else if (lowerName.endsWith('.pdf')) {
        detectedRenderer = 'pdf';
        detectedSection = 'Drawings';
      } else if (
        lowerName.endsWith('.png') ||
        lowerName.endsWith('.jpg') ||
        lowerName.endsWith('.jpeg')
      ) {
        detectedRenderer = 'image';
        detectedSection = 'Drawings';
      }

      const formattedSize =
        f.size > 1024 * 1024
          ? `${(f.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.max(1, Math.round(f.size / 1024))} KB`;

      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        const newItem: QueuedFile = {
          id: `q-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`,
          name: f.name,
          section: detectedSection,
          rendererType: detectedRenderer,
          size: formattedSize,
          sizeBytes: f.size,
          fileDataUrl: dataUrl,
        };
        setAttachedFiles((prev) => [...prev, newItem]);
      };
      reader.readAsDataURL(f);
    });
  };

  const handleMultipleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFilesToQueue(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFilesToQueue(e.dataTransfer.files);
    }
  };

  const handleRemoveQueuedFile = (id: string) => {
    setAttachedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateQueuedFile = (
    id: string,
    field: 'section' | 'rendererType',
    value: string
  ) => {
    setAttachedFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const executeDeleteProject = async (projectId: string, projectTitle: string) => {
    try {
      const supabase = createClient();
      const isUuid = (str: string) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

      const { data: projRecord } = await supabase
        .from('projects')
        .select('id, project_code')
        .or(isUuid(projectId) ? `id.eq.${projectId},project_code.eq.${projectId}` : `project_code.eq.${projectId}`)
        .maybeSingle();

      const realUuid = projRecord?.id;
      const realCode = projRecord?.project_code || projectId;

      if (realUuid) {
        await supabase.from('assets').delete().eq('project_id', realUuid);
        await supabase.from('comments').delete().eq('project_id', realUuid);
      }

      try {
        const folderPaths = [realUuid, realCode].filter(Boolean);
        for (const folder of folderPaths) {
          if (!folder) continue;
          const { data: files } = await supabase.storage.from('assets').list(folder);
          if (files && files.length > 0) {
            const filesToRemove = files.map((f: any) => `${folder}/${f.name}`);
            await supabase.storage.from('assets').remove(filesToRemove);
          }
        }
      } catch (storageErr) {
        console.warn('Storage cleanup error:', storageErr);
      }

      if (realUuid) {
        await supabase.from('projects').delete().eq('id', realUuid);
        await supabase.from('activity_logs').insert({
          user_name: currentUser.name,
          action: 'deleted project',
          details: { asset_name: projectTitle },
        });
        await supabase.from('projects').delete().eq('project_code', realCode);
      }

      setProjectsList((prev) =>
        prev.filter(
          (p) =>
            p.id.toLowerCase() !== projectId.toLowerCase() &&
            p.id.toLowerCase() !== realCode.toLowerCase()
        )
      );
      setSelectedIds((prev) => prev.filter((id) => id !== projectId && id !== realCode));

      try {
        localStorage.removeItem(`ekms_project_files_${projectId.toLowerCase()}`);
        localStorage.removeItem(`ekms_project_files_${realCode.toLowerCase()}`);

        const storedStr = localStorage.getItem('ekms_created_projects');
        if (storedStr) {
          const storedList = JSON.parse(storedStr);
          const updated = storedList.filter(
            (p: any) =>
              p.id?.toLowerCase() !== projectId.toLowerCase() &&
              p.project_code?.toLowerCase() !== projectId.toLowerCase() &&
              p.id?.toLowerCase() !== realCode.toLowerCase() &&
              p.project_code?.toLowerCase() !== realCode.toLowerCase()
          );
          localStorage.setItem('ekms_created_projects', JSON.stringify(updated));
        }
      } catch (e) {
        console.warn('Error updating local storage cache on delete:', e);
      }
    } catch (err) {
      console.error('Error deleting project:', err);
    }
  };

  const handleDeleteProject = (projectId: string, projectTitle: string) => {
    setConfirmState({
      isOpen: true,
      title: 'Delete Engineering Project',
      message: `Are you sure you want to permanently delete "${projectTitle}" (${projectId})?\n\nThis will remove the project, all attached technical files, comments, and audit history.`,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        await executeDeleteProject(projectId, projectTitle);
      },
    });
  };

  const handleBulkDelete = () => {
    const ids = [...selectedIds];
    setConfirmState({
      isOpen: true,
      title: `Delete ${ids.length} Selected Projects`,
      message: `Permanently delete ${ids.length} selected engineering project(s) and their associated technical files and history?`,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        for (const id of ids) {
          await executeDeleteProject(id, id);
        }
      },
    });
  };

  const filteredProjects = projectsList.filter((proj) => {
    if (activeTab === 'my' && !proj.myProject) return false;
    if (activeTab === 'high' && !proj.highValue) return false;
    if (categoryFilter !== 'All' && proj.category !== categoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        proj.name.toLowerCase().includes(q) ||
        proj.id.toLowerCase().includes(q) ||
        proj.client.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredProjects.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredProjects.map((p) => p.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newClient) return;
    setCreating(true);

    try {
      const supabase = createClient();

      const { data: projData, error: projErr } = await supabase
        .from('projects')
        .insert({
          project_code: newCode,
          name: newName,
          category: newCategory,
          client: newClient,
          location: newLocation,
          revision: 'v1.0',
          status: 'In Design',
          engineer_name: currentUser.name,
          engineer_initials: currentUser.initials,
          high_value: true,
          description: newDescription,
        })
        .select()
        .single();

      if (projData) {
        await supabase.from('activity_logs').insert({
          project_id: projData.id,
          user_name: currentUser.name,
          action: 'created project',
          details: { asset_name: projData.name },
        });
      }

      if (projErr && projErr.message) {
        console.warn('Supabase project creation info:', projErr.message);
      }

      const targetProjectId = projData?.id || newCode;

      if (attachFilesEnabled && attachedFiles.length > 0) {
        await Promise.all(
          attachedFiles.map(async (file) => {
            try {
              let blobToUpload: Blob | null = null;
              let mimeType = 'application/octet-stream';

              if (file.fileDataUrl) {
                mimeType =
                  file.fileDataUrl.match(/data:(.*?);/)?.[1] || 'application/octet-stream';
                if (file.fileDataUrl.includes(';base64,')) {
                  const base64 = file.fileDataUrl.split(';base64,')[1];
                  const binaryStr = window.atob(base64);
                  const bytes = new Uint8Array(binaryStr.length);
                  for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                  }
                  blobToUpload = new Blob([bytes], { type: mimeType });
                } else if (file.fileDataUrl.startsWith('data:')) {
                  const rawData = decodeURIComponent(file.fileDataUrl.split(',')[1] || '');
                  blobToUpload = new Blob([rawData], { type: mimeType });
                }
              } else {
                if (file.name.endsWith('.drawio')) {
                  const res = await fetch('/api/drawio');
                  if (res.ok) {
                    const text = await res.text();
                    blobToUpload = new Blob([text], { type: 'application/xml' });
                    mimeType = 'application/xml';
                  }
                } else if (file.name.endsWith('.pdf')) {
                  const res = await fetch(`/api/pdf?file=${encodeURIComponent(file.name)}`);
                  if (res.ok) {
                    blobToUpload = await res.blob();
                    mimeType = 'application/pdf';
                  }
                }
              }

              if (blobToUpload) {
                const projectFolder = newCode || targetProjectId;
                const storagePath = `${projectFolder}/${file.name}`;
                await supabase.storage.from('assets').upload(storagePath, blobToUpload, {
                  contentType: mimeType,
                  upsert: true,
                  cacheControl: '86400',
                });
              }
            } catch (storageErr) {
              console.warn('Supabase storage upload error:', storageErr);
            }
          })
        );

        const assetsToInsert = attachedFiles.map((file, index) => ({
          project_id: targetProjectId,
          name: file.name,
          folder: file.section,
          type: file.rendererType.toUpperCase(),
          size_display: file.size,
          size_bytes: file.sizeBytes || 0,
          renderer_type: file.rendererType,
          render_enabled: true,
          version: 'v1.0',
          section: file.section,
          display_order: index + 1,
          storage_path: `${newCode || targetProjectId}/${file.name}`,
        }));

        await supabase.from('assets').insert(assetsToInsert);
      }

      const newProjFiles = attachedFiles.map((file, idx) => ({
        id: `f-${Date.now()}-${idx}`,
        name: file.name,
        folder: file.section,
        type: file.rendererType.toUpperCase(),
        size: file.size,
        updatedAt: 'Just now',
        rendererType: file.rendererType,
        renderEnabled: true,
        version: 'v1.0',
        section: file.section,
        displayOrder: idx + 1,
      }));

      const newProjRecord = {
        id: newCode,
        project_code: newCode,
        name: newName,
        category: newCategory,
        client: newClient,
        location: newLocation,
        description: newDescription,
        files: newProjFiles,
      };

      try {
        const storedStr = localStorage.getItem('ekms_created_projects') || '[]';
        const storedList = JSON.parse(storedStr);
        storedList.unshift(newProjRecord);
        localStorage.setItem('ekms_created_projects', JSON.stringify(storedList));
        localStorage.setItem(
          `ekms_project_files_${newCode.toLowerCase()}`,
          JSON.stringify(newProjFiles)
        );
      } catch (e) {
        console.warn('Could not update ekms_created_projects cache:', e);
      }

      const newProj: Project = {
        id: newCode,
        name: newName,
        category: newCategory,
        client: newClient,
        location: newLocation,
        revision: 'v1.0',
        status: 'In Design',
        engineer: { name: currentUser.name, initials: currentUser.initials },
        lastUpdated: 'Just now',
        fileCount: attachFilesEnabled ? attachedFiles.length : 0,
        highValue: true,
        myProject: true,
        description: newDescription,
      };

      setProjectsList([newProj, ...projectsList]);
      setShowNewModal(false);
      setNewName('');
      setNewClient('');
      setNewDescription('');
      setAttachedFiles([]);
      setNewCode(`PRJ-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
    } catch (err) {
      console.error('Exception creating project:', err);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-[#f3f2ee]">
      <TopHeader
        breadcrumb={{ category: 'Workspace', categoryHref: '/', title: 'Project Catalog' }}
        onSearch={setSearchQuery}
      />

      <PageHeader
        eyebrow="Engineering Portfolio"
        title="Project Catalog & Deliverables"
        description="Manage enterprise AV, networking, BAS, and data center project packages with versioned CAD schematics, BOQs, and hardware schedules."
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Projects' }]}
        actions={
          <>
            {selectedIds.length > 0 && (
              <Button variant="danger" size="sm" icon="delete" onClick={handleBulkDelete}>
                Delete Selected ({selectedIds.length})
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              icon="add"
              onClick={() => setShowNewModal(true)}
            >
              Register New Project
            </Button>
          </>
        }
        tabs={
          <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
            {[
              { key: 'all' as const, label: 'All Projects', count: projectsList.length },
              {
                key: 'my' as const,
                label: 'My Projects',
                count: projectsList.filter((p) => p.myProject).length,
              },
              {
                key: 'high' as const,
                label: 'High Value Megaprojects',
                count: projectsList.filter((p) => p.highValue).length,
              },
            ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`pb-3 px-1 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 cursor-pointer ${active
                    ? 'text-[#8c3f23] border-[#8c3f23]'
                    : 'text-stone-600 border-transparent hover:text-stone-900'
                    }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${active
                      ? 'bg-[#fbf3ef] text-[#8c3f23]'
                      : 'bg-stone-200/80 text-stone-600'
                      }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        }
      />

      <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto flex flex-col gap-5">
        {/* Filter Controls Card */}
        <div className="bg-white border border-stone-200 rounded-lg px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                Discipline:
              </span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="border border-stone-300 rounded-md px-3 py-1.5 text-xs font-medium text-stone-900 bg-stone-50 hover:bg-white focus:bg-white focus:outline-none focus:border-[#8c3f23] transition-colors"
              >
                <option value="All">All Disciplines</option>
                {Array.from(new Set([...disciplines, ...projectsList.map((p) => p.category).filter(Boolean)])).map((disc) => (
                  <option key={disc} value={disc}>
                    {disc}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative min-w-[220px]">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-stone-400">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter projects by code, title, client..."
                className="w-full pl-8 pr-3 py-1.5 rounded-md border border-stone-300 bg-stone-50 focus:bg-white text-xs text-stone-900 placeholder-stone-400 focus:outline-none focus:border-[#8c3f23]"
              />
            </div>

            {(categoryFilter !== 'All' || searchQuery.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('All');
                  setSearchQuery('');
                }}
                className="text-xs font-semibold text-[#8c3f23] hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>

          <div className="text-xs text-stone-500 tabular-nums">
            Showing <strong className="text-stone-900">{filteredProjects.length}</strong> of{' '}
            {projectsList.length} engineering projects
          </div>
        </div>

        {/* Projects Data Table */}
        <Card>
          <CardHeader
            icon="folder_open"
            title="Registered Engineering Workspaces"
            subtitle="Click any project code or title to open its 3-pane schematic, BOQ, and equipment workspace"
          />

          {isLoading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-xs text-stone-500">
              <span className="material-symbols-outlined animate-spin text-[#8c3f23] text-[18px]">
                progress_activity
              </span>
              <span>Loading engineering projects...</span>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="folder_off"
                title="No matching engineering projects"
                description="Try clearing your discipline filter or search query, or register a new project."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    icon="add"
                    onClick={() => setShowNewModal(true)}
                  >
                    Register New Project
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-stone-50 text-[11px] font-semibold uppercase tracking-wider text-stone-600 border-b border-stone-200 select-none">
                  <tr>
                    <th className="py-3 px-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          selectedIds.length === filteredProjects.length &&
                          filteredProjects.length > 0
                        }
                        onChange={toggleSelectAll}
                        className="rounded border-stone-300"
                        aria-label="Select all projects"
                      />
                    </th>
                    <th className="py-3 px-4 w-32">Project Code</th>
                    <th className="py-3 px-4 min-w-[240px]">Project Title & Scope</th>
                    <th className="py-3 px-4 w-48">Discipline</th>
                    <th className="py-3 px-4 w-36">Client</th>
                    <th className="py-3 px-4 w-32">Location</th>
                    <th className="py-3 px-4 w-28">Status</th>
                    <th className="py-3 px-4 w-16 text-center">Files</th>
                    <th className="py-3 px-4 w-20 text-center">Rev</th>
                    <th className="py-3 px-4 w-32 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/80 text-[13px] text-stone-700">
                  {filteredProjects.map((proj, idx) => (
                    <tr
                      key={`${proj.id}-${idx}`}
                      className={`hover:bg-stone-50 transition-colors ${selectedIds.includes(proj.id) ? 'bg-stone-100/70' : ''
                        }`}
                    >
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(proj.id)}
                          onChange={() => toggleSelectRow(proj.id)}
                          className="rounded border-stone-300"
                          aria-label={`Select ${proj.name}`}
                        />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#8c3f23] whitespace-nowrap">
                        <Link
                          href={`/projects/${encodeURIComponent(proj.id)}`}
                          className="hover:underline"
                        >
                          {proj.id}
                        </Link>
                      </td>
                      <td className="py-3 px-4">
                        <Link
                          href={`/projects/${encodeURIComponent(proj.id)}`}
                          className="font-semibold text-stone-900 hover:text-[#8c3f23] transition-colors block"
                        >
                          {proj.name}
                        </Link>
                        {proj.description && (
                          <p className="text-[11px] text-stone-500 truncate max-w-md mt-0.5">
                            {proj.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600">{proj.category}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-stone-800">
                        {proj.client}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600">{proj.location}</td>
                      <td className="py-3 px-4">
                        <Badge variant={getStatusBadgeVariant(proj.status)} dot>
                          {proj.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs font-semibold text-stone-800 tabular-nums">
                        {proj.fileCount}
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-xs text-stone-600 tabular-nums">
                        {proj.revision}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/projects/${encodeURIComponent(proj.id)}`}
                            className="px-2.5 py-1 rounded-md bg-white border border-stone-300 text-stone-800 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <span>Open</span>
                            <span className="material-symbols-outlined text-[14px]">
                              arrow_forward
                            </span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDeleteProject(proj.id, proj.name)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                            title={`Delete project ${proj.id}`}
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </main>

      <AppFooter />

      {/* Register New EKMS Project Modal */}
      <Modal
        isOpen={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="Register New Engineering Project"
        subtitle="Initialize project workspace metadata and attach technical deliverables"
        icon="create_new_folder"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateProject} className="p-5 flex flex-col gap-5">
          {/* Section 1: Project Metadata */}
          <div className="flex flex-col gap-3.5">
            <h4 className="text-xs font-semibold text-stone-900 uppercase tracking-wider border-b border-stone-200 pb-1.5">
              1. Project Identification
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">
                  Project Code / ID <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-md px-3 py-1.5 text-xs font-mono font-semibold text-stone-900 focus:bg-white focus:outline-none focus:border-[#8c3f23]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">
                  Engineering Discipline
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full border border-stone-300 rounded-md px-3 py-1.5 text-xs text-stone-900 bg-white focus:outline-none focus:border-[#8c3f23]"
                >
                  {disciplines.map((disc) => (
                    <option key={disc} value={disc}>
                      {disc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-700 block mb-1">
                Project Title <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Enterprise Command Center Facility"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full border border-stone-300 rounded-md px-3 py-1.5 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">
                  Client Organization <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Global Enterprise Corp"
                  value={newClient}
                  onChange={(e) => setNewClient(e.target.value)}
                  className="w-full border border-stone-300 rounded-md px-3 py-1.5 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">
                  Location / Site
                </label>
                <input
                  type="text"
                  placeholder="e.g. Campus North, Building 4"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="w-full border border-stone-300 rounded-md px-3 py-1.5 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-700 block mb-1">
                Engineering Scope / Description
              </label>
              <textarea
                rows={2}
                placeholder="Auditorium matrix routing, acoustics, and low-voltage distribution..."
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="w-full border border-stone-300 rounded-md p-2.5 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23]"
              />
            </div>
          </div>

          {/* Section 2: Multi-File Attachments Queue */}
          <div className="flex flex-col gap-3">
            <div className="flex justify-between items-center border-b border-stone-200 pb-1.5">
              <h4 className="text-xs font-semibold text-stone-900 uppercase tracking-wider">
                2. Initial Technical Files ({attachedFiles.length})
              </h4>
              <label className="flex items-center gap-2 text-xs font-medium text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachFilesEnabled}
                  onChange={(e) => setAttachFilesEnabled(e.target.checked)}
                  className="rounded border-stone-300 text-[#8c3f23]"
                />
                <span>Attach Files on Creation</span>
              </label>
            </div>

            {attachFilesEnabled && (
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-lg flex flex-col gap-3">
                <div
                  onDrop={handleDrop}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border-2 border-dashed rounded-md transition-colors ${isDragging
                    ? 'border-[#8c3f23] bg-stone-100/70'
                    : 'border-stone-300 bg-white'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[28px] text-stone-500">
                      cloud_upload
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-stone-900">
                        Drag & drop files here, or browse
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Supports CAD (.drawio/.dwg), PDF, Excel (.xlsx), PlantUML (.puml), Markdown (.md)
                      </p>
                    </div>
                  </div>

                  <label className="px-3.5 py-1.5 bg-[#1c1917] text-white hover:bg-[#292524] transition-colors rounded-md text-xs font-semibold cursor-pointer flex items-center gap-1.5 shrink-0">
                    <span className="material-symbols-outlined text-[15px]">folder_open</span>
                    <span>Browse Files</span>
                    <input
                      type="file"
                      multiple
                      onChange={handleMultipleFilesSelected}
                      className="hidden"
                    />
                  </label>
                </div>

                {attachedFiles.length > 0 ? (
                  <div className="border border-stone-200 rounded-md bg-white overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-stone-50 font-semibold text-stone-600 border-b border-stone-200">
                        <tr>
                          <th className="p-2.5">File Name</th>
                          <th className="p-2.5 w-32">Section</th>
                          <th className="p-2.5 w-36">Renderer</th>
                          <th className="p-2.5 w-20">Size</th>
                          <th className="p-2.5 w-10 text-center">Del</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {attachedFiles.map((file) => (
                          <tr key={file.id} className="hover:bg-stone-50">
                            <td className="p-2 font-medium text-stone-900 break-words max-w-[220px]">
                              {file.name}
                            </td>
                            <td className="p-2">
                              <select
                                value={file.section}
                                onChange={(e) =>
                                  handleUpdateQueuedFile(file.id, 'section', e.target.value)
                                }
                                className="w-full border border-stone-300 bg-white rounded p-1 text-[11px] text-stone-800"
                              >
                                <option>Drawings</option>
                                <option>BOQ</option>
                                <option>Specifications</option>
                              </select>
                            </td>
                            <td className="p-2">
                              <select
                                value={file.rendererType}
                                onChange={(e) =>
                                  handleUpdateQueuedFile(file.id, 'rendererType', e.target.value)
                                }
                                className="w-full border border-stone-300 bg-white rounded p-1 text-[11px] font-mono text-[#8c3f23]"
                              >
                                <option value="drawio">Draw.io (.dwg)</option>
                                <option value="excel">Excel (.xlsx)</option>
                                <option value="pdf">PDF (.pdf)</option>
                                <option value="plantuml">PlantUML (.puml)</option>
                                <option value="image">Image (.png)</option>
                                <option value="markdown">Markdown (.md)</option>
                              </select>
                            </td>
                            <td className="p-2 font-mono text-[11px] text-stone-500">
                              {file.size}
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveQueuedFile(file.id)}
                                className="text-stone-400 hover:text-rose-600 p-1 rounded"
                                title="Remove from queue"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-stone-500 text-center py-2">
                    No files queued yet.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
            <Button variant="outline" size="sm" onClick={() => setShowNewModal(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              icon="check_circle"
              loading={creating}
            >
              {creating
                ? `Saving Project & ${attachedFiles.length} Files...`
                : `Create Project (${attachedFiles.length} Files)`}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmText="Delete Permanently"
        isDestructive
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
