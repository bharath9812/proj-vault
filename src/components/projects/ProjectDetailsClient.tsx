'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { TopHeader } from '@/components/layout/TopHeader';
import { AppFooter } from '@/components/layout/AppFooter';
import { createClient } from '@/lib/supabase/client';
import { FileItem } from '@/lib/data';
import { DrawioOfficialViewer } from '@/components/renderers/DrawioOfficialViewer';
import { PdfViewer } from '@/components/renderers/PdfViewer';
import { PlantumlViewer } from '@/components/renderers/PlantumlViewer';
import {
  fetchAssetWith3TierCache,
  invalidateAssetCache,
  primeAssetCache,
} from '@/lib/cache/asset-cache-engine';
import { ProjectProduct, StagedProductItem } from '@/types/project-products';
import { AttachProductModal } from './AttachProductModal';
import { ProjectProductsView } from './ProjectProductsView';
import { Badge, getStatusBadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { AlertBanner } from '@/components/ui/AlertBanner';

interface ProjectDetailsClientProps {
  decodedId: string;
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
  latencyMs?: number;
  cacheTier?: 'L1' | 'L2' | 'L3' | 'Fallback';
}

function getFileVisualMeta(file: FileItem) {
  const lower = (file.name || '').toLowerCase();
  if (file.rendererType === 'pdf' || lower.endsWith('.pdf')) {
    return { icon: 'picture_as_pdf', color: 'text-stone-500' };
  }
  if (file.rendererType === 'excel' || lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
    return { icon: 'table_chart', color: 'text-stone-500' };
  }
  if (file.rendererType === 'drawio' || lower.endsWith('.drawio') || lower.endsWith('.dwg')) {
    return { icon: 'schema', color: 'text-stone-500' };
  }
  if (file.rendererType === 'plantuml' || lower.endsWith('.puml')) {
    return { icon: 'account_tree', color: 'text-stone-500' };
  }
  if (file.rendererType === 'image' || lower.endsWith('.png') || lower.endsWith('.jpg')) {
    return { icon: 'image', color: 'text-stone-500' };
  }
  if (file.rendererType === 'markdown' || lower.endsWith('.md')) {
    return { icon: 'article', color: 'text-stone-500' };
  }
  return { icon: 'description', color: 'text-stone-500' };
}

export function ProjectDetailsClient({ decodedId }: ProjectDetailsClientProps) {
  const router = useRouter();

  const [project, setProject] = useState<any>({
    id: decodedId,
    project_code: decodedId,
    name: 'Loading project...',
    category: '—',
    client: '—',
    location: '—',
    revision: 'v1.0',
    status: 'In Design',
    engineer_name: '—',
    description: '',
  });
  const [projectLoading, setProjectLoading] = useState(true);
  const [projectNotFound, setProjectNotFound] = useState(false);
  const [currentUserName, setCurrentUserName] = useState('Engineer');

  const [isEditingProjectInfo, setIsEditingProjectInfo] = useState(false);
  const [editProjectData, setEditProjectData] = useState<any>(null);
  const [savingProjectInfo, setSavingProjectInfo] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    variant: 'success' | 'error' | 'info' | 'warning';
    message: string;
  } | null>(null);

  const [fileList, setFileList] = useState<FileItem[]>([]);
  const [activeFile, setActiveFile] = useState<FileItem | null>(null);
  const [centerViewMode, setCenterViewMode] = useState<'renderer' | 'fileList' | 'products'>(
    'renderer'
  );
  const [projectProducts, setProjectProducts] = useState<ProjectProduct[]>([]);
  const [showAttachProductModal, setShowAttachProductModal] = useState(false);

  // Filters for repository & file list
  const [treeSearch, setTreeSearch] = useState('');
  const [fileTableSearch, setFileTableSearch] = useState('');
  const [fileSectionFilter, setFileSectionFilter] = useState<'All' | 'Drawings' | 'Specifications' | 'BOQ'>('All');

  // Excel SheetJS Dynamic Workbook Parsing State
  const [excelSheets, setExcelSheets] = useState<string[]>([]);
  const [activeExcelSheet, setActiveExcelSheet] = useState<string>('');
  const [dynamicExcelData, setDynamicExcelData] = useState<{ [sheetName: string]: any[][] }>({});

  // Layout Controls (Compact project header + clean 3-tab inspector)
  const [projectHeaderCompact, setProjectHeaderCompact] = useState(true);
  const [leftTreeCollapsed, setLeftTreeCollapsed] = useState(false);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [rightPanelTab, setRightPanelTab] = useState<
    'metadata' | 'activity' | 'comments'
  >('metadata');
  const [comments, setComments] = useState<any[]>([]);
  const [commentScope, setCommentScope] = useState<'all' | 'file'>('all');
  const [assetActivityLogs, setAssetActivityLogs] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');

  // Add File Modal State
  const [showAddFileModal, setShowAddFileModal] = useState(false);
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [isModalDragging, setIsModalDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [openFileMenuId, setOpenFileMenuId] = useState<string | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreMenuOpen && !openFileMenuId) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
      if (openFileMenuId) {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('[data-file-action-menu]')) {
          setOpenFileMenuId(null);
        }
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setOpenFileMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [moreMenuOpen, openFileMenuId]);

  // Reusable Enterprise Confirm Dialog State
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
  });

  const showConfirm = (options: {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }) => {
    setConfirmDialog({
      isOpen: true,
      title: options.title,
      message: options.message,
      confirmText: options.confirmText || 'Confirm',
      cancelText: options.cancelText || 'Cancel',
      isDestructive: options.isDestructive ?? true,
      onConfirm: () => {
        options.onConfirm();
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  // Restore and Persist UI State
  useEffect(() => {
    try {
      const mode = localStorage.getItem(`ekms_center_view_${decodedId.toLowerCase()}`);
      if (mode === 'renderer' || mode === 'fileList' || mode === 'products')
        setCenterViewMode(mode);

      const tab = localStorage.getItem(`ekms_right_tab_${decodedId.toLowerCase()}`);
      if (tab === 'metadata' || tab === 'activity' || tab === 'comments') {
        setRightPanelTab(tab);
      }

      const rpc = localStorage.getItem(`ekms_right_panel_collapsed_${decodedId.toLowerCase()}`);
      if (rpc === 'true') setRightPanelCollapsed(true);
      else if (rpc === 'false') setRightPanelCollapsed(false);
      else if (typeof window !== 'undefined' && window.innerWidth < 1280) {
        setRightPanelCollapsed(true);
      }

      const ltc = localStorage.getItem(`ekms_left_tree_collapsed_${decodedId.toLowerCase()}`);
      if (ltc === 'true') setLeftTreeCollapsed(true);
      if (ltc === 'false') setLeftTreeCollapsed(false);
    } catch { }
  }, [decodedId]);

  useEffect(() => {
    try {
      localStorage.setItem(`ekms_center_view_${decodedId.toLowerCase()}`, centerViewMode);
      localStorage.setItem(`ekms_right_tab_${decodedId.toLowerCase()}`, rightPanelTab);
      localStorage.setItem(
        `ekms_right_panel_collapsed_${decodedId.toLowerCase()}`,
        String(rightPanelCollapsed)
      );
      localStorage.setItem(
        `ekms_left_tree_collapsed_${decodedId.toLowerCase()}`,
        String(leftTreeCollapsed)
      );
      if (activeFile) {
        localStorage.setItem(`ekms_active_file_${decodedId.toLowerCase()}`, activeFile.id);
      }
    } catch { }
  }, [centerViewMode, rightPanelTab, rightPanelCollapsed, leftTreeCollapsed, activeFile, decodedId]);

  // Load active authenticated user name for audit logs & comments
  useEffect(() => {
    const supabase = createClient();
    supabase.auth
      ?.getSession()
      ?.then((res: any) => {
        const u = res?.data?.session?.user;
        const name = u?.user_metadata?.full_name || u?.email?.split('@')[0];
        if (name) setCurrentUserName(name);
      })
      ?.catch(() => {});
  }, []);

  // Dynamic Excel Parsing via SheetJS when active file changes
  useEffect(() => {
    setExcelSheets([]);
    setActiveExcelSheet('');
    setDynamicExcelData({});

    if (!activeFile) return;

    const lowerName = activeFile.name.toLowerCase();
    if (
      activeFile.rendererType === 'excel' ||
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.csv')
    ) {
      if (activeFile.fileDataUrl) {
        try {
          const base64Data = activeFile.fileDataUrl.split(',')[1] || activeFile.fileDataUrl;
          const wb = XLSX.read(base64Data, { type: 'base64' });

          if (wb.SheetNames && wb.SheetNames.length > 0) {
            setExcelSheets(wb.SheetNames);
            setActiveExcelSheet(wb.SheetNames[0]);

            const parsedSheets: { [key: string]: any[][] } = {};
            wb.SheetNames.forEach((sheetName) => {
              const ws = wb.Sheets[sheetName];
              const jsonRows = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });

              let maxColIndex = -1;
              jsonRows.forEach((row) => {
                if (Array.isArray(row)) {
                  for (let i = row.length - 1; i >= 0; i--) {
                    if (
                      row[i] !== undefined &&
                      row[i] !== null &&
                      String(row[i]).trim() !== ''
                    ) {
                      if (i > maxColIndex) maxColIndex = i;
                      break;
                    }
                  }
                }
              });

              if (maxColIndex >= 0) {
                const cleanedRows = jsonRows
                  .map((row) => {
                    if (!Array.isArray(row)) return [];
                    return row.slice(0, maxColIndex + 1);
                  })
                  .filter((row: any) =>
                    row.some(
                      (cell: any) =>
                        cell !== undefined && cell !== null && String(cell).trim() !== ''
                    )
                  );

                parsedSheets[sheetName] = cleanedRows;
              } else {
                parsedSheets[sheetName] = jsonRows;
              }
            });
            setDynamicExcelData(parsedSheets);
          }
        } catch (err) {
          console.warn('Dynamic SheetJS parsing fallback:', err);
        }
      }
    }
  }, [activeFile]);

  // Fetch Live Data from Supabase & Local Cache
  useEffect(() => {
    async function loadProjectData() {
      setProjectLoading(true);
      setProjectNotFound(false);
      try {
        const supabase = createClient();

        let localFiles: FileItem[] = [];
        let foundLocalProject = false;
        try {
          const dedicatedKey = `ekms_project_files_${decodedId.toLowerCase()}`;
          const dedicatedStr = localStorage.getItem(dedicatedKey);
          if (dedicatedStr) {
            const parsed = JSON.parse(dedicatedStr);
            if (Array.isArray(parsed) && parsed.length > 0) {
              localFiles = parsed;
            }
          }

          const storedProjectsStr = localStorage.getItem('ekms_created_projects');
          if (storedProjectsStr) {
            const storedProjects = JSON.parse(storedProjectsStr);
            const foundLocal = storedProjects.find(
              (p: any) =>
                p.id?.toLowerCase() === decodedId.toLowerCase() ||
                p.project_code?.toLowerCase() === decodedId.toLowerCase()
            );
            if (foundLocal) {
              foundLocalProject = true;
              setProject({
                id: foundLocal.id || decodedId,
                project_code: foundLocal.id || decodedId,
                name: foundLocal.name,
                category: foundLocal.category || 'Engineering',
                client: foundLocal.client || '—',
                location: foundLocal.location || '—',
                revision: 'v1.0',
                status: 'In Design',
                engineer_name: foundLocal.engineer_name || currentUserName,
                engineer_initials: foundLocal.engineer_initials || 'EN',
                description: foundLocal.description || '',
              });
              if (localFiles.length === 0 && foundLocal.files && foundLocal.files.length > 0) {
                localFiles = foundLocal.files;
              }
            }
          }
        } catch (e) {
          console.warn('Could not parse local projects cache:', e);
        }

        const isUuid = (str: string) =>
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

        const { data: projData } = await supabase
          .from('projects')
          .select('*')
          .or(
            isUuid(decodedId)
              ? `project_code.eq.${decodedId},id.eq.${decodedId}`
              : `project_code.eq.${decodedId}`
          )
          .single();

        let selectedFiles: FileItem[] = [];

        if (projData) {
          setProject(projData);
          setProjectNotFound(false);

          const { data: assetsData } = await supabase
            .from('assets')
            .select('*')
            .or(
              isUuid(projData.project_code)
                ? `project_id.eq.${projData.id},project_id.eq.${projData.project_code}`
                : `project_id.eq.${projData.id}`
            )
            .order('display_order', { ascending: true });

          if (assetsData && assetsData.length > 0) {
            selectedFiles = assetsData.map((item: any) => ({
              id: item.id,
              name: item.name,
              folder: item.folder || item.section || 'Drawings',
              type: item.type || 'DWG / CAD',
              size: item.size_display || '—',
              updatedAt:
                item.updated_at || item.created_at
                  ? new Date(item.updated_at || item.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                  : 'Recently',
              rendererType: item.renderer_type as any,
              renderEnabled: item.render_enabled ?? true,
              version: item.version || 'v1.0',
              section: item.section || item.folder || 'Drawings',
              displayOrder: item.display_order || 1,
              content: item.content || undefined,
              fileDataUrl: item.content || item.file_data_url || undefined,
              storagePath: item.storage_path || undefined,
              cacheToken: item.updated_at || item.created_at || undefined,
              source:
                item.content || item.file_data_url
                  ? 'PostgreSQL Inline Record'
                  : undefined,
            }));
          }
        } else if (!foundLocalProject) {
          setProjectNotFound(true);
        }

        if (selectedFiles.length === 0 && localFiles.length > 0) {
          selectedFiles = localFiles;
        }

        setFileList(selectedFiles);
        if (selectedFiles.length > 0) {
          const storedActiveId = localStorage.getItem(
            `ekms_active_file_${decodedId.toLowerCase()}`
          );
          if (storedActiveId) {
            const found = selectedFiles.find((f) => f.id === storedActiveId);
            setActiveFile(found || selectedFiles[0]);
          } else {
            setActiveFile(selectedFiles[0]);
          }
        } else {
          setActiveFile(null);
        }

        await loadProjectProducts(
          projData?.id || decodedId,
          projData?.project_code || decodedId
        );
      } catch (err) {
        console.error('Error loading project details:', err);
      } finally {
        setProjectLoading(false);
      }
    }

    loadProjectData();

    // Realtime subscription: auto-invalidate old caches and load latest assets when DB rows change
    const supabase = createClient();
    const channel = supabase
      .channel(`ekms-project-assets-${decodedId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'assets' },
        (payload: any) => {
          const changedName = payload.new?.name || payload.old?.name;
          const changedVersion = payload.new?.version || payload.old?.version || 'v1.0';
          if (changedName) {
            void invalidateAssetCache(decodedId, changedName, changedVersion);
          }
          void loadProjectData();
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [decodedId]);

  const loadProjectProducts = async (projId: string, secondaryId?: string) => {
    const idsToQuery = Array.from(
      new Set(
        [projId, secondaryId, decodedId, project?.id, project?.project_code].filter(
          (x): x is string => !!x && typeof x === 'string'
        )
      )
    );

    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('project_products')
        .select(
          `
          *,
          product:products(
            *,
            brand:brands(*),
            category:product_categories(*),
            family:product_families(*),
            media:product_media(*)
          )
        `
        )
        .in('project_id', idsToQuery)
        .order('created_at', { ascending: true });

      if (data && data.length > 0) {
        setProjectProducts(data);
        try {
          idsToQuery.forEach((id) => {
            localStorage.setItem(
              'ekms_project_products_' + id.toLowerCase(),
              JSON.stringify(data)
            );
          });
        } catch { }
        return;
      }
    } catch (err) {
      console.warn('project_products table query warning:', err);
    }

    try {
      for (const id of idsToQuery) {
        const cached = localStorage.getItem('ekms_project_products_' + id.toLowerCase());
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setProjectProducts(parsed);
            return;
          }
        }
      }
    } catch { }
  };

  useEffect(() => {
    const projId = project?.id || decodedId;
    if (!projId) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`realtime_pp_${projId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_products',
        },
        (payload: any) => {
          if (
            payload.new?.project_id === projId ||
            payload.old?.project_id === projId ||
            payload.new?.project_id === decodedId ||
            payload.old?.project_id === decodedId ||
            payload.new?.project_id === project?.project_code ||
            payload.old?.project_id === project?.project_code
          ) {
            loadProjectProducts(projId, project?.project_code);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [project?.id, project?.project_code, decodedId]);

  const handleAttachProducts = async (stagedItems: StagedProductItem[]) => {
    const supabase = createClient();
    const targetProjectId = project?.id || decodedId;
    const currentList = [...projectProducts];

    for (const item of stagedItems) {
      const existingIdx = currentList.findIndex((pp) => pp.product_id === item.product.id);

      if (existingIdx >= 0) {
        const existing = currentList[existingIdx];
        const newQty = (existing.quantity || 1) + item.quantity;
        const newRole = item.system_role || existing.system_role;
        const newLoc = item.location_tag || existing.location_tag;
        const newNotes = item.notes || existing.notes;

        currentList[existingIdx] = {
          ...existing,
          quantity: newQty,
          system_role: newRole,
          location_tag: newLoc,
          notes: newNotes,
        };

        if (existing.id.startsWith('pp-')) {
          const { data, error } = await supabase
            .from('project_products')
            .insert({
              project_id: targetProjectId,
              product_id: item.product.id,
              quantity: newQty,
              system_role: newRole,
              location_tag: newLoc || '',
              notes: newNotes,
            })
            .select(
              `
              *,
              product:products(
                *,
                brand:brands(*),
                category:product_categories(*),
                family:product_families(*),
                media:product_media(*)
              )
            `
            )
            .single();

          if (error) throw error;
          if (data) currentList[existingIdx] = data;
        } else {
          const { data, error } = await supabase
            .from('project_products')
            .update({
              quantity: newQty,
              system_role: newRole,
              location_tag: newLoc,
              notes: newNotes,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existing.id)
            .select(
              `
              *,
              product:products(
                *,
                brand:brands(*),
                category:product_categories(*),
                family:product_families(*),
                media:product_media(*)
              )
            `
            )
            .single();

          if (error) throw error;
          if (data) currentList[existingIdx] = data;
        }
      } else {
        const { data, error } = await supabase
          .from('project_products')
          .insert({
            project_id: targetProjectId,
            product_id: item.product.id,
            quantity: item.quantity,
            system_role: item.system_role,
            location_tag: item.location_tag || '',
            notes: item.notes,
          })
          .select(
            `
            *,
            product:products(
              *,
              brand:brands(*),
              category:product_categories(*),
              family:product_families(*),
              media:product_media(*)
            )
          `
          )
          .single();

        if (error) throw error;
        if (data) currentList.push(data);
      }
    }

    setProjectProducts(currentList);
    setCenterViewMode('products');
    try {
      localStorage.setItem(
        'ekms_project_products_' + targetProjectId.toLowerCase(),
        JSON.stringify(currentList)
      );
      if (decodedId && decodedId.toLowerCase() !== targetProjectId.toLowerCase()) {
        localStorage.setItem(
          'ekms_project_products_' + decodedId.toLowerCase(),
          JSON.stringify(currentList)
        );
      }
    } catch { }
  };

  const handleUpdateProductQuantity = async (ppId: string, newQty: number) => {
    const projId = project?.id || decodedId;
    const updated = projectProducts.map((pp) =>
      pp.id === ppId ? { ...pp, quantity: newQty } : pp
    );
    setProjectProducts(updated);
    try {
      localStorage.setItem(
        'ekms_project_products_' + projId.toLowerCase(),
        JSON.stringify(updated)
      );
      const supabase = createClient();
      await supabase.from('project_products').update({ quantity: newQty }).eq('id', ppId);
    } catch (e) {
      console.warn('Update product quantity DB warning:', e);
    }
  };

  const handleUpdateProductRoleOrLocation = async (
    ppId: string,
    role: string,
    location: string
  ) => {
    const projId = project?.id || decodedId;
    const updated = projectProducts.map((pp) =>
      pp.id === ppId ? { ...pp, system_role: role, location_tag: location } : pp
    );
    setProjectProducts(updated);
    try {
      localStorage.setItem(
        'ekms_project_products_' + projId.toLowerCase(),
        JSON.stringify(updated)
      );
      const supabase = createClient();
      await supabase
        .from('project_products')
        .update({ system_role: role, location_tag: location })
        .eq('id', ppId);
    } catch (e) {
      console.warn('Update product role/location DB warning:', e);
    }
  };

  const handleRemoveProduct = (ppId: string, productName: string) => {
    showConfirm({
      title: 'Remove Hardware from Project',
      message: `Are you sure you want to remove ${productName} from this project? This will unlink it from the equipment schedule.`,
      confirmText: 'Remove',
      isDestructive: true,
      onConfirm: async () => {
        const projId = project?.id || decodedId;
        const updated = projectProducts.filter((pp) => pp.id !== ppId);
        setProjectProducts(updated);
        try {
          localStorage.setItem(
            'ekms_project_products_' + projId.toLowerCase(),
            JSON.stringify(updated)
          );
          const supabase = createClient();
          await supabase.from('project_products').delete().eq('id', ppId);
        } catch (e) {
          console.warn('Delete project product DB warning:', e);
        }
      },
    });
  };

  const saveProjectFilesToCache = (files: FileItem[]) => {
    try {
      const dedicatedKey = `ekms_project_files_${decodedId.toLowerCase()}`;
      localStorage.setItem(dedicatedKey, JSON.stringify(files));

      const storedProjectsStr = localStorage.getItem('ekms_created_projects') || '[]';
      const storedProjects = JSON.parse(storedProjectsStr);
      const idx = storedProjects.findIndex(
        (p: any) =>
          p.id?.toLowerCase() === decodedId.toLowerCase() ||
          p.project_code?.toLowerCase() === decodedId.toLowerCase()
      );
      if (idx >= 0) {
        storedProjects[idx].files = files;
        localStorage.setItem('ekms_created_projects', JSON.stringify(storedProjects));
      }
    } catch (e) {
      console.warn('Could not save files to local cache:', e);
    }
  };

  const handleDownloadFile = async (file: FileItem) => {
    if (
      file.fileDataUrl &&
      (file.fileDataUrl.startsWith('http://') || file.fileDataUrl.startsWith('https://'))
    ) {
      try {
        const res = await fetch(file.fileDataUrl);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return;
      } catch (err) {
        console.warn('Direct blob download error, falling back to window.open:', err);
        window.open(file.fileDataUrl, '_blank');
        return;
      }
    }

    if (file.fileDataUrl && !file.fileDataUrl.endsWith('loaded')) {
      const a = document.createElement('a');
      a.href = file.fileDataUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    const blob = new Blob([file.content || `Untampered File Asset Payload: ${file.name}`], {
      type: 'application/octet-stream',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // FETCH ASSET VIA ENTERPRISE 3-TIER CACHE ENGINE (NO SHORT-CIRCUIT: CHECKS L1 -> L2 -> L3 + HEAD REVALIDATION)
  useEffect(() => {
    if (!activeFile || !project) return;

    let isMounted = true;
    const projectCacheKey = project.project_code || project.id;

    const fetchStorageAsset = async () => {
      const applyResolvedAsset = (result: {
        text?: string;
        dataUrl?: string;
        source: string;
        latencyMs?: number;
        tier: 'L1' | 'L2' | 'L3' | 'Fallback';
      }) => {
        if (!isMounted) return;
        setActiveFile((prev: any) =>
          prev?.id === activeFile.id
            ? {
              ...prev,
              content: result.text || prev?.content,
              fileDataUrl: result.dataUrl || prev?.fileDataUrl,
              source: result.source,
              latencyMs: result.latencyMs,
              cacheTier: result.tier,
            }
            : prev
        );
        setFileList((prevList: any) =>
          prevList.map((f: any) =>
            f.id === activeFile.id
              ? {
                ...f,
                content: result.text || f.content,
                fileDataUrl: result.dataUrl || f.fileDataUrl,
                source: result.source,
                latencyMs: result.latencyMs,
                cacheTier: result.tier,
              }
              : f
          )
        );
      };

      const handleUpstreamUpdate = (fresh: {
        text?: string;
        dataUrl?: string;
        source: string;
        latencyMs: number;
        tier: 'L1' | 'L2' | 'L3' | 'Fallback';
      }) => {
        if (!isMounted) return;
        applyResolvedAsset(fresh);
      };

      // Files added in local preview without storagePath
      if (activeFile.id.startsWith('f-') && !activeFile.storagePath) {
        if (activeFile.fileDataUrl?.startsWith('data:') || activeFile.content) {
          applyResolvedAsset({
            source: 'Browser Session Upload',
            tier: 'Fallback',
          });
          return;
        }
      }

      const supabase = createClient();
      const candidatePaths = Array.from(
        new Set(
          [
            activeFile.storagePath,
            project.project_code ? `${project.project_code}/${activeFile.name}` : undefined,
            project.id ? `${project.id}/${activeFile.name}` : undefined,
          ].filter((p): p is string => Boolean(p))
        )
      );

      for (const storagePath of candidatePaths) {
        try {
          const {
            data: { publicUrl },
          } = supabase.storage.from('assets').getPublicUrl(storagePath);

          const result = await fetchAssetWith3TierCache({
            projectId: projectCacheKey,
            fileName: activeFile.name,
            version: activeFile.version || 'v1.0',
            cacheToken: activeFile.cacheToken,
            storagePublicUrl: publicUrl,
            rendererType: activeFile.rendererType,
            fallbackContent: activeFile.content,
            onUpdateAvailable: handleUpstreamUpdate,
          });
          applyResolvedAsset(result);
          return;
        } catch {
          // Try next candidate path or fallback cleanly
        }
      }

      // If no cloud blob exists (e.g., seeded project without uploaded binary), try local /api fallback silently
      const fallbackUrl =
        activeFile.rendererType === 'drawio'
          ? '/api/drawio'
          : activeFile.rendererType === 'pdf'
            ? `/api/pdf?file=${encodeURIComponent(activeFile.name)}`
            : null;

      if (fallbackUrl) {
        try {
          const result = await fetchAssetWith3TierCache({
            projectId: projectCacheKey,
            fileName: activeFile.name,
            version: activeFile.version || 'v1.0',
            cacheToken: activeFile.cacheToken,
            storagePublicUrl: fallbackUrl,
            rendererType: activeFile.rendererType,
            fallbackContent: activeFile.content,
            onUpdateAvailable: handleUpstreamUpdate,
          });
          applyResolvedAsset(result);
          return;
        } catch (err) {
          console.warn('Asset storage and local fallback unavailable:', activeFile.name, err);
        }
      }

      if (activeFile.rendererType === 'excel') {
        applyResolvedAsset({
          source: 'Built-in Fallback Data',
          tier: 'Fallback',
        });
      }
    };

    fetchStorageAsset();

    return () => {
      isMounted = false;
    };
  }, [activeFile?.id, activeFile?.cacheToken, project?.id]);

  // FETCH PROJECT & ASSET COMMENTS + ACTIVITY LOGS
  useEffect(() => {
    if (!project?.id) return;
    const isUuid = (str: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

    const persistedAssetIds = fileList
      .map((f) => f.id)
      .filter((id) => isUuid(id));

    if (!isUuid(project.id) && persistedAssetIds.length === 0) return;

    let isMounted = true;

    const fetchAssetMeta = async () => {
      try {
        const supabase = createClient();
        const commentsPromise =
          persistedAssetIds.length > 0
            ? supabase
              .from('comments')
              .select('*')
              .in('asset_id', persistedAssetIds)
              .order('created_at', { ascending: true })
            : activeFile && isUuid(activeFile.id)
              ? supabase
                .from('comments')
                .select('*')
                .eq('asset_id', activeFile.id)
                .order('created_at', { ascending: true })
              : Promise.resolve({ data: [] as any[] });

        const activityPromise = isUuid(project.id)
          ? supabase
            .from('activity_logs')
            .select('*')
            .eq('project_id', project.id)
            .order('created_at', { ascending: false })
            .limit(30)
          : activeFile && isUuid(activeFile.id)
            ? supabase
              .from('activity_logs')
              .select('*')
              .eq('asset_id', activeFile.id)
              .order('created_at', { ascending: false })
              .limit(30)
            : Promise.resolve({ data: [] as any[] });

        const [{ data: cData }, { data: aData }] = await Promise.all([
          commentsPromise,
          activityPromise,
        ]);

        if (isMounted) {
          setComments(cData || []);
          setAssetActivityLogs(aData || []);
        }
      } catch (err) {
        console.error('Failed to fetch project comments and activity:', err);
      }
    };

    fetchAssetMeta();

    const handleProfileUpdate = async () => {
      fetchAssetMeta();
      if (project?.id) {
        try {
          const supabase = createClient();
          const { data: projData } = await supabase
            .from('projects')
            .select('*')
            .or(
              isUuid(project.id)
                ? `project_code.eq.${project.id},id.eq.${project.id}`
                : `project_code.eq.${project.id}`
            )
            .single();
          if (projData && isMounted) {
            setProject(projData);
          }
        } catch { }
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('user_profile_updated', handleProfileUpdate);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('user_profile_updated', handleProfileUpdate);
      }
    };
  }, [project?.id, fileList.length, activeFile?.id]);

  const handleSaveProjectInfo = async () => {
    if (!editProjectData || !project) return;

    const isUuid = (str: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
    if (!isUuid(project.id)) {
      setStatusBanner({
        variant: 'warning',
        message: 'Cannot save: This is a local preview project and is not persisted in PostgreSQL yet.',
      });
      setIsEditingProjectInfo(false);
      return;
    }

    setSavingProjectInfo(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('projects')
        .update({
          name: editProjectData.name,
          category: editProjectData.category,
          client: editProjectData.client,
          location: editProjectData.location,
          engineer_name: editProjectData.engineer_name,
          description: editProjectData.description,
          status: editProjectData.status,
        })
        .eq('id', project.id);

      if (error) throw error;

      await supabase.from('activity_logs').insert({
        project_id: project.id,
        user_name: currentUserName || editProjectData.engineer_name || 'Engineer',
        action: `updated project metadata (Status: ${editProjectData.status})`,
        details: { asset_name: editProjectData.name },
      });

      setProject(editProjectData);
      setIsEditingProjectInfo(false);
      setStatusBanner({
        variant: 'success',
        message: 'Project metadata updated and logged to repository audit trail.',
      });
    } catch (err: any) {
      console.error('Error saving project info:', err);
      setStatusBanner({
        variant: 'error',
        message: err.message || 'Failed to save project info.',
      });
    } finally {
      setSavingProjectInfo(false);
    }
  };

  const handleDownloadAllZip = () => {
    if (fileList.length === 0) return;
    fileList.forEach((file: any) => handleDownloadFile(file));
  };

  const handleDeleteIndividualFile = (fileId: string, fileName: string) => {
    showConfirm({
      title: 'Delete Technical Asset File',
      message: `Are you sure you want to permanently delete "${fileName}" from this project? This action cannot be undone.`,
      confirmText: 'Delete File',
      isDestructive: true,
      onConfirm: async () => {
        try {
          const supabase = createClient();
          const projectFolder = project.project_code || project.id;
          const storagePath = `${projectFolder}/${fileName}`;

          try {
            await supabase.storage.from('assets').remove([storagePath]);
          } catch (storageErr) {
            console.warn('Supabase storage cleanup error:', storageErr);
          }

          const targetFile = fileList.find((f: any) => f.id === fileId);
          await invalidateAssetCache(projectFolder, fileName, targetFile?.version || 'v1.0');
          if (project.id && project.id !== projectFolder) {
            await invalidateAssetCache(project.id, fileName, targetFile?.version || 'v1.0');
          }

          await supabase.from('assets').delete().eq('id', fileId);

          await supabase.from('activity_logs').insert({
            project_id: project.id,
            user_name: currentUserName || project.engineer_name || 'Engineer',
            action: 'deleted asset',
            details: { asset_name: fileName },
          });

          const updated = fileList.filter((f: any) => f.id !== fileId);
          setFileList(updated);

          if (activeFile?.id === fileId) {
            setActiveFile(updated.length > 0 ? updated[0] : null);
          }

          saveProjectFilesToCache(updated);
        } catch (err) {
          console.error('Error deleting file:', err);
        }
      },
    });
  };

  const handleDeleteEntireProject = () => {
    const code = project.project_code || project.id;
    showConfirm({
      title: 'Delete Entire Engineering Project',
      message: `Are you sure you want to permanently delete "${project.name}" (${code})? This will delete all assets, equipment schedules, and history. This action is irreversible.`,
      confirmText: 'Delete Project',
      isDestructive: true,
      onConfirm: async () => {
        try {
          const supabase = createClient();

          const isUuid = (str: string) =>
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

          const { data: projRecord } = await supabase
            .from('projects')
            .select('id, project_code')
            .or(isUuid(code) ? `id.eq.${code},project_code.eq.${code}` : `project_code.eq.${code}`)
            .maybeSingle();

          const realUuid =
            projRecord?.id || (project.id && isUuid(project.id) ? project.id : null);
          const realCode = projRecord?.project_code || code;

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
          } else {
            await supabase.from('projects').delete().eq('project_code', realCode);
          }

          try {
            localStorage.removeItem(`ekms_project_files_${code.toLowerCase()}`);
            localStorage.removeItem(`ekms_project_files_${realCode.toLowerCase()}`);

            const storedStr = localStorage.getItem('ekms_created_projects');
            if (storedStr) {
              const storedList = JSON.parse(storedStr);
              const updated = storedList.filter(
                (p: any) =>
                  p.id?.toLowerCase() !== code.toLowerCase() &&
                  p.project_code?.toLowerCase() !== code.toLowerCase() &&
                  p.id?.toLowerCase() !== realCode.toLowerCase()
              );
              localStorage.setItem('ekms_created_projects', JSON.stringify(updated));
            }
          } catch (e) {
            console.warn('Error clearing deleted project from local storage:', e);
          }

          router.push('/projects');
        } catch (err) {
          console.error('Error deleting project:', err);
        }
      },
    });
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !activeFile) return;

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('comments')
        .insert({
          asset_id: activeFile.id,
          author_name: currentUserName || project.engineer_name || 'Engineer',
          text: newComment,
        })
        .select()
        .single();

      if (error) throw error;

      const newLog = {
        id: String(Date.now()),
        project_id: project.id,
        asset_id: activeFile.id,
        user_name: currentUserName || project.engineer_name || 'Engineer',
        action: 'added an engineering note',
        details: { asset_name: activeFile.name },
        created_at: new Date().toISOString(),
      };

      await supabase.from('activity_logs').insert({
        project_id: newLog.project_id,
        asset_id: newLog.asset_id,
        user_name: newLog.user_name,
        action: newLog.action,
        details: newLog.details,
      });

      setComments([...comments, data]);
      setAssetActivityLogs([newLog, ...assetActivityLogs]);
      setNewComment('');
    } catch (err) {
      console.error('Error posting comment:', err);
    }
  };

  const addFilesToModalQueue = (filesList: FileList | File[]) => {
    const filesArray = Array.from(filesList);
    if (filesArray.length === 0) return;

    filesArray.forEach((f: any, idx: any) => {
      const fileName = f.name;
      const lowerName = fileName.toLowerCase();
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
      reader.onload = (e: any) => {
        const dataUrl = e.target?.result as string;
        const newItem: QueuedFile = {
          id: `q-modal-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`,
          name: fileName,
          section: detectedSection,
          rendererType: detectedRenderer,
          size: formattedSize,
          sizeBytes: f.size,
          fileDataUrl: dataUrl,
        };
        setQueuedFiles((prev: any) => [...prev, newItem]);
      };

      reader.readAsDataURL(f);
    });
  };

  const handleModalFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFilesToModalQueue(e.target.files);
      e.target.value = '';
    }
  };

  const handleModalDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsModalDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFilesToModalQueue(e.dataTransfer.files);
    }
  };

  const handleRemoveModalQueuedFile = (id: string) => {
    setQueuedFiles((prev: any) => prev.filter((f: any) => f.id !== id));
  };

  const handleUpdateModalQueuedFile = (
    id: string,
    field: 'name' | 'section' | 'rendererType',
    value: string
  ) => {
    setQueuedFiles((prev: any) =>
      prev.map((f: any) => (f.id === id ? { ...f, [field]: value } : f))
    );
  };

  const handleUploadAllQueuedFiles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queuedFiles.length === 0) return;
    setUploading(true);

    try {
      const supabase = createClient();
      const nowToken = new Date().toISOString();
      const projectFolder = project.project_code || project.id;
      const newAssets: FileItem[] = queuedFiles.map((f: any, idx: any) => ({
        id: `f-${Date.now()}-${idx}`,
        name: f.name,
        folder: f.section,
        type: f.rendererType.toUpperCase(),
        size: f.size,
        updatedAt: 'Just now',
        rendererType: f.rendererType,
        renderEnabled: true,
        version: 'v1.0',
        section: f.section,
        displayOrder: fileList.length + idx + 1,
        fileDataUrl: f.fileDataUrl,
        storagePath: `${projectFolder}/${f.name}`,
        cacheToken: nowToken,
        source: 'Local Memory (L1 RAM)',
        cacheTier: 'L1',
      }));

      if (project.id) {
        await Promise.all(
          queuedFiles.map(async (f: any) => {
            if (f.fileDataUrl) {
              try {
                let blob: Blob | null = null;
                const mime =
                  f.fileDataUrl.match(/data:(.*?);/)?.[1] || 'application/octet-stream';
                if (f.fileDataUrl.includes(';base64,')) {
                  const base64 = f.fileDataUrl.split(';base64,')[1];
                  const binaryStr = window.atob(base64);
                  const bytes = new Uint8Array(binaryStr.length);
                  for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                  }
                  blob = new Blob([bytes], { type: mime });
                } else if (f.fileDataUrl.startsWith('data:')) {
                  const rawData = decodeURIComponent(f.fileDataUrl.split(',')[1] || '');
                  blob = new Blob([rawData], { type: mime });
                }

                if (blob) {
                  const storagePath = `${projectFolder}/${f.name}`;
                  await supabase.storage.from('assets').upload(storagePath, blob, {
                    contentType: mime,
                    upsert: true,
                    cacheControl: '0',
                  });

                  // Immediately purge stale L1/L2 cache entries and write the latest uploaded binary
                  await primeAssetCache({
                    projectId: projectFolder,
                    fileName: f.name,
                    version: 'v1.0',
                    cacheToken: nowToken,
                    blob,
                    rendererType: f.rendererType,
                  });
                }
              } catch (storageErr) {
                console.warn('Supabase storage upload error:', storageErr);
              }
            }
          })
        );

        const assetsToInsert = queuedFiles.map((f: any, idx: any) => ({
          project_id: project.id,
          name: f.name,
          folder: f.section,
          type: f.rendererType.toUpperCase(),
          size_display: f.size,
          size_bytes: f.sizeBytes || 0,
          renderer_type: f.rendererType,
          render_enabled: true,
          version: 'v1.0',
          section: f.section,
          display_order: fileList.length + idx + 1,
          storage_path: `${projectFolder}/${f.name}`,
        }));

        const { data: insertedAssets } = await supabase
          .from('assets')
          .insert(assetsToInsert)
          .select();

        if (insertedAssets && insertedAssets.length > 0) {
          insertedAssets.forEach((asset: any, idx: number) => {
            if (newAssets[idx]) {
              newAssets[idx].id = asset.id;
              newAssets[idx].cacheToken = asset.updated_at || asset.created_at || nowToken;
              newAssets[idx].storagePath = asset.storage_path || newAssets[idx].storagePath;
            }
          });
          const logsToInsert = insertedAssets.map((asset: any) => ({
            project_id: project.id,
            asset_id: asset.id,
            user_name: currentUserName || project.engineer_name || 'Engineer',
            action: 'uploaded asset',
            details: { asset_name: asset.name },
          }));
          await supabase.from('activity_logs').insert(logsToInsert);
        }
      }

      const uploadedNames = new Set(newAssets.map((a) => a.name.toLowerCase()));
      const updatedList = [
        ...fileList.filter((f) => !uploadedNames.has(f.name.toLowerCase())),
        ...newAssets,
      ];
      setFileList(updatedList);
      setActiveFile(newAssets[0]);
      setCenterViewMode('renderer');
      setShowAddFileModal(false);
      setQueuedFiles([]);
      saveProjectFilesToCache(updatedList);
    } catch (err) {
      console.error('Error adding files:', err);
    } finally {
      setUploading(false);
    }
  };

  // Filtered views
  const filteredTreeFiles = fileList.filter((f) =>
    treeSearch.trim() ? f.name.toLowerCase().includes(treeSearch.toLowerCase()) : true
  );

  const filteredAllFiles = fileList.filter((f) => {
    const matchesSection =
      fileSectionFilter === 'All' ||
      f.section === fileSectionFilter ||
      f.folder === fileSectionFilter;
    const matchesQuery =
      !fileTableSearch.trim() ||
      f.name.toLowerCase().includes(fileTableSearch.toLowerCase()) ||
      f.type.toLowerCase().includes(fileTableSearch.toLowerCase());
    return matchesSection && matchesQuery;
  });

  const totalHardwareUnits = projectProducts.reduce((sum, pp) => sum + (pp.quantity || 1), 0);
  const isFocusMode = leftTreeCollapsed && rightPanelCollapsed;

  const toggleFocusMode = () => {
    const next = !isFocusMode;
    setLeftTreeCollapsed(next);
    setRightPanelCollapsed(next);
    if (next) setProjectHeaderCompact(true);
  };

  const renderTreeSection = (title: string, icon: string, sectionName: string) => {
    const sectionFiles = filteredTreeFiles.filter(
      (f: any) => f.section === sectionName || f.folder === sectionName
    );
    return (
      <div className="mb-2.5">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded bg-stone-100 border border-stone-200 text-[11px] font-semibold uppercase tracking-wider text-stone-700">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[15px] text-stone-500 shrink-0">
              {icon}
            </span>
            <span>{title}</span>
          </div>
          <span className="font-mono text-[10px] text-stone-600 bg-white border border-stone-200 px-1.5 py-0.2 rounded tabular-nums shrink-0 ml-1">
            {sectionFiles.length}
          </span>
        </div>

        {(sectionFiles.length > 0 || treeSearch.trim() !== '') && (
          <div className="flex flex-col divide-y divide-stone-200/70 mt-1 border border-stone-200/80 rounded-md bg-white overflow-visible">
            {sectionFiles.length === 0 ? (
              <div className="px-2.5 py-2 text-[11px] text-stone-500 italic">No matching files</div>
            ) : (
              sectionFiles.map((file: any) => {
                const isSelected = activeFile?.id === file.id && centerViewMode === 'renderer';
                const meta = getFileVisualMeta(file);
                const menuKey = `tree-${file.id}`;
                const isMenuOpen = openFileMenuId === menuKey;

                return (
                  <div
                    key={file.id}
                    className={`relative px-2.5 py-2 transition-colors flex flex-col gap-1.5 ${isSelected
                      ? 'bg-[#faf3f0] border-l-2 border-l-[#8c3f23]'
                      : 'hover:bg-stone-50'
                      }`}
                  >
                    {/* Line 1: Full-width file icon + multi-line wrapping complete filename */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFile(file);
                        setCenterViewMode('renderer');
                      }}
                      title={file.name}
                      className="flex items-start gap-2 w-full text-left cursor-pointer"
                    >
                      <span
                        className={`material-symbols-outlined text-[16px] shrink-0 mt-0.5 ${isSelected ? 'text-[#8c3f23]' : meta.color
                          }`}
                      >
                        {meta.icon}
                      </span>
                      <span
                        className={`flex-1 min-w-0 text-[12px] leading-snug break-words [overflow-wrap:anywhere] ${isSelected ? 'text-[#8c3f23] font-semibold' : 'text-stone-900 font-medium'
                          }`}
                      >
                        {file.name}
                      </span>
                    </button>

                    {/* Line 2: Compact single-line metadata + always-discoverable Download & More menu */}
                    <div className="flex items-center justify-between gap-2 pl-6">
                      <span className="text-[10.5px] font-mono text-stone-500 whitespace-nowrap tabular-nums">
                        {file.version} · {file.size}
                      </span>

                      <div
                        data-file-action-menu
                        className="flex items-center gap-0.5 shrink-0 relative"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDownloadFile(file);
                          }}
                          className="p-1 rounded text-stone-600 hover:text-[#8c3f23] hover:bg-stone-100 transition-colors cursor-pointer"
                          title={`Download ${file.name}`}
                          aria-label={`Download ${file.name}`}
                        >
                          <span className="material-symbols-outlined text-[15px] block">download</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenFileMenuId((prev) => (prev === menuKey ? null : menuKey));
                          }}
                          className={`p-1 rounded transition-colors cursor-pointer ${isMenuOpen
                            ? 'bg-stone-200 text-stone-900'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                            }`}
                          title={`Actions for ${file.name}`}
                          aria-label={`Actions for ${file.name}`}
                          aria-expanded={isMenuOpen}
                        >
                          <span className="material-symbols-outlined text-[15px] block">more_horiz</span>
                        </button>

                        {isMenuOpen && (
                          <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-stone-200 rounded-lg shadow-xl py-1 z-50">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenFileMenuId(null);
                                setActiveFile(file);
                                setCenterViewMode('renderer');
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px] text-stone-500">
                                visibility
                              </span>
                              <span>Open in Viewer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenFileMenuId(null);
                                handleDownloadFile(file);
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px] text-stone-500">
                                download
                              </span>
                              <span>Download File</span>
                            </button>
                            <div className="border-t border-stone-100 my-1" />
                            <button
                              type="button"
                              onClick={() => {
                                setOpenFileMenuId(null);
                                handleDeleteIndividualFile(file.id, file.name);
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[15px]">delete</span>
                              <span>Delete File</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#f3f2ee]">
      <TopHeader
        breadcrumb={{
          category: 'Projects',
          categoryHref: '/projects',
          title: `${project.project_code || project.id} — ${project.name}`,
        }}
      />

      {/* Project-Level Context & Operations Header Band */}
      <section className="bg-[#fafaf9] border-b border-stone-200 px-4 sm:px-5 py-2 shrink-0 select-none">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="brand" mono>
                {project.project_code || project.id}
              </Badge>
              <h1 className="text-sm sm:text-base font-semibold text-stone-900 tracking-tight truncate max-w-[440px]">
                {project.name}
              </h1>
              <Badge variant={getStatusBadgeVariant(project.status)} dot>
                {project.status || 'In Design'}
              </Badge>
              <Badge variant="neutral" mono>
                {project.revision || 'v1.0'}
              </Badge>
              <button
                type="button"
                onClick={() => setProjectHeaderCompact(!projectHeaderCompact)}
                className="text-[11px] text-stone-500 hover:text-stone-900 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-stone-200/60 transition-colors cursor-pointer"
                title={projectHeaderCompact ? 'Show project summary' : 'Hide project summary'}
              >
                <span className="material-symbols-outlined text-[15px]">
                  {projectHeaderCompact ? 'expand_more' : 'expand_less'}
                </span>
              </button>
            </div>

            {!projectHeaderCompact && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-stone-600">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-stone-500">
                    business
                  </span>
                  <strong className="font-medium text-stone-800">{project.client || 'N/A'}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-stone-500">
                    location_on
                  </span>
                  <span>{project.location || 'Site Location'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-stone-500">
                    category
                  </span>
                  <span>{project.category || 'Engineering'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-stone-500">
                    person
                  </span>
                  <span>{project.engineer_name || 'Lead Engineer'}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-stone-600 tabular-nums">
                  <span>
                    {fileList.length} Files · {projectProducts.length} Models ({totalHardwareUnits} Units)
                  </span>
                </span>
              </div>
            )}
          </div>

          {/* Contextual Project Actions: 1 Primary CTA + 1 Secondary + Overflow Menu */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Button
              variant="outline"
              size="xs"
              icon="add_link"
              onClick={() => setShowAttachProductModal(true)}
            >
              Attach Hardware
            </Button>
            <Button
              variant="primary"
              size="xs"
              icon="note_add"
              onClick={() => setShowAddFileModal(true)}
            >
              Add Files
            </Button>

            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
                className="inline-flex items-center justify-center p-1.5 rounded border border-stone-300 bg-white text-stone-600 hover:text-stone-900 hover:bg-stone-50 hover:border-stone-400 transition-colors cursor-pointer"
                title="More Project Actions"
                aria-label="More Project Actions"
                aria-expanded={moreMenuOpen}
              >
                <span className="material-symbols-outlined text-[16px]">more_horiz</span>
              </button>

              {moreMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 bg-white border border-stone-200 rounded-lg shadow-xl py-1 z-50">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setRightPanelCollapsed(false);
                      setRightPanelTab('metadata');
                      setEditProjectData(project);
                      setIsEditingProjectInfo(true);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px] text-stone-500">
                      edit
                    </span>
                    <span>Edit Project Metadata</span>
                  </button>

                  <button
                    type="button"
                    disabled={fileList.length === 0}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleDownloadAllZip();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px] text-stone-500">
                      folder_zip
                    </span>
                    <span>Export All Deliverables ({fileList.length})</span>
                  </button>

                  <div className="border-t border-stone-100 my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      handleDeleteEntireProject();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                    <span>Delete Project</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {statusBanner && (
          <div className="mt-2.5">
            <AlertBanner
              variant={statusBanner.variant}
              message={statusBanner.message}
              onDismiss={() => setStatusBanner(null)}
            />
          </div>
        )}
      </section>

      {/* 3-Pane Command Center Workspace */}
      <div className="flex-1 flex flex-row overflow-hidden relative min-h-0">
        {/* Left Panel: File Explorer */}
        {!leftTreeCollapsed && (
          <aside className="w-72 bg-[#fafaf9] border-r border-stone-200 flex flex-col overflow-hidden select-none shrink-0 z-20">
            <div className="px-3 py-2 border-b border-stone-200 bg-stone-100/90 flex justify-between items-center">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-stone-500">
                  account_tree
                </span>
                <h3 className="text-[11px] font-semibold text-stone-800 uppercase tracking-wider">
                  Project Files
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLeftTreeCollapsed(true)}
                className="p-1 hover:bg-stone-200 rounded text-stone-500 hover:text-stone-800 transition-colors cursor-pointer"
                title="Collapse File Panel"
                aria-label="Collapse File Panel"
              >
                <span className="material-symbols-outlined text-[16px]">dock_to_right</span>
              </button>
            </div>

            {/* Explorer Quick Filter */}
            <div className="p-2 border-b border-stone-200/80 bg-white">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-stone-500 pointer-events-none">
                  search
                </span>
                <input
                  type="text"
                  value={treeSearch}
                  onChange={(e) => setTreeSearch(e.target.value)}
                  placeholder="Filter files..."
                  className="w-full pl-8 pr-7 py-1.5 rounded bg-stone-50 border border-stone-200 text-xs text-stone-900 placeholder-stone-500 focus:bg-white focus:outline-none focus:border-[#8c3f23]"
                />
                {treeSearch && (
                  <button
                    type="button"
                    onClick={() => setTreeSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800"
                    aria-label="Clear file filter"
                  >
                    <span className="material-symbols-outlined text-[14px]">close</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 py-2.5">
              {fileList.length === 0 ? (
                <EmptyState
                  compact
                  icon="folder_open"
                  title="No files attached yet"
                  description="Attach CAD drawings, PDFs, or XLSX schedules."
                  action={
                    <Button
                      variant="primary"
                      size="xs"
                      icon="add"
                      onClick={() => setShowAddFileModal(true)}
                    >
                      Attach Files
                    </Button>
                  }
                />
              ) : (
                <>
                  {renderTreeSection('Drawings', 'folder_open', 'Drawings')}
                  {renderTreeSection('Specifications', 'folder', 'Specifications')}
                  {renderTreeSection('BOQ Schedules', 'folder', 'BOQ')}
                </>
              )}
            </div>

            <div className="px-3 py-2 border-t border-stone-200 bg-stone-100/80 flex items-center justify-between text-[11px] text-stone-600 font-mono whitespace-nowrap">
              <span>{fileList.length} Assets</span>
              <span>Single-Renderer</span>
            </div>
          </aside>
        )}

        {/* Center Panel: Workspace & Single Active Document Renderer */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#f3f2ee] relative overflow-hidden">
          {/* Workspace View Navigation & Active File Strip */}
          <div className="bg-white border-b border-stone-200 flex flex-col select-none shrink-0 z-10">
            <div className="bg-[#fafaf9] border-b border-stone-200 px-3 py-1.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setLeftTreeCollapsed((prev) => !prev)}
                  className={`p-1.5 border rounded-md text-xs font-semibold flex items-center justify-center transition-colors shrink-0 cursor-pointer ${!leftTreeCollapsed
                    ? 'bg-white border-stone-300 text-stone-800 shadow-2xs'
                    : 'bg-stone-100 border-stone-300 text-stone-600 hover:text-stone-900 hover:bg-white'
                    }`}
                  title={leftTreeCollapsed ? 'Show File Explorer Panel' : 'Hide File Explorer Panel'}
                  aria-label={leftTreeCollapsed ? 'Show File Explorer Panel' : 'Hide File Explorer Panel'}
                >
                  <span className="material-symbols-outlined text-[16px] block">
                    {leftTreeCollapsed ? 'dock_to_left' : 'left_panel_close'}
                  </span>
                </button>

                <div className="w-px h-5 bg-stone-300 shrink-0" aria-hidden="true" />

                <nav
                  role="tablist"
                  aria-label="Project Workspace Views"
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#e7e5e4] border border-stone-300/90 shadow-[inset_0_1px_2px_rgba(28,25,23,0.06)] overflow-x-auto no-scrollbar max-w-full"
                >
                  {(
                    [
                      {
                        key: 'renderer' as const,
                        label: 'Document Viewer',
                        icon: 'visibility',
                        count: null,
                      },
                      {
                        key: 'products' as const,
                        label: 'Equipment',
                        icon: 'devices_other',
                        count: projectProducts.length,
                      },
                      {
                        key: 'fileList' as const,
                        label: 'All Files',
                        icon: 'inventory_2',
                        count: fileList.length,
                      },
                    ] as const
                  ).map((tab) => {
                    const isActive = centerViewMode === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setCenterViewMode(tab.key)}
                        className={`px-3 py-1 text-xs rounded-md border transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${isActive
                          ? 'bg-white border-stone-300 text-stone-950 font-semibold shadow-xs border-b-2 border-b-[#8c3f23]'
                          : 'bg-[#f5f4f0] border-stone-300/70 text-stone-700 hover:bg-white hover:text-stone-950 hover:border-stone-400 font-medium shadow-2xs'
                          }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[15px] ${isActive ? 'text-[#8c3f23]' : 'text-stone-500'
                            }`}
                        >
                          {tab.icon}
                        </span>
                        <span>{tab.label}</span>
                        {tab.count !== null && (
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums ${isActive
                              ? 'bg-[#faf3f0] text-[#8c3f23] border border-[#e5c9bd] font-semibold'
                              : 'bg-stone-200 text-stone-700'
                              }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-stone-300/80">
                <button
                  type="button"
                  onClick={toggleFocusMode}
                  className={`px-2.5 py-1 border rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors shrink-0 cursor-pointer ${isFocusMode
                    ? 'bg-[#faf3f0] border-[#e5c9bd] text-[#8c3f23] font-semibold'
                    : 'bg-white border-stone-300 text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                    }`}
                  title={isFocusMode ? 'Restore Side Panels' : 'Focus Mode: Collapse Both Sidebars'}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {isFocusMode ? 'close_fullscreen' : 'open_in_full'}
                  </span>
                  <span className="hidden md:inline">
                    {isFocusMode ? 'Show Panels' : 'Focus Canvas'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRightPanelCollapsed((prev) => !prev)}
                  className={`px-2 py-1 border rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors shrink-0 cursor-pointer ${!rightPanelCollapsed
                    ? 'bg-white border-stone-300 text-stone-800'
                    : 'bg-stone-100 border-stone-300 text-stone-600 hover:text-stone-900 hover:bg-white'
                    }`}
                  title={rightPanelCollapsed ? 'Show Details Inspector' : 'Hide Details Inspector'}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {rightPanelCollapsed ? 'dock_to_left' : 'right_panel_close'}
                  </span>
                  <span className="hidden sm:inline">Inspector</span>
                </button>
              </div>
            </div>

            {/* Active File Context Strip */}
            {centerViewMode === 'renderer' && activeFile && (
              <div className="px-3 py-1.5 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                  <span
                    className={`material-symbols-outlined text-[16px] shrink-0 ${getFileVisualMeta(activeFile).color
                      }`}
                  >
                    {getFileVisualMeta(activeFile).icon}
                  </span>
                  <span className="font-semibold text-stone-900 font-mono break-words [overflow-wrap:anywhere]">
                    {activeFile.name}
                  </span>
                  <Badge variant="brand" mono>
                    {activeFile.version}
                  </Badge>
                  <Badge
                    variant={
                      activeFile.cacheTier === 'L1'
                        ? 'success'
                        : activeFile.cacheTier === 'L2'
                          ? 'info'
                          : activeFile.cacheTier === 'L3'
                            ? 'brand'
                            : 'neutral'
                    }
                    mono
                  >
                    Source: {activeFile.source || 'Supabase Direct Storage (L3 Origin)'}
                    {activeFile.latencyMs !== undefined && activeFile.latencyMs > 0
                      ? ` • ${activeFile.latencyMs}ms`
                      : ''}
                  </Badge>
                </div>

                {/* Zoom Control */}
                <div className="flex items-center gap-0.5 bg-white border border-stone-300 rounded-md px-1 py-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setZoomLevel((z: number) => Math.max(50, z - 25))}
                    className="p-0.5 hover:bg-stone-100 text-stone-600 rounded transition-colors"
                    title="Zoom Out"
                  >
                    <span className="material-symbols-outlined text-[15px]">zoom_out</span>
                  </button>
                  <span className="text-[11px] font-mono font-semibold px-2 text-stone-800 tabular-nums">
                    {zoomLevel}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomLevel((z: number) => Math.min(200, z + 25))}
                    className="p-0.5 hover:bg-stone-100 text-stone-600 rounded transition-colors"
                    title="Zoom In"
                  >
                    <span className="material-symbols-outlined text-[15px]">zoom_in</span>
                  </button>
                  <div className="w-px h-3 bg-stone-200 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => setZoomLevel(100)}
                    className="p-0.5 hover:bg-stone-100 text-stone-600 rounded transition-colors"
                    title="Reset Zoom"
                  >
                    <span className="material-symbols-outlined text-[15px]">restart_alt</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mode 1: Single Active Document Renderer */}
          {centerViewMode === 'renderer' ? (() => {
            const lowerActive = (activeFile?.name || '').toLowerCase();
            const isFullCanvasRenderer = Boolean(
              activeFile &&
              (activeFile.rendererType === 'drawio' ||
                activeFile.rendererType === 'pdf' ||
                activeFile.rendererType === 'plantuml' ||
                lowerActive.endsWith('.drawio') ||
                lowerActive.endsWith('.dwg') ||
                lowerActive.endsWith('.pdf') ||
                lowerActive.endsWith('.puml'))
            );

            return (
              <div
                className={`flex-1 flex flex-col min-h-0 bg-[#f3f2ee] ${isFullCanvasRenderer ? 'p-2 overflow-hidden' : 'overflow-auto p-3 sm:p-4 items-center justify-start'
                  }`}
              >
                <div
                  className={`bg-white border border-stone-200 rounded-lg shadow-xs w-full h-full flex-1 min-h-0 transition-all flex flex-col ${isFullCanvasRenderer ? 'p-0 overflow-hidden' : 'p-4 sm:p-5 overflow-auto min-h-[540px]'
                    }`}
                  style={{ zoom: `${zoomLevel}%` }}
                >
                  {projectLoading ? (
                    <div className="flex flex-col items-center justify-center gap-2 my-auto py-16 text-xs text-stone-600">
                      <span className="material-symbols-outlined animate-spin text-[#8c3f23] text-[24px]">
                        progress_activity
                      </span>
                      <span>Loading project workspace from repository...</span>
                    </div>
                  ) : projectNotFound ? (
                    <EmptyState
                      icon="folder_off"
                      title="Project Not Found"
                      description={`No engineering project matching "${decodedId}" was found in the repository.`}
                      action={
                        <Link
                          href="/projects"
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#8c3f23] text-white text-xs font-semibold hover:bg-[#71311a] transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                          <span>Back to Projects</span>
                        </Link>
                      }
                      className="my-auto"
                    />
                  ) : !activeFile ? (
                    <EmptyState
                      icon="folder_open"
                      title="No active document selected"
                      description="Select a drawing, specification, or BOQ sheet from the Project Repository explorer, or attach new technical deliverables."
                      action={
                        <Button
                          variant="primary"
                          size="sm"
                          icon="add"
                          onClick={() => setShowAddFileModal(true)}
                        >
                          Attach Technical Files
                        </Button>
                      }
                      className="my-auto"
                    />
                  ) : (
                    (() => {
                      const lowerName = activeFile.name.toLowerCase();
                      const getFileTextContent = (file: FileItem): string => {
                        if (file.content) return file.content;
                        if (file.fileDataUrl) {
                          if (file.fileDataUrl.startsWith('data:')) {
                            try {
                              const parts = file.fileDataUrl.split(',');
                              if (parts.length > 1) {
                                const header = parts[0];
                                const body = parts.slice(1).join(',');
                                if (header.includes(';base64')) {
                                  const binString = window.atob(body);
                                  const bytes = Uint8Array.from(binString, (m) => m.codePointAt(0)!);
                                  return new TextDecoder().decode(bytes);
                                } else {
                                  return decodeURIComponent(body);
                                }
                              }
                            } catch {
                              try {
                                return decodeURIComponent(escape(window.atob(file.fileDataUrl.split(',')[1])));
                              } catch {
                                try {
                                  return window.atob(file.fileDataUrl.split(',')[1]);
                                } catch {
                                  return file.fileDataUrl;
                                }
                              }
                            }
                          }
                          return file.fileDataUrl;
                        }
                        return '';
                      };

                      // 1. Plain Text / Config / JSON / YAML
                      if (
                        activeFile.rendererType === 'text' ||
                        lowerName.endsWith('.txt') ||
                        lowerName.endsWith('.log') ||
                        lowerName.endsWith('.conf') ||
                        lowerName.endsWith('.sh') ||
                        lowerName.endsWith('.json') ||
                        lowerName.endsWith('.yaml') ||
                        lowerName.endsWith('.yml') ||
                        lowerName.endsWith('.ini')
                      ) {
                        const textContent = getFileTextContent(activeFile);
                        const ext = activeFile.name.includes('.')
                          ? activeFile.name.substring(activeFile.name.lastIndexOf('.')).toLowerCase()
                          : '.txt';

                        return (
                          <div className="flex flex-col gap-3 w-full h-full flex-1 min-h-0">
                            <div className="flex justify-between items-center border-b border-stone-200 pb-3 shrink-0">
                              <div>
                                <h4 className="text-xs font-semibold text-stone-900 flex items-center gap-2">
                                  <span>{activeFile.name}</span>
                                  <Badge variant="neutral" mono>
                                    {ext.toUpperCase()}
                                  </Badge>
                                </h4>
                                <p className="text-[11px] text-stone-500 mt-0.5">
                                  Formatted Technical Configuration / Plain Text Log
                                </p>
                              </div>
                              <Button
                                variant="primary"
                                size="xs"
                                icon="download"
                                onClick={() => handleDownloadFile(activeFile)}
                              >
                                Download Original
                              </Button>
                            </div>

                            <div className="flex-1 bg-stone-900 text-stone-100 font-mono text-xs p-4 rounded-lg overflow-auto border border-stone-800 leading-relaxed select-text whitespace-pre-wrap">
                              {textContent || 'Empty text file content.'}
                            </div>
                          </div>
                        );
                      }

                      // 2. PDF Viewer
                      if (
                        (activeFile.rendererType === 'pdf' || lowerName.endsWith('.pdf')) &&
                        !lowerName.endsWith('.txt')
                      ) {
                        return (
                          <PdfViewer
                            fileName={activeFile.name}
                            fileDataUrl={activeFile.fileDataUrl}
                            onDownload={() => handleDownloadFile(activeFile)}
                          />
                        );
                      }

                      // 3. Excel SheetJS Renderer
                      if (
                        activeFile.rendererType === 'excel' ||
                        lowerName.endsWith('.xlsx') ||
                        lowerName.endsWith('.csv')
                      ) {
                        const hasDynamicData =
                          activeExcelSheet &&
                          dynamicExcelData[activeExcelSheet] &&
                          dynamicExcelData[activeExcelSheet].length > 0;

                        return (
                          <div className="flex flex-col gap-3 w-full h-full min-h-0 flex-1">
                            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-stone-200 pb-2.5 shrink-0">
                              <div>
                                <h4 className="text-sm font-semibold text-stone-900 flex items-center gap-2 break-words">
                                  <span className="material-symbols-outlined text-[18px] text-stone-500 shrink-0">
                                    table_chart
                                  </span>
                                  <span>{activeFile.name}</span>
                                </h4>
                                <p className="text-xs text-stone-500 mt-0.5">
                                  Parsed SheetJS Equipment Bill of Quantities
                                  {activeExcelSheet ? (
                                    <>
                                      {' '}• Active Sheet:{' '}
                                      <strong className="text-[#8c3f23] font-mono">
                                        {activeExcelSheet}
                                      </strong>
                                    </>
                                  ) : null}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant="neutral" mono>
                                  .xlsx Spreadsheet
                                </Badge>
                                <Button
                                  variant="outline"
                                  size="xs"
                                  icon="download"
                                  onClick={() => handleDownloadFile(activeFile)}
                                >
                                  Download XLSX
                                </Button>
                              </div>
                            </div>

                            <div className="flex-1 overflow-auto border border-stone-300 rounded-lg bg-white text-xs">
                              {hasDynamicData ? (
                                <table className="w-full text-left border-collapse text-[12px]">
                                  <tbody className="divide-y divide-stone-200 text-stone-800">
                                    {dynamicExcelData[activeExcelSheet].map(
                                      (rowArr: any, rowIdx: any) => {
                                        const isHeader =
                                          rowIdx === 0 ||
                                          rowArr.some(
                                            (c: any) =>
                                              String(c).toUpperCase() === 'DESCRIPTION' ||
                                              String(c).toUpperCase() === 'MAKE' ||
                                              String(c).toUpperCase() === 'SNO' ||
                                              String(c).toUpperCase() === 'S/N'
                                          );
                                        const isSectionHeader =
                                          !isHeader &&
                                          (rowArr.length === 1 ||
                                            (rowArr.filter((c: any) => String(c).trim() !== '')
                                              .length === 1 &&
                                              !rowArr[0]?.toString().match(/^\d+$/)));

                                        if (isHeader) {
                                          return (
                                            <tr
                                              key={rowIdx}
                                              className="bg-stone-900 text-white font-semibold sticky top-0 z-10 text-[11px]"
                                            >
                                              {rowArr.map((cell: any, cellIdx: any) => (
                                                <td
                                                  key={cellIdx}
                                                  className="p-2.5 border-r border-stone-700 uppercase tracking-wider"
                                                >
                                                  {String(cell)}
                                                </td>
                                              ))}
                                            </tr>
                                          );
                                        }

                                        if (isSectionHeader) {
                                          return (
                                            <tr
                                              key={rowIdx}
                                              className="bg-stone-100 font-semibold text-stone-900 border-y border-stone-300"
                                            >
                                              <td
                                                colSpan={rowArr.length}
                                                className="p-2 pl-3 tracking-wider text-[11px] uppercase"
                                              >
                                                {rowArr.find((c: any) => String(c).trim() !== '')}
                                              </td>
                                            </tr>
                                          );
                                        }

                                        return (
                                          <tr
                                            key={rowIdx}
                                            className="hover:bg-stone-50 transition-colors"
                                          >
                                            {rowArr.map((cell: any, cellIdx: number) => {
                                              const cellText = String(cell);
                                              const isModelCol =
                                                cellIdx === 3 ||
                                                cellText.includes('-') ||
                                                cellText.includes('/');
                                              return (
                                                <td
                                                  key={cellIdx}
                                                  className={`p-2 border-r border-stone-200 ${isModelCol
                                                    ? 'font-mono text-[#8c3f23] font-medium'
                                                    : ''
                                                    }`}
                                                >
                                                  {cellText}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        );
                                      }
                                    )}
                                  </tbody>
                                </table>
                              ) : (
                                <div className="h-full min-h-[260px] flex flex-col items-center justify-center p-8 text-center gap-3">
                                  <span className="material-symbols-outlined text-[32px] text-stone-400">
                                    table_chart
                                  </span>
                                  <p className="text-xs font-semibold text-stone-800">
                                    {activeFile.fileDataUrl
                                      ? 'No worksheet rows found in this spreadsheet.'
                                      : 'Loading spreadsheet from cloud storage...'}
                                  </p>
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    icon="download"
                                    onClick={() => handleDownloadFile(activeFile)}
                                  >
                                    Download Original File
                                  </Button>
                                </div>
                              )}
                            </div>

                            {excelSheets.length > 0 && (
                              <div className="flex items-center gap-1.5 pt-2 border-t border-stone-200 shrink-0 bg-stone-50 px-3 py-2 rounded-md">
                                <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider mr-2">
                                  Worksheets:
                                </span>
                                {excelSheets.map((sheetName) => (
                                  <button
                                    key={sheetName}
                                    type="button"
                                    onClick={() => setActiveExcelSheet(sheetName)}
                                    className={`px-3 py-1 text-xs font-mono font-semibold rounded transition-colors cursor-pointer ${activeExcelSheet === sheetName
                                      ? 'bg-[#8c3f23] text-white shadow-2xs'
                                      : 'bg-white border border-stone-300 text-stone-700 hover:bg-stone-100'
                                      }`}
                                  >
                                    {sheetName}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      }

                      // 4. Draw.io Viewer
                      if (
                        activeFile.rendererType === 'drawio' ||
                        lowerName.endsWith('.dwg') ||
                        lowerName.endsWith('.drawio')
                      ) {
                        return (
                          <DrawioOfficialViewer
                            fileName={activeFile.name}
                            xmlDataUrl={activeFile.fileDataUrl}
                            xmlRawContent={activeFile.content}
                            onDownload={() => handleDownloadFile(activeFile)}
                          />
                        );
                      }

                      // 5. Image Renderer
                      if (
                        activeFile.rendererType === 'image' ||
                        lowerName.endsWith('.png') ||
                        lowerName.endsWith('.jpg')
                      ) {
                        if (activeFile.fileDataUrl) {
                          return (
                            <div className="flex flex-col gap-3 w-full h-full flex-1 items-center justify-center bg-stone-50 rounded-lg border border-stone-200 p-6">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={activeFile.fileDataUrl}
                                alt={activeFile.name}
                                className="max-w-full max-h-[550px] object-contain bg-white border border-stone-200 rounded-md shadow-xs p-2"
                              />
                            </div>
                          );
                        }
                      }

                      // 6. PlantUML Renderer
                      if (activeFile.rendererType === 'plantuml' || lowerName.endsWith('.puml')) {
                        const pumlSource =
                          getFileTextContent(activeFile) ||
                          `@startuml\ntitle ${activeFile.name}\nnode "${project.name}" as proj\nnode "${activeFile.name}" as node\nproj -> node : 100G Fiber Link\n@enduml`;
                        return (
                          <PlantumlViewer
                            fileName={activeFile.name}
                            content={pumlSource}
                            onDownload={() => handleDownloadFile(activeFile)}
                          />
                        );
                      }

                      // 7. Markdown Renderer
                      if (activeFile.rendererType === 'markdown') {
                        return (
                          <div className="flex flex-col gap-4 w-full h-full">
                            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
                              <div>
                                <h4 className="text-sm font-semibold text-stone-900">
                                  {activeFile.name} (Markdown Specification)
                                </h4>
                                <p className="text-xs text-stone-500">
                                  Structured engineering documentation
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant="neutral" mono>
                                  .md
                                </Badge>
                                <Button
                                  variant="primary"
                                  size="xs"
                                  icon="download"
                                  onClick={() => handleDownloadFile(activeFile)}
                                >
                                  Download MD
                                </Button>
                              </div>
                            </div>
                            <pre className="bg-stone-50 border border-stone-200 p-5 rounded-lg font-sans text-xs text-stone-800 leading-relaxed whitespace-pre-wrap w-full flex-1 overflow-auto">
                              {getFileTextContent(activeFile) ||
                                `# Technical Specification: ${activeFile.name}\n\n## Overview\n- File Name: ${activeFile.name}\n- Project: ${project.name}\n- Category: ${project.category}\n- Client: ${project.client}`}
                            </pre>
                          </div>
                        );
                      }

                      // Fallback Download-Only
                      return (
                        <div className="flex flex-col items-center justify-center gap-4 text-center py-16 my-auto">
                          <div className="w-14 h-14 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-600">
                            <span className="material-symbols-outlined text-[30px]">description</span>
                          </div>
                          <div>
                            <h4 className="text-base font-semibold text-stone-900 break-words">
                              {activeFile.name}
                            </h4>
                            <p className="text-xs text-stone-500 mt-1 font-mono">
                              {activeFile.type} • {activeFile.size}
                            </p>
                          </div>
                          <Button
                            variant="primary"
                            size="md"
                            icon="download"
                            onClick={() => handleDownloadFile(activeFile)}
                          >
                            Download Untampered Binary Asset
                          </Button>
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            );
          })() : centerViewMode === 'products' ? (
            <ProjectProductsView
              projectId={project?.id || decodedId}
              projectCode={project?.project_code || decodedId}
              projectName={project?.name || 'Project'}
              projectProducts={projectProducts}
              onOpenAttachModal={() => setShowAttachProductModal(true)}
              onUpdateQuantity={handleUpdateProductQuantity}
              onUpdateRoleOrLocation={handleUpdateProductRoleOrLocation}
              onRemoveProduct={handleRemoveProduct}
            />
          ) : (
            /* Mode 3: All Files Inventory Table */
            <div className="flex-1 overflow-auto p-4 sm:p-5 bg-[#f3f2ee] w-full min-h-0">
              <div className="max-w-[1440px] mx-auto flex flex-col gap-4">
                <div className="bg-white border border-stone-200 rounded-lg px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    {(['All', 'Drawings', 'Specifications', 'BOQ'] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setFileSectionFilter(sec)}
                        className={`px-3 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${fileSectionFilter === sec
                          ? 'bg-[#8c3f23] text-white border-[#8c3f23]'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                      >
                        {sec}
                      </button>
                    ))}
                  </div>
                  <div className="relative min-w-[220px]">
                    <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-stone-500 pointer-events-none">
                      search
                    </span>
                    <input
                      type="text"
                      value={fileTableSearch}
                      onChange={(e) => setFileTableSearch(e.target.value)}
                      placeholder="Filter deliverables by filename..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-md border border-stone-300 bg-stone-50 focus:bg-white text-xs text-stone-900 placeholder-stone-500 focus:outline-none focus:border-[#8c3f23]"
                    />
                  </div>
                </div>

                <Card className="overflow-visible">
                  <CardHeader
                    icon="inventory_2"
                    title={`Project Files & Deliverables (${filteredAllFiles.length})`}
                    subtitle={`Complete readable filenames, metadata, and direct actions for ${project.project_code || project.id
                      }`}
                  />

                  <div className="divide-y divide-stone-200/80 bg-white">
                    {filteredAllFiles.length === 0 ? (
                      <div className="py-10 text-center text-xs text-stone-500">
                        No files matching current section or search filter.
                      </div>
                    ) : (
                      filteredAllFiles.map((file) => {
                        const meta = getFileVisualMeta(file);
                        const isSelected = activeFile?.id === file.id;
                        const menuKey = `list-${file.id}`;
                        const isMenuOpen = openFileMenuId === menuKey;

                        return (
                          <div
                            key={file.id}
                            className={`px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${isSelected ? 'bg-[#faf3f0]/60' : 'hover:bg-stone-50'
                              }`}
                          >
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <div
                                className={`w-8 h-8 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${isSelected
                                  ? 'bg-white border-[#e5c9bd] text-[#8c3f23]'
                                  : 'bg-stone-100 border-stone-200 text-stone-600'
                                  }`}
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  {meta.icon}
                                </span>
                              </div>

                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveFile(file);
                                    setCenterViewMode('renderer');
                                  }}
                                  title={file.name}
                                  className="text-[13px] font-semibold text-stone-900 hover:text-[#8c3f23] text-left leading-snug break-words [overflow-wrap:anywhere] transition-colors cursor-pointer"
                                >
                                  {file.name}
                                </button>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] font-mono text-stone-600">
                                  <span className="px-1.5 py-0.2 rounded bg-stone-100 border border-stone-200 text-[#8c3f23] font-semibold">
                                    {file.type}
                                  </span>
                                  <span>{file.section}</span>
                                  <span className="text-stone-300">•</span>
                                  <span className="font-semibold text-stone-800">{file.version}</span>
                                  <span className="text-stone-300">•</span>
                                  <span className="tabular-nums">{file.size}</span>
                                  {file.updatedAt && (
                                    <>
                                      <span className="text-stone-300">•</span>
                                      <span>{file.updatedAt}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div
                              data-file-action-menu
                              className="flex items-center gap-1.5 shrink-0 sm:ml-2 relative self-end sm:self-center"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveFile(file);
                                  setCenterViewMode('renderer');
                                }}
                                className="px-2.5 py-1 rounded-md bg-white border border-stone-300 text-stone-800 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title={`Open ${file.name} in Viewer`}
                                aria-label={`Open ${file.name} in Viewer`}
                              >
                                <span className="material-symbols-outlined text-[14px]">
                                  visibility
                                </span>
                                <span>Open</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  handleDownloadFile(file);
                                }}
                                className="px-2.5 py-1 rounded-md bg-white border border-stone-300 text-stone-700 hover:text-[#8c3f23] hover:border-stone-400 hover:bg-stone-50 transition-colors text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title={`Download ${file.name}`}
                                aria-label={`Download ${file.name}`}
                              >
                                <span className="material-symbols-outlined text-[14px]">
                                  download
                                </span>
                                <span className="hidden md:inline">Download</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setOpenFileMenuId((prev) => (prev === menuKey ? null : menuKey))
                                }
                                className={`p-1.5 rounded-md border transition-colors cursor-pointer ${isMenuOpen
                                  ? 'bg-stone-200 border-stone-400 text-stone-900'
                                  : 'bg-white border-stone-300 text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                                  }`}
                                title={`More actions for ${file.name}`}
                                aria-label={`More actions for ${file.name}`}
                                aria-expanded={isMenuOpen}
                              >
                                <span className="material-symbols-outlined text-[15px] block">
                                  more_horiz
                                </span>
                              </button>

                              {isMenuOpen && (
                                <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-stone-200 rounded-lg shadow-xl py-1 z-50">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenFileMenuId(null);
                                      setActiveFile(file);
                                      setCenterViewMode('renderer');
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[15px] text-stone-500">
                                      visibility
                                    </span>
                                    <span>Open in Viewer</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenFileMenuId(null);
                                      handleDownloadFile(file);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50 hover:text-stone-900 flex items-center gap-2 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[15px] text-stone-500">
                                      download
                                    </span>
                                    <span>Download Original</span>
                                  </button>
                                  <div className="border-t border-stone-100 my-1" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenFileMenuId(null);
                                      handleDeleteIndividualFile(file.id, file.name);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">
                                      delete
                                    </span>
                                    <span>Delete File</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </Card>
              </div>
            </div>
          )}
        </main>

        {/* Right Panel: Inspector & Governance */}
        {!rightPanelCollapsed && (
          <aside className="w-[296px] bg-white border-l border-stone-200 flex flex-col overflow-hidden select-none shrink-0 z-20">
            <div className="border-b border-stone-200 bg-stone-100/90 flex items-center text-xs font-semibold text-stone-600 px-1.5 gap-1 min-w-0">
              <button
                type="button"
                onClick={() => setRightPanelCollapsed(true)}
                className="p-1.5 hover:bg-stone-200 rounded text-stone-500 hover:text-stone-900 shrink-0 flex items-center justify-center transition-colors cursor-pointer"
                title="Collapse Inspector"
                aria-label="Collapse Inspector"
              >
                <span className="material-symbols-outlined text-[17px]">dock_to_right</span>
              </button>
              <div
                role="tablist"
                aria-label="Inspector Sections"
                className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto no-scrollbar"
              >
                {(
                  [
                    { key: 'metadata' as const, label: 'Metadata', count: null },
                    {
                      key: 'activity' as const,
                      label: 'Activity',
                      count: assetActivityLogs.length > 0 ? assetActivityLogs.length : null,
                    },
                    {
                      key: 'comments' as const,
                      label: 'Comments',
                      count: comments.length > 0 ? comments.length : null,
                    },
                  ] as const
                ).map((tab) => {
                  const isActive = rightPanelTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setRightPanelTab(tab.key)}
                      className={`px-2.5 py-2 border-b-2 whitespace-nowrap transition-colors text-[11px] flex items-center gap-1 shrink-0 cursor-pointer ${isActive
                        ? 'border-[#8c3f23] text-[#8c3f23] font-semibold bg-white'
                        : 'border-transparent text-stone-600 hover:text-stone-900'
                        }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== null && (
                        <span
                          className={`px-1 py-0.2 rounded-full text-[10px] font-mono tabular-nums ${isActive
                            ? 'bg-[#faf3f0] text-[#8c3f23] font-semibold'
                            : 'bg-stone-200/80 text-stone-700'
                            }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 flex flex-col gap-3.5 text-xs bg-stone-50/40">
                      {rightPanelTab === 'metadata' && (
                        <div className="flex flex-col gap-3.5">
                          {activeFile && (
                            <div className="bg-white border border-stone-200 rounded-lg overflow-hidden shadow-2xs">
                              <div className="px-3.5 py-2.5 bg-stone-50 border-b border-stone-200 flex justify-between items-center">
                                <h4 className="font-semibold text-[11px] uppercase tracking-wider text-stone-700">
                                  Active Asset
                                </h4>
                                <span className="text-[10px] font-mono text-stone-500">
                                  {activeFile.section}
                                </span>
                              </div>
                              <div className="p-3.5 grid grid-cols-2 gap-3 text-xs">
                                <div>
                                  <span className="text-[11px] text-stone-500 block">Asset ID</span>
                                  <span className="font-mono text-stone-900 font-semibold truncate block mt-0.5">
                                    {activeFile.id}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-stone-500 block">Revision</span>
                                  <span className="font-mono font-semibold text-[#8c3f23] block mt-0.5">
                                    {activeFile.version}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-stone-500 block">Format</span>
                                  <span className="font-mono text-stone-700 block mt-0.5">
                                    {activeFile.type}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[11px] text-stone-500 block">Size</span>
                                  <span className="font-mono text-stone-700 block mt-0.5 tabular-nums">
                                    {activeFile.size}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="bg-white border border-stone-200 rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-3.5 py-2.5 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-700">
                                  Project Record
                                </span>
                                {!isEditingProjectInfo ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditProjectData(project);
                                      setIsEditingProjectInfo(true);
                                    }}
                                    className="p-1 text-stone-500 hover:text-[#8c3f23] hover:bg-stone-100 rounded transition-colors"
                                    title="Edit Project Info"
                                  >
                                    <span className="material-symbols-outlined text-[14px]">edit</span>
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={handleSaveProjectInfo}
                                      disabled={savingProjectInfo}
                                      className="px-2 py-0.5 bg-[#8c3f23] text-white rounded text-[10px] font-semibold hover:bg-[#71311a] transition-colors disabled:opacity-50"
                                    >
                                      {savingProjectInfo ? 'Saving...' : 'Save'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setIsEditingProjectInfo(false)}
                                      disabled={savingProjectInfo}
                                      className="p-0.5 text-rose-600 hover:bg-rose-50 rounded"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">close</span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {!isEditingProjectInfo ? (
                                <Badge variant={getStatusBadgeVariant(project.status)} dot>
                                  {project.status || 'In Design'}
                                </Badge>
                              ) : (
                                <select
                                  className="px-1.5 py-0.5 bg-white border border-stone-300 rounded text-[10px] font-mono font-semibold text-stone-900"
                                  value={editProjectData?.status || 'In Design'}
                                  onChange={(e) =>
                                    setEditProjectData({ ...editProjectData, status: e.target.value })
                                  }
                                >
                                  <option value="In Design">In Design</option>
                                  <option value="In Progress">In Progress</option>
                                  <option value="On Hold">On Hold</option>
                                  <option value="Completed">Completed</option>
                                </select>
                              )}
                            </div>

                            <div className="p-3.5 flex flex-col gap-3">
                              <div>
                                <span className="text-[11px] font-medium text-stone-500 block">
                                  Project Title
                                </span>
                                {!isEditingProjectInfo ? (
                                  <span className="text-xs font-semibold text-stone-900 leading-snug block mt-0.5">
                                    {project.name}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    className="w-full mt-1 px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                                    value={editProjectData?.name || ''}
                                    onChange={(e) =>
                                      setEditProjectData({ ...editProjectData, name: e.target.value })
                                    }
                                  />
                                )}
                              </div>

                              <div className="flex flex-col gap-2 text-xs pt-2 border-t border-stone-100">
                                <div className="flex justify-between items-center">
                                  <span className="text-stone-500">Project ID</span>
                                  <span className="font-mono font-semibold text-[#8c3f23]">
                                    {project.project_code || project.id}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center gap-2">
                                  <span className="text-stone-500 shrink-0">Discipline</span>
                                  {!isEditingProjectInfo ? (
                                    <span className="font-medium text-right text-stone-900 truncate">
                                      {project.category}
                                    </span>
                                  ) : (
                                    <input
                                      type="text"
                                      className="w-2/3 px-2 py-0.5 text-xs text-right border border-stone-300 rounded bg-white"
                                      value={editProjectData?.category || ''}
                                      onChange={(e) =>
                                        setEditProjectData({
                                          ...editProjectData,
                                          category: e.target.value,
                                        })
                                      }
                                    />
                                  )}
                                </div>
                                <div className="flex justify-between items-center gap-2">
                                  <span className="text-stone-500 shrink-0">Client</span>
                                  {!isEditingProjectInfo ? (
                                    <span className="text-stone-900 font-medium truncate">
                                      {project.client}
                                    </span>
                                  ) : (
                                    <input
                                      type="text"
                                      className="w-2/3 px-2 py-0.5 text-xs text-right border border-stone-300 rounded bg-white"
                                      value={editProjectData?.client || ''}
                                      onChange={(e) =>
                                        setEditProjectData({ ...editProjectData, client: e.target.value })
                                      }
                                    />
                                  )}
                                </div>
                                <div className="flex justify-between items-center gap-2">
                                  <span className="text-stone-500 shrink-0">Location</span>
                                  {!isEditingProjectInfo ? (
                                    <span className="text-stone-800 truncate">{project.location}</span>
                                  ) : (
                                    <input
                                      type="text"
                                      className="w-2/3 px-2 py-0.5 text-xs text-right border border-stone-300 rounded bg-white"
                                      value={editProjectData?.location || ''}
                                      onChange={(e) =>
                                        setEditProjectData({
                                          ...editProjectData,
                                          location: e.target.value,
                                        })
                                      }
                                    />
                                  )}
                                </div>
                                <div className="flex justify-between items-center gap-2">
                                  <span className="text-stone-500 shrink-0">Lead Engineer</span>
                                  {!isEditingProjectInfo ? (
                                    <span className="font-medium text-stone-900 truncate">
                                      {project.engineer_name || 'Lead Engineer'}
                                    </span>
                                  ) : (
                                    <input
                                      type="text"
                                      className="w-2/3 px-2 py-0.5 text-xs text-right border border-stone-300 rounded bg-white"
                                      value={editProjectData?.engineer_name || ''}
                                      onChange={(e) =>
                                        setEditProjectData({
                                          ...editProjectData,
                                          engineer_name: e.target.value,
                                        })
                                      }
                                    />
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-col gap-1.5 pt-2 border-t border-stone-100">
                                <span className="text-[11px] font-medium text-stone-500">
                                  Engineering Scope
                                </span>
                                {!isEditingProjectInfo ? (
                                  project.description && (
                                    <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-2.5 rounded-md border border-stone-200/80">
                                      {project.description}
                                    </p>
                                  )
                                ) : (
                                  <textarea
                                    className="w-full text-xs p-2 border border-stone-300 rounded-md bg-white min-h-[64px]"
                                    value={editProjectData?.description || ''}
                                    onChange={(e) =>
                                      setEditProjectData({
                                        ...editProjectData,
                                        description: e.target.value,
                                      })
                                    }
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {rightPanelTab === 'activity' && (
                        <div className="flex flex-col gap-2.5">
                          {assetActivityLogs.length > 0 ? (
                            assetActivityLogs.map((log: any) => {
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
                                  className="bg-white border border-stone-200 border-l-2 border-l-[#8c3f23] rounded-md p-2.5 flex flex-col gap-1"
                                >
                                  <span className="font-semibold text-stone-900 text-xs">{log.action}</span>
                                  {log.details?.asset_name && (
                                    <span className="text-[11px] font-mono text-[#8c3f23] break-words">
                                      {log.details.asset_name}
                                    </span>
                                  )}
                                  <span className="text-stone-500 text-[11px] font-mono">
                                    By {log.user_name || 'System'} • {displayTime}
                                  </span>
                                </div>
                              );
                            })
                          ) : (
                            <EmptyState
                              compact
                              icon="history"
                              title="No activity logs yet"
                              description="Edits, uploads, and comments for this asset appear here."
                            />
                          )}
                        </div>
                      )}

                      {rightPanelTab === 'comments' && (() => {
                        const fileCommentsCount = activeFile
                          ? comments.filter((c) => c.asset_id === activeFile.id).length
                          : 0;
                        const displayedComments =
                          commentScope === 'file' && activeFile
                            ? comments.filter((c) => c.asset_id === activeFile.id)
                            : comments;

                        return (
                          <div className="flex flex-col gap-3">
                            <div className="flex items-center justify-between gap-1 bg-stone-100 p-0.5 rounded-md border border-stone-200 text-[11px] font-medium">
                              <button
                                type="button"
                                onClick={() => setCommentScope('all')}
                                className={`flex-1 py-1 px-2 rounded transition-colors cursor-pointer ${commentScope === 'all'
                                  ? 'bg-white text-stone-900 font-semibold shadow-2xs'
                                  : 'text-stone-600 hover:text-stone-900'
                                  }`}
                              >
                                All Project ({comments.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setCommentScope('file')}
                                className={`flex-1 py-1 px-2 rounded transition-colors cursor-pointer ${commentScope === 'file'
                                  ? 'bg-white text-stone-900 font-semibold shadow-2xs'
                                  : 'text-stone-600 hover:text-stone-900'
                                  }`}
                              >
                                This File ({fileCommentsCount})
                              </button>
                            </div>

                            <div className="flex flex-col gap-2">
                              {displayedComments.length > 0 ? (
                                displayedComments.map((c) => {
                                  const date = new Date(c.created_at);
                                  const timeAgo = Math.floor((new Date().getTime() - date.getTime()) / 60000);
                                  const displayTime =
                                    timeAgo < 60
                                      ? `${timeAgo || 1}m ago`
                                      : timeAgo < 1440
                                        ? `${Math.floor(timeAgo / 60)}h ago`
                                        : `${Math.floor(timeAgo / 1440)}d ago`;
                                  const targetAsset = fileList.find((f) => f.id === c.asset_id);
                                  const isForActiveFile = activeFile?.id === c.asset_id;

                                  return (
                                    <div
                                      key={c.id}
                                      className={`bg-white border rounded-lg p-3 flex flex-col gap-1.5 ${isForActiveFile
                                        ? 'border-stone-200 border-l-2 border-l-[#8c3f23]'
                                        : 'border-stone-200'
                                        }`}
                                    >
                                      <div className="flex justify-between font-semibold text-stone-900 text-xs">
                                        <span>{c.author_name || 'Engineer'}</span>
                                        <span className="text-[10px] font-mono text-stone-500">
                                          {displayTime}
                                        </span>
                                      </div>
                                      <p className="text-stone-700 text-xs leading-relaxed whitespace-pre-wrap">
                                        {c.text}
                                      </p>
                                      {targetAsset && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveFile(targetAsset);
                                            setCenterViewMode('renderer');
                                          }}
                                          title={`Open ${targetAsset.name}`}
                                          className="self-start text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-100 hover:bg-[#faf3f0] text-stone-600 hover:text-[#8c3f23] border border-stone-200 transition-colors text-left break-words cursor-pointer"
                                        >
                                          {targetAsset.name}
                                        </button>
                                      )}
                                    </div>
                                  );
                                })
                              ) : (
                                <EmptyState
                                  compact
                                  icon="comment"
                                  title="No comments yet"
                                  description="Add comments, design review notes, or revision sign-offs below."
                                />
                              )}
                            </div>

                            <form
                              onSubmit={handleAddComment}
                              className="flex flex-col gap-2 pt-3 border-t border-stone-200"
                            >
                              <textarea
                                rows={3}
                                placeholder="Add a comment or engineering note..."
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                className="w-full bg-white border border-stone-300 rounded-md p-2.5 text-xs text-stone-900 focus:outline-none focus:border-[#8c3f23]"
                              />
                              <Button type="submit" variant="primary" size="xs" className="self-end">
                                Post Comment
                              </Button>
                            </form>
                          </div>
                        );
                      })()}
                    </div>
                  </aside>
        )}
                </div>

                {/* Distinct Compact Workspace Footer */}
                <AppFooter compact />

                {/* Attach Technical Files Modal */}
                <Modal
                  isOpen={showAddFileModal}
                  onClose={() => {
                    setShowAddFileModal(false);
                    setQueuedFiles([]);
                  }}
                  title={`Attach Technical Files — ${project.project_code || project.id}`}
                  subtitle="Upload CAD drawings, PDF blueprints, SheetJS BOQs, or specification documents"
                  icon="note_add"
                  maxWidthClass="max-w-2xl"
                >
                  <form onSubmit={handleUploadAllQueuedFiles} className="p-5 flex flex-col gap-4">
                    <div
                      onDrop={handleModalDrop}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsModalDragging(true);
                      }}
                      onDragLeave={() => setIsModalDragging(false)}
                      className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border-2 border-dashed rounded-lg transition-colors ${isModalDragging
                        ? 'border-[#8c3f23] bg-stone-100/60'
                        : 'border-stone-300 bg-stone-50'
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-[28px] text-stone-500">
                          cloud_upload
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-stone-900">
                            Drag & drop single or multiple files here
                          </p>
                          <p className="text-[11px] text-stone-500">
                            Auto-detects Draw.io, PDF, Excel, PlantUML, Markdown, and Image assets
                          </p>
                        </div>
                      </div>

                      <label className="px-3.5 py-2 bg-[#8c3f23] text-white hover:bg-[#71311a] transition-colors rounded-md text-xs font-semibold cursor-pointer flex items-center gap-1.5 shrink-0">
                        <span className="material-symbols-outlined text-[16px]">folder_open</span>
                        <span>Browse Files</span>
                        <input
                          type="file"
                          multiple
                          onChange={handleModalFileInput}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex flex-col gap-2">
                      <h4 className="text-xs font-semibold text-stone-800 uppercase tracking-wider">
                        Files Queued for Attachment ({queuedFiles.length})
                      </h4>

                      {queuedFiles.length > 0 ? (
                        <div className="border border-stone-200 rounded-lg bg-white overflow-hidden max-h-64 overflow-y-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-stone-50 font-semibold text-stone-600 border-b border-stone-200 sticky top-0">
                              <tr>
                                <th className="p-2.5">File Title</th>
                                <th className="p-2.5 w-32">Section</th>
                                <th className="p-2.5 w-36">Renderer</th>
                                <th className="p-2.5 w-20">Size</th>
                                <th className="p-2.5 w-10 text-center">Del</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-200">
                              {queuedFiles.map((file) => (
                                <tr key={file.id} className="hover:bg-stone-50">
                                  <td className="p-2">
                                    <input
                                      type="text"
                                      value={file.name}
                                      onChange={(e) =>
                                        handleUpdateModalQueuedFile(file.id, 'name', e.target.value)
                                      }
                                      className="w-full border border-stone-300 bg-white rounded px-2 py-1 text-xs text-stone-900 font-medium focus:outline-none focus:border-[#8c3f23]"
                                    />
                                  </td>
                                  <td className="p-2">
                                    <select
                                      value={file.section}
                                      onChange={(e) =>
                                        handleUpdateModalQueuedFile(file.id, 'section', e.target.value)
                                      }
                                      className="w-full border border-stone-300 bg-white rounded p-1 text-[11px] text-stone-900"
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
                                        handleUpdateModalQueuedFile(file.id, 'rendererType', e.target.value)
                                      }
                                      className="w-full border border-stone-300 bg-white rounded p-1 text-[11px] font-mono text-[#8c3f23]"
                                    >
                                      <option value="drawio">Draw.io (.dwg)</option>
                                      <option value="excel">Excel (.xlsx)</option>
                                      <option value="pdf">PDF (.pdf)</option>
                                      <option value="text">Text (.txt)</option>
                                      <option value="plantuml">PlantUML (.puml)</option>
                                      <option value="image">Image (.png)</option>
                                      <option value="markdown">Markdown (.md)</option>
                                    </select>
                                  </td>
                                  <td className="p-2 font-mono text-[11px] text-stone-500">{file.size}</td>
                                  <td className="p-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveModalQueuedFile(file.id)}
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
                        <p className="text-xs text-stone-500 text-center py-4 border border-dashed border-stone-200 rounded-lg bg-stone-50">
                          No files queued yet.
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setShowAddFileModal(false);
                          setQueuedFiles([]);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        icon="check_circle"
                        loading={uploading}
                        disabled={queuedFiles.length === 0}
                      >
                        {uploading
                          ? `Uploading ${queuedFiles.length} Files...`
                          : `Save & Attach ${queuedFiles.length} File${queuedFiles.length !== 1 ? 's' : ''}`}
                      </Button>
                    </div>
                  </form>
                </Modal>

                <ConfirmDialog
                  isOpen={confirmDialog.isOpen}
                  title={confirmDialog.title}
                  message={confirmDialog.message}
                  confirmText={confirmDialog.confirmText}
                  cancelText={confirmDialog.cancelText}
                  isDestructive={confirmDialog.isDestructive}
                  onConfirm={confirmDialog.onConfirm}
                  onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
                />

                <AttachProductModal
                  isOpen={showAttachProductModal}
                  onClose={() => setShowAttachProductModal(false)}
                  onAttachProducts={handleAttachProducts}
                  existingProductIds={projectProducts.map((pp) => pp.product_id)}
                  projectName={project?.name || 'Project'}
                  projectCode={project?.project_code || decodedId}
                />
            </div>
            );
}
