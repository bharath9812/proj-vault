'use client';

import React, { useState, useMemo } from 'react';
import { Product } from '@/types/catalog';
import { ProjectProduct } from '@/types/project-products';
import { ProductDetailsModal } from '@/components/library/ProductDetailsModal';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';

interface ProjectProductsViewProps {
  projectId: string;
  projectCode: string;
  projectName: string;
  projectProducts: ProjectProduct[];
  onOpenAttachModal: () => void;
  onUpdateQuantity: (projectProductId: string, newQty: number) => Promise<void> | void;
  onUpdateRoleOrLocation: (
    projectProductId: string,
    role: string,
    location: string
  ) => Promise<void> | void;
  onRemoveProduct: (projectProductId: string, productName: string) => Promise<void> | void;
  isReadOnly?: boolean;
}

export function ProjectProductsView({
  projectCode,
  projectName,
  projectProducts,
  onOpenAttachModal,
  onUpdateQuantity,
  onUpdateRoleOrLocation,
  onRemoveProduct,
  isReadOnly = false,
}: ProjectProductsViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProductForModal, setSelectedProductForModal] = useState<Product | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editLocation, setEditLocation] = useState('');

  const availableCategories = useMemo(() => {
    const map = new Map<string, string>();
    projectProducts.forEach((pp) => {
      if (pp.product?.category) {
        map.set(pp.product.category.slug, pp.product.category.name);
      }
    });
    return Array.from(map.entries());
  }, [projectProducts]);

  const filteredList = useMemo(() => {
    const q = searchFilter.toLowerCase().trim();
    return projectProducts.filter((pp) => {
      const p = pp.product;
      if (!p) return true;

      if (selectedCategory !== 'all' && p.category?.slug !== selectedCategory) {
        return false;
      }

      if (q) {
        const matchName = p.model_name?.toLowerCase().includes(q);
        const matchBrand = p.brand?.name?.toLowerCase().includes(q);
        const matchSku = p.sku_part_number?.toLowerCase().includes(q);
        const matchRole = pp.system_role?.toLowerCase().includes(q);
        const matchLoc = pp.location_tag?.toLowerCase().includes(q);
        const matchSpecs = JSON.stringify(p.specifications || {}).toLowerCase().includes(q);

        if (!matchName && !matchBrand && !matchSku && !matchRole && !matchLoc && !matchSpecs) {
          return false;
        }
      }

      return true;
    });
  }, [projectProducts, searchFilter, selectedCategory]);

  const totalItems = projectProducts.length;
  const totalUnits = projectProducts.reduce((acc, it) => acc + (it.quantity || 1), 0);
  const uniqueBrands = new Set(
    projectProducts.map((pp) => pp.product?.brand?.name).filter(Boolean)
  ).size;

  const handleStartEdit = (pp: ProjectProduct) => {
    setEditingId(pp.id);
    setEditRole(pp.system_role || '');
    setEditLocation(pp.location_tag || '');
  };

  const handleSaveEdit = async (ppId: string) => {
    await onUpdateRoleOrLocation(ppId, editRole, editLocation);
    setEditingId(null);
  };

  const handleExportCsv = () => {
    if (projectProducts.length === 0) return;
    let csv =
      'SNo,Make/Brand,Model Name,SKU / Part Number,Category,System Role,Location Tag,Quantity\n';
    projectProducts.forEach((pp, idx) => {
      const p = pp.product;
      csv += `"${idx + 1}","${p?.brand?.name || ''}","${p?.model_name || ''}","${p?.sku_part_number || ''
        }","${p?.category?.name || ''}","${pp.system_role || ''}","${pp.location_tag || ''
        }","${pp.quantity || 1}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${projectCode || 'project'}_equipment_schedule.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-[#f3f2ee]">
      <div className="p-4 sm:p-5 flex flex-col gap-4 max-w-[1440px] w-full mx-auto">
        {/* 1. Equipment KPI Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="bg-white border border-stone-200 rounded-lg p-3.5 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block">
                Hardware Models
              </span>
              <span className="text-xl font-semibold text-stone-900 font-mono tabular-nums mt-0.5 block">
                {totalItems}
              </span>
            </div>
            <div className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-700 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">devices_other</span>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-3.5 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block">
                Installed Units
              </span>
              <span className="text-xl font-semibold text-stone-900 font-mono tabular-nums mt-0.5 block">
                {totalUnits}
              </span>
            </div>
            <div className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">inventory_2</span>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-3.5 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block">
                OEM Brands
              </span>
              <span className="text-xl font-semibold text-stone-900 font-mono tabular-nums mt-0.5 block">
                {uniqueBrands}
              </span>
            </div>
            <div className="w-8 h-8 rounded-md bg-stone-100 border border-stone-200 text-stone-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-lg p-3.5 shadow-xs flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              icon="table_view"
              onClick={handleExportCsv}
              disabled={totalItems === 0}
              title="Export Hardware Schedule to CSV"
            >
              Export CSV
            </Button>
          </div>
        </div>

        {/* 2. Search, Filter & View Mode Bar */}
        <div className="bg-white border border-stone-200 rounded-lg px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[260px] max-w-xl">
            <div className="relative flex-1">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-stone-400">
                search
              </span>
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter by model, brand, role, location, or spec..."
                className="w-full pl-8 pr-7 py-1.5 bg-stone-50 focus:bg-white border border-stone-300 focus:border-[#8c3f23] rounded-md text-xs text-stone-900 outline-hidden transition-colors"
              />
              {searchFilter && (
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                >
                  <span className="material-symbols-outlined text-[14px]">close</span>
                </button>
              )}
            </div>

            {availableCategories.length > 0 && (
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-stone-50 border border-stone-300 rounded-md px-2.5 py-1.5 text-xs text-stone-900 font-medium focus:border-[#8c3f23] outline-hidden shrink-0"
              >
                <option value="all">All Categories</option>
                {availableCategories.map(([slug, name]) => (
                  <option key={slug} value={slug}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex bg-stone-100 border border-stone-200 p-0.5 rounded-md text-xs shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer ${viewMode === 'table'
                ? 'bg-white text-stone-900 font-semibold shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
                }`}
            >
              <span className="material-symbols-outlined text-[15px]">table_rows</span>
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer ${viewMode === 'cards'
                ? 'bg-white text-stone-900 font-semibold shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
                }`}
            >
              <span className="material-symbols-outlined text-[15px]">grid_view</span>
              <span>Cards</span>
            </button>
          </div>
        </div>

        {/* 3. Main Equipment List / Table */}
        {projectProducts.length === 0 ? (
          <EmptyState
            icon="devices_other"
            title="No Hardware Attached to this Project"
            description={`Connect certified cameras, AV bars, switches, and DSP equipment from the Engineering Library directly into ${projectName}.`}
            action={
              !isReadOnly ? (
                <Button variant="primary" size="sm" icon="add_link" onClick={onOpenAttachModal}>
                  Attach First Hardware Item
                </Button>
              ) : undefined
            }
          />
        ) : filteredList.length === 0 ? (
          <EmptyState
            icon="filter_alt_off"
            title="No items match your filter criteria"
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchFilter('');
                  setSelectedCategory('all');
                }}
                className="text-xs font-semibold text-[#8c3f23] hover:underline"
              >
                Clear filters
              </button>
            }
          />
        ) : viewMode === 'table' ? (
          <Card>
            <CardHeader
              icon="table_chart"
              title={`Equipment Schedule (${filteredList.length} Line Items)`}
              subtitle="Click any model name or thumbnail to inspect full specifications and attachments"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 text-[11px] font-semibold uppercase tracking-wider">
                    <th className="py-2.5 px-3 w-12 text-center">#</th>
                    <th className="py-2.5 px-3 min-w-[240px]">Hardware Model</th>
                    <th className="py-2.5 px-3 w-36">Category</th>
                    <th className="py-2.5 px-3 min-w-[160px]">System Role</th>
                    <th className="py-2.5 px-3 w-36">Location Tag</th>
                    <th className="py-2.5 px-3 w-28 text-center">Qty</th>
                    <th className="py-2.5 px-3 w-32 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/80 text-[13px] text-stone-700">
                  {filteredList.map((pp, idx) => {
                    const p = pp.product;
                    const isEditing = editingId === pp.id;

                    return (
                      <tr key={pp.id} className="hover:bg-stone-50 transition-colors">
                        <td className="py-3 px-3 text-center font-mono text-xs text-stone-400 tabular-nums">
                          {idx + 1}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              onClick={() => p && setSelectedProductForModal(p)}
                              className="w-11 h-11 rounded-md bg-white border border-stone-200 shrink-0 overflow-hidden flex items-center justify-center p-1 cursor-pointer hover:border-stone-400 transition-colors"
                              title="Inspect full specifications"
                            >
                              {p?.hero_image_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={p.hero_image_url}
                                  alt={p.model_name}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <span className="material-symbols-outlined text-[18px] text-stone-400">
                                  devices
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8c3f23] font-mono">
                                  {p?.brand?.name || 'OEM'}
                                </span>
                                {p?.sku_part_number && (
                                  <span className="text-[10px] font-mono text-stone-500">
                                    • {p.sku_part_number}
                                  </span>
                                )}
                              </div>
                              <h5
                                onClick={() => p && setSelectedProductForModal(p)}
                                className="font-semibold text-stone-900 truncate cursor-pointer hover:text-[#8c3f23] transition-colors text-[13px]"
                              >
                                {p?.model_name || 'Hardware Model'}
                              </h5>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-xs text-stone-600">
                          {p?.category?.name || 'Hardware'}
                        </td>

                        <td className="py-3 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editRole}
                              onChange={(e) => setEditRole(e.target.value)}
                              placeholder="e.g. Core Switch"
                              className="w-full px-2 py-1 bg-white border border-[#8c3f23] rounded text-xs text-stone-900 outline-hidden"
                            />
                          ) : (
                            <span className="text-xs font-medium text-stone-800 block truncate">
                              {pp.system_role || '—'}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editLocation}
                              onChange={(e) => setEditLocation(e.target.value)}
                              placeholder="e.g. Rack A - 04U"
                              className="w-full px-2 py-1 bg-white border border-[#8c3f23] rounded text-xs text-stone-900 outline-hidden font-mono"
                            />
                          ) : (
                            <Badge variant="neutral" mono>
                              {pp.location_tag || 'Unassigned'}
                            </Badge>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center">
                          {!isReadOnly ? (
                            <div className="inline-flex items-center border border-stone-300 bg-white rounded-md overflow-hidden shadow-2xs">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQuantity(pp.id, Math.max(1, pp.quantity - 1))
                                }
                                className="px-2 py-0.5 bg-stone-50 hover:bg-stone-200 text-xs font-semibold text-stone-800 transition-colors"
                              >
                                -
                              </button>
                              <span className="px-2.5 font-mono text-xs font-semibold text-stone-900 tabular-nums">
                                {pp.quantity || 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(pp.id, (pp.quantity || 1) + 1)}
                                className="px-2 py-0.5 bg-stone-50 hover:bg-stone-200 text-xs font-semibold text-stone-800 transition-colors"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono font-semibold text-xs text-stone-900 tabular-nums">
                              {pp.quantity || 1}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(pp.id)}
                                  className="px-2.5 py-1 bg-[#8c3f23] text-white hover:bg-[#71311a] rounded text-[11px] font-semibold transition-colors"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="px-2 py-1 bg-stone-100 text-stone-700 rounded text-[11px] font-medium hover:bg-stone-200"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => p && setSelectedProductForModal(p)}
                                  className="p-1.5 hover:bg-stone-100 text-stone-600 hover:text-[#8c3f23] rounded-md transition-colors"
                                  title="View Specifications"
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    visibility
                                  </span>
                                </button>

                                {!isReadOnly && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleStartEdit(pp);
                                      }}
                                      className="p-1.5 hover:bg-stone-100 text-stone-600 rounded-md transition-colors"
                                      title="Edit Role & Location"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        edit
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        onRemoveProduct(pp.id, p?.model_name || 'Hardware');
                                      }}
                                      className="p-1.5 hover:bg-rose-50 text-stone-400 hover:text-rose-600 rounded-md transition-colors"
                                      title="Remove from Project"
                                    >
                                      <span className="material-symbols-outlined text-[16px]">
                                        link_off
                                      </span>
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredList.map((pp) => {
              const p = pp.product;
              return (
                <Card
                  key={pp.id}
                  className="flex flex-col justify-between hover:border-stone-400 transition-colors"
                >
                  <div className="p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8c3f23] font-mono truncate">
                        {p?.brand?.name || 'Hardware'} • {p?.category?.name || 'System'}
                      </span>
                      <Badge variant="brand" mono>
                        Qty: {pp.quantity || 1}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-3">
                      <div
                        onClick={() => p && setSelectedProductForModal(p)}
                        className="w-14 h-14 rounded-md bg-white border border-stone-200 shrink-0 overflow-hidden flex items-center justify-center p-1 cursor-pointer hover:border-stone-400"
                      >
                        {p?.hero_image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.hero_image_url}
                            alt={p.model_name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[24px] text-stone-400">
                            devices
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4
                          onClick={() => p && setSelectedProductForModal(p)}
                          className="font-semibold text-[13px] text-stone-900 truncate cursor-pointer hover:text-[#8c3f23]"
                        >
                          {p?.model_name}
                        </h4>
                        {p?.sku_part_number && (
                          <p className="text-[11px] font-mono text-stone-500 truncate mt-0.5">
                            SKU: {p.sku_part_number}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="bg-stone-50 border border-stone-200/80 rounded-md p-2.5 flex flex-col gap-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-stone-500">System Role</span>
                        <span className="font-semibold text-stone-900 truncate max-w-[170px]">
                          {pp.system_role || 'General System Item'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-stone-500">Location</span>
                        <span className="font-mono text-[#8c3f23] font-semibold truncate max-w-[170px]">
                          {pp.location_tag || 'Unassigned'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => p && setSelectedProductForModal(p)}
                      className="text-xs font-semibold text-[#8c3f23] hover:underline flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">visibility</span>
                      <span>Full Specs</span>
                    </button>

                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onRemoveProduct(pp.id, p?.model_name || 'Hardware');
                        }}
                        className="text-xs font-semibold text-rose-600 hover:underline flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[15px]">link_off</span>
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {selectedProductForModal && (
        <ProductDetailsModal
          product={selectedProductForModal}
          isOpen={!!selectedProductForModal}
          onClose={() => setSelectedProductForModal(null)}
        />
      )}
    </div>
  );
}
