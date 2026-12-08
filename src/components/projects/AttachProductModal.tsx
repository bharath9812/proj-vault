'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Product, Brand, ProductCategory } from '@/types/catalog';
import { StagedProductItem } from '@/types/project-products';

import { useDebounce } from '@/hooks/useDebounce';

interface AttachProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttachProducts: (stagedItems: StagedProductItem[]) => Promise<void> | void;
  existingProductIds?: string[];
  projectName?: string;
  projectCode?: string;
}

export function AttachProductModal({
  isOpen,
  onClose,
  onAttachProducts,
  existingProductIds = [],
  projectName = 'Project',
  projectCode = 'PRJ',
}: AttachProductModalProps) {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedCapacity, setSelectedCapacity] = useState('all');

  // Staged Items State (Map of productId -> StagedProductItem)
  const [stagedMap, setStagedMap] = useState<Record<string, StagedProductItem>>({});
  const [activeTab, setActiveTab] = useState<'catalog' | 'staged'>('catalog');

  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  // Load Categories & Brands on mount
  useEffect(() => {
    let isMounted = true;
    async function loadFilters() {
      try {
        const supabase = createClient();
        const [brandRes, catRes] = await Promise.all([
          supabase.from('brands').select('*').order('sort_order', { ascending: true }),
          supabase.from('product_categories').select('*').order('sort_order', { ascending: true }),
        ]);
        if (isMounted) {
          setBrands(brandRes.data || []);
          setCategories(catRes.data || []);
        }
      } catch (err) {
        console.error('Error loading library filters:', err);
      }
    }
    loadFilters();
    return () => { isMounted = false; };
  }, []);

  // Fetch Library Products on Search/Filter Change
  useEffect(() => {
    if (!isOpen) return;
    setStagedMap({});
    setActiveTab('catalog');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    async function searchCatalog() {
      setLoading(true);
      try {
        const supabase = createClient();
        let query = supabase
          .from('products')
          .select(`
            *,
            brand:brands(*),
            category:product_categories(*),
            family:product_families(*),
            media:product_media(*)
          `);

        if (debouncedSearchQuery) {
          query = query.ilike('search_vector', `%${debouncedSearchQuery}%`);
        }
        
        if (selectedBrand !== 'all') {
          query = query.eq('brand_id', selectedBrand);
        }
        
        if (selectedCategory !== 'all') {
          query = query.eq('category_id', selectedCategory);
        }

        // For seating capacity / room size, we do a basic ilike if selected
        if (selectedCapacity !== 'all') {
          query = query.or(`seating_capacity.ilike.%${selectedCapacity}%,room_size.ilike.%${selectedCapacity}%`);
        }

        const { data, error } = await query.order('sort_order', { ascending: true }).limit(50);
        
        if (error) throw error;

        if (isMounted) {
          setProducts(data || []);
        }
      } catch (err) {
        console.error('Error searching library products:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    searchCatalog();
    return () => {
      isMounted = false;
    };
  }, [isOpen, debouncedSearchQuery, selectedBrand, selectedCategory, selectedCapacity]);

  // The database already filters the products!
  const filteredProducts = products;

  // Toggle or add item to staging
  const handleToggleStage = (product: Product) => {
    setStagedMap((prev) => {
      const next = { ...prev };
      if (next[product.id]) {
        delete next[product.id];
      } else {
        next[product.id] = {
          product,
          quantity: 1,
          system_role: getDefaultSystemRole(product),
          location_tag: '',
          notes: '',
        };
      }
      return next;
    });
  };

  const handleUpdateQuantity = (productId: string, delta: number) => {
    setStagedMap((prev) => {
      const item = prev[productId];
      if (!item) return prev;
      const newQty = Math.max(1, item.quantity + delta);
      return {
        ...prev,
        [productId]: { ...item, quantity: newQty },
      };
    });
  };

  const handleUpdateField = (
    productId: string,
    field: 'system_role' | 'location_tag' | 'notes',
    value: string
  ) => {
    setStagedMap((prev) => {
      const item = prev[productId];
      if (!item) return prev;
      return {
        ...prev,
        [productId]: { ...item, [field]: value },
      };
    });
  };

  const stagedList = useMemo(() => Object.values(stagedMap), [stagedMap]);
  const stagedCount = stagedList.length;

  const handleConfirmAttach = async () => {
    if (stagedCount === 0) return;
    setSubmitting(true);
    try {
      await onAttachProducts(stagedList);
      setStagedMap({});
      onClose();
    } catch (err) {
      console.error('Error attaching products:', err);
    } finally {
      setSubmitting(false);
    }
  };

  function getDefaultSystemRole(p: Product): string {
    const catName = p.category?.name?.toLowerCase() || '';
    if (catName.includes('camera')) return 'Primary PTZ / Tracking Camera';
    if (catName.includes('audio') || catName.includes('dsp')) return 'Core DSP & AEC Processor';
    if (catName.includes('switch') || catName.includes('network')) return 'AV Network Switch';
    if (catName.includes('mic')) return 'Ceiling / Tabletop Microphone';
    if (catName.includes('speaker')) return 'Program / Ceiling Loudspeaker';
    if (catName.includes('display')) return 'Main Visual Display Endpoint';
    if (catName.includes('control')) return 'Touch Control Panel';
    return 'Active System Hardware';
  }

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-stone-200 rounded-xl shadow-2xl w-full max-w-6xl h-[90vh] max-h-[850px] flex flex-col overflow-hidden">
        
        {/* Top Header Bar */}
        <div className="bg-stone-50 px-5 py-3.5 flex items-center justify-between border-b border-stone-200 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#fbf3ef] border border-stone-300 text-[#8c3f23] flex items-center justify-center font-semibold text-xs shrink-0">
              <span className="material-symbols-outlined text-[18px]">inventory_2</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-stone-900">
                  Attach Hardware & Products from Library
                </h3>
                <span className="bg-white text-[#8c3f23] text-[10px] font-mono font-semibold px-2 py-0.5 rounded border border-stone-200">
                  {projectCode}
                </span>
              </div>
              <p className="text-xs text-stone-500 truncate max-w-xl">
                Search verified enterprise catalog specifications and attach to {projectName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/library"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-[#8c3f23] hover:bg-stone-100 bg-white px-2.5 py-1.5 rounded-md transition-colors flex items-center gap-1 border border-stone-200"
              title="Open full product catalog in new tab"
            >
              <span>Explore Library</span>
              <span className="material-symbols-outlined text-[13px]">open_in_new</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="text-stone-400 hover:text-stone-700 hover:bg-stone-200/70 p-1.5 rounded-md transition-colors"
              title="Close modal"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="bg-white border-b border-stone-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1 min-w-[260px]">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-stone-400">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by model, brand, SKU, or specs (e.g. 120fps, 4K60, PoE+, Dante)..."
              className="w-full pl-9 pr-8 py-1.5 bg-stone-50 focus:bg-white border border-stone-300 focus:border-[#8c3f23] focus:ring-2 focus:ring-[#8c3f23]/15 rounded-md text-xs text-stone-900 placeholder-stone-400 outline-hidden transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              >
                <span className="material-symbols-outlined text-[15px]">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-stone-50 border border-stone-300 rounded-md px-2.5 py-1.5 text-xs text-stone-900 font-medium focus:border-[#8c3f23] outline-hidden"
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="bg-stone-50 border border-stone-300 rounded-md px-2.5 py-1.5 text-xs text-stone-900 font-medium focus:border-[#8c3f23] outline-hidden"
            >
              <option value="all">All Brands ({brands.length})</option>
              {brands.map((b) => (
                <option key={b.id} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>

            <div className="flex bg-stone-100 border border-stone-200 p-0.5 rounded-md text-xs font-semibold shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className={`px-3 py-1 rounded transition-colors flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'catalog'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <span>Catalog</span>
                <span className="text-[10px] bg-stone-100 text-[#8c3f23] px-1.5 rounded font-mono tabular-nums">
                  {filteredProducts.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('staged')}
                className={`px-3 py-1 rounded transition-colors flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'staged'
                    ? 'bg-[#1c1917] text-white shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <span>Selected</span>
                <span
                  className={`text-[10px] px-1.5 rounded font-mono tabular-nums ${
                    stagedCount > 0
                      ? 'bg-white text-[#8c3f23] font-semibold'
                      : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {stagedCount}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Main Body */}
        <div className="flex-1 flex overflow-hidden bg-[#fafaf9]">
          {/* Left Pane: Catalog Browser */}
          <div
            className={`flex-1 flex flex-col overflow-y-auto p-4 border-r border-stone-300 ${
              activeTab === 'staged' ? 'hidden md:flex' : 'flex'
            }`}
          >
            {loading ? (
              <div className="flex flex-col items-center justify-center flex-1 py-16 text-[#57534e] gap-2">
                <span className="material-symbols-outlined text-[36px] animate-spin text-[#8c3f23]">
                  progress_activity
                </span>
                <p className="text-xs font-semibold">Loading Hardware Library Catalog...</p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center flex-1 py-16 text-center text-[#57534e] gap-2">
                <span className="material-symbols-outlined text-[40px] text-stone-500">
                  search_off
                </span>
                <h4 className="text-sm font-bold text-[#1c1917]">No Hardware Found</h4>
                <p className="text-xs max-w-sm">
                  No products matched &quot;{searchQuery}&quot;. Try adjusting your filters or search keywords.
                </p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedBrand('all');
                    setSelectedCategory('all');
                  }}
                  className="mt-2 text-xs font-bold text-[#8c3f23] hover:underline"
                >
                  Reset all filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                {filteredProducts.map((p) => {
                  const isStaged = !!stagedMap[p.id];
                  const isAlreadyInProject = existingProductIds.includes(p.id);

                  // Extract 2 key highlight specs
                  const highlightSpecs: string[] = [];
                  (p.specifications || []).forEach((g) => {
                    (g.items || []).forEach((it) => {
                      if (
                        highlightSpecs.length < 3 &&
                        (it.label.toLowerCase().includes('resolution') ||
                          it.label.toLowerCase().includes('zoom') ||
                          it.label.toLowerCase().includes('dante') ||
                          it.label.toLowerCase().includes('port') ||
                          it.label.toLowerCase().includes('poe') ||
                          it.label.toLowerCase().includes('output') ||
                          it.label.toLowerCase().includes('framerate') ||
                          it.label.toLowerCase().includes('fps'))
                      ) {
                        highlightSpecs.push(`${it.label}: ${it.value}`);
                      }
                    });
                  });

                  return (
                    <div
                      key={p.id}
                      onClick={() => handleToggleStage(p)}
                      className={`group relative bg-white border rounded-lg p-3 flex gap-3 transition-all cursor-pointer select-none shadow-2xs ${
                        isStaged
                          ? 'border-[#8c3f23] ring-2 ring-[#8c3f23]/20 bg-stone-100/40'
                          : 'border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {/* Product Thumbnail */}
                      <div className="w-16 h-16 rounded-md bg-white border border-stone-200 shrink-0 overflow-hidden flex items-center justify-center p-1 relative">
                        {p.hero_image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.hero_image_url}
                            alt={p.model_name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[24px] text-stone-500">
                            devices
                          </span>
                        )}
                        {isAlreadyInProject && (
                          <span
                            className="absolute top-0 right-0 bg-[#1c1917] text-white text-[8px] font-bold px-1 rounded-bl"
                            title="Already attached to this project"
                          >
                            IN USE
                          </span>
                        )}
                      </div>

                      {/* Info & Specs */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8c3f23] font-mono truncate">
                              {p.brand?.name || 'Hardware'} • {p.category?.name || 'System'}
                            </span>
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-bold ${
                                isStaged
                                  ? 'bg-[#1c1917] text-white'
                                  : 'bg-[#faf9f6] text-[#57534e]'
                              }`}
                            >
                              {isStaged ? 'SELECTED' : '+ SELECT'}
                            </span>
                          </div>

                          <h4 className="text-xs font-bold text-[#1c1917] truncate group-hover:text-[#8c3f23] transition-colors mt-0.5">
                            {p.model_name}
                          </h4>

                          {p.sku_part_number && (
                            <p className="text-[10px] font-mono text-stone-500 truncate">
                              SKU: {p.sku_part_number}
                            </p>
                          )}
                        </div>

                        {/* Highlight Specs Badges */}
                        <div className="flex flex-wrap gap-1 mt-2">
                          {highlightSpecs.slice(0, 2).map((sp, idx) => (
                            <span
                              key={idx}
                              className="text-[9px] font-mono bg-[#faf9f6] border border-stone-200 text-[#57534e] px-1.5 py-0.5 rounded truncate max-w-[180px]"
                            >
                              {sp}
                            </span>
                          ))}
                          {p.room_size && (
                            <span className="text-[9px] font-mono bg-[#faf9f6] text-stone-800 px-1.5 py-0.5 rounded">
                              {p.room_size}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Pane: Staged Items & System Assignment Details */}
          <div
            className={`w-full md:w-[380px] bg-white flex flex-col overflow-hidden shrink-0 border-l border-stone-300 ${
              activeTab === 'catalog' ? 'hidden md:flex' : 'flex'
            }`}
          >
            {/* Staged Header */}
            <div className="bg-stone-50 px-4 py-3 border-b border-stone-200 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#8c3f23]">
                  checklist
                </span>
                <h4 className="text-xs font-semibold text-stone-900 uppercase tracking-wider">
                  Selected Hardware ({stagedCount})
                </h4>
              </div>
              {stagedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setStagedMap({})}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Staged List Items */}
            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
              {stagedCount === 0 ? (
                <div className="flex flex-col items-center justify-center flex-1 py-12 text-center text-stone-500 gap-2">
                  <span className="material-symbols-outlined text-[36px] opacity-40">
                    add_shopping_cart
                  </span>
                  <p className="text-xs font-semibold">No hardware selected yet.</p>
                  <p className="text-[11px] max-w-[220px]">
                    Click any product on the left catalog to configure and attach to this project.
                  </p>
                </div>
              ) : (
                stagedList.map((item) => (
                  <div
                    key={item.product.id}
                    className="bg-[#faf9f6] border border-stone-300 rounded p-3 flex flex-col gap-2 relative shadow-xs"
                  >
                    {/* Item Title & Remove */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#8c3f23] font-mono">
                          {item.product.brand?.name}
                        </span>
                        <h5 className="text-xs font-bold text-[#1c1917] truncate">
                          {item.product.model_name}
                        </h5>
                      </div>
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleToggleStage(item.product);
                        }}
                        className="text-stone-500 hover:text-[#842921] p-1 rounded transition-colors"
                        title="Remove from selection"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </div>

                    {/* Quantity Stepper & System Role */}
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <div>
                        <label className="text-[10px] font-bold text-[#57534e] block mb-0.5">
                          Quantity
                        </label>
                        <div className="flex items-center border border-stone-300 bg-white rounded overflow-hidden">
                          <button
                            onClick={() => handleUpdateQuantity(item.product.id, -1)}
                            className="px-2 py-1 bg-[#faf9f6] hover:bg-[#e7e5e4] text-xs font-bold text-[#1c1917] transition-colors"
                          >
                            -
                          </button>
                          <span className="flex-1 text-center font-mono text-xs font-bold text-[#1c1917]">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleUpdateQuantity(item.product.id, 1)}
                            className="px-2 py-1 bg-[#faf9f6] hover:bg-[#e7e5e4] text-xs font-bold text-[#1c1917] transition-colors"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-[#57534e] block mb-0.5">
                          Location Tag
                        </label>
                        <input
                          type="text"
                          value={item.location_tag}
                          onChange={(e) =>
                            handleUpdateField(item.product.id, 'location_tag', e.target.value)
                          }
                          placeholder="e.g. Rack A - 04U"
                          className="w-full px-2 py-1 bg-white border border-stone-300 focus:border-[#8c3f23] rounded text-xs text-[#1c1917] outline-hidden"
                        />
                      </div>
                    </div>

                    {/* System Role */}
                    <div>
                      <label className="text-[10px] font-bold text-[#57534e] block mb-0.5">
                        System Role / Description
                      </label>
                      <input
                        type="text"
                        value={item.system_role}
                        onChange={(e) =>
                          handleUpdateField(item.product.id, 'system_role', e.target.value)
                        }
                        placeholder="e.g. Main PTZ Tracking Camera"
                        className="w-full px-2 py-1 bg-white border border-stone-300 focus:border-[#8c3f23] rounded text-xs text-[#1c1917] outline-hidden"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Bottom Commit Action Bar */}
            <div className="p-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-2 shrink-0">
              <div className="text-xs text-stone-600 tabular-nums">
                <span className="font-semibold text-stone-900">{stagedCount}</span> item(s) •{' '}
                <span className="font-semibold text-stone-900">
                  {stagedList.reduce((acc, it) => acc + it.quantity, 0)}
                </span>{' '}
                units
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 text-xs font-semibold text-stone-700 bg-white border border-stone-300 hover:bg-stone-100 rounded-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={stagedCount === 0 || submitting}
                  onClick={handleConfirmAttach}
                  className={`px-4 py-1.5 text-xs font-semibold text-white rounded-md transition-colors flex items-center gap-1.5 shadow-xs ${
                    stagedCount === 0 || submitting
                      ? 'bg-stone-400 opacity-50 cursor-not-allowed'
                      : 'bg-[#1c1917] hover:bg-[#292524]'
                  }`}
                >
                  {submitting ? (
                    <>
                      <span className="material-symbols-outlined text-[14px] animate-spin">
                        progress_activity
                      </span>
                      <span>Attaching...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[14px]">link</span>
                      <span>Attach Hardware ({stagedCount})</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
