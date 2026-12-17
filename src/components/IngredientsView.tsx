import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Search,
} from 'lucide-react';
import {
  INGREDIENT_CATEGORIES,
  STORAGE_ZONES,
  type Ingredient,
} from '../types/inventory';
import {
  formatCurrency,
  formatExpiryCountdown,
  formatQty,
  getExpiryHealth,
  getStockHealth,
} from '../utils/inventoryUtils';

type StatusFilter = 'all' | 'low' | 'expiring' | 'out';

interface IngredientsViewProps {
  ingredients: Ingredient[];
  warningDays: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onAddIngredient: () => void;
  onSelectIngredient: (ingredient: Ingredient) => void;
  onRestock: (ingredient: Ingredient) => void;
  onLogUsage: (ingredient: Ingredient) => void;
}

export function IngredientsView({
  ingredients,
  warningDays,
  searchQuery,
  onSearchChange,
  onAddIngredient,
  onSelectIngredient,
  onRestock,
  onLogUsage,
}: IngredientsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingredients.filter((item) => {
      if (q) {
        const matches =
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.supplier.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (zoneFilter !== 'all' && item.storageZone !== zoneFilter) return false;

      if (statusFilter === 'low' && item.currentQty > item.minThreshold) return false;
      if (statusFilter === 'out' && item.currentQty > 0) return false;
      if (statusFilter === 'expiring') {
        const exp = getExpiryHealth(item.nearestExpiry, warningDays);
        if (exp !== 'expired' && exp !== 'expiring') return false;
      }
      return true;
    });
  }, [ingredients, searchQuery, categoryFilter, zoneFilter, statusFilter, warningDays]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              { id: 'all', label: 'All Ingredients' },
              { id: 'low', label: 'Low Stock' },
              { id: 'expiring', label: 'Expiring Soon' },
              { id: 'out', label: 'Out of Stock' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search ingredient or supplier..."
              className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-56 focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-amber-800"
          >
            <option value="all">All Categories</option>
            {INGREDIENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by storage zone"
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-amber-800"
          >
            <option value="all">All Zones</option>
            {STORAGE_ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">No matching ingredients</p>
            <p className="text-xs text-slate-500">
              {ingredients.length === 0
                ? 'Start by adding your first bakery ingredient.'
                : 'Try adjusting your search or filter criteria.'}
            </p>
            {ingredients.length === 0 && (
              <button
                type="button"
                onClick={onAddIngredient}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Ingredient
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Ingredient</th>
                  <th className="py-3 px-4">Zone</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4 text-right">Par Level</th>
                  <th className="py-3 px-4">Stock Status</th>
                  <th className="py-3 px-4">Nearest Expiry</th>
                  <th className="py-3 px-4 text-right">Unit Cost</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((item) => {
                  const stockState = getStockHealth(item.currentQty, item.minThreshold);
                  const expState = getExpiryHealth(item.nearestExpiry, warningDays);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => onSelectIngredient(item)}
                          className="text-left group"
                        >
                          <p className="font-semibold text-slate-900 group-hover:text-amber-800 transition-colors">
                            {item.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {item.category}
                            {item.supplier ? ` · ${item.supplier}` : ''}
                          </p>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {item.storageZone}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatQty(item.currentQty)} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatQty(item.minThreshold)} {item.unit}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {stockState === 'out' && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            Out of stock
                          </span>
                        )}
                        {stockState === 'critical' && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            Critical low
                          </span>
                        )}
                        {stockState === 'low' && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Below par
                          </span>
                        )}
                        {stockState === 'healthy' && (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            In stock
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {expState === 'none' && (
                          <span className="text-slate-400">No active lots</span>
                        )}
                        {expState === 'expired' && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700 font-mono tabular-nums">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {formatExpiryCountdown(item.nearestExpiry)}
                          </span>
                        )}
                        {expState === 'expiring' && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700 font-mono tabular-nums">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {formatExpiryCountdown(item.nearestExpiry)}
                          </span>
                        )}
                        {expState === 'fresh' && (
                          <span className="font-mono tabular-nums text-slate-600">
                            {item.nearestExpiry} · {formatExpiryCountdown(item.nearestExpiry)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatCurrency(item.costPerUnit)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={item.currentQty <= 0}
                            onClick={() => onLogUsage(item)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 rounded-md transition-colors"
                          >
                            Use
                          </button>
                          <button
                            type="button"
                            onClick={() => onRestock(item)}
                            className="px-2.5 py-1 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors"
                          >
                            Restock
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectIngredient(item)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                          >
                            Lots ({item.activeLotsCount})
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
