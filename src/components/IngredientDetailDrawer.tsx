import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import type { Ingredient, IngredientLot, StockMovement } from '../types/inventory';
import {
  formatCurrency,
  formatExpiryCountdown,
  formatQty,
  formatShortDate,
  getExpiryHealth,
  getStockHealth,
} from '../utils/inventoryUtils';

interface IngredientDetailDrawerProps {
  ingredient: Ingredient;
  lots: IngredientLot[];
  movements: StockMovement[];
  warningDays: number;
  onClose: () => void;
  onEditIngredient: (ingredient: Ingredient) => void;
  onRestock: (ingredient: Ingredient) => void;
  onLogUsage: (ingredient: Ingredient, lotId?: string) => void;
  onEditLot: (ingredient: Ingredient, lot: IngredientLot) => void;
  onDiscardLot: (ingredient: Ingredient, lot: IngredientLot) => Promise<void>;
  onDeleteIngredient: (ingredient: Ingredient) => Promise<void>;
}

export function IngredientDetailDrawer({
  ingredient,
  lots,
  movements,
  warningDays,
  onClose,
  onEditIngredient,
  onRestock,
  onLogUsage,
  onEditLot,
  onDiscardLot,
  onDeleteIngredient,
}: IngredientDetailDrawerProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyLotId, setBusyLotId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const ingLots = lots.filter((l) => l.ingredientId === ingredient.id);
  const activeLots = ingLots.filter((l) => l.status === 'active' && l.qty > 0);
  const pastLots = ingLots.filter((l) => l.status !== 'active').slice(0, 6);
  const ingMovements = movements.filter((m) => m.ingredientId === ingredient.id).slice(0, 10);

  const stockHealth = getStockHealth(ingredient.currentQty, ingredient.minThreshold);
  const stockRatio =
    ingredient.minThreshold > 0
      ? Math.min(100, Math.round((ingredient.currentQty / (ingredient.minThreshold * 2)) * 100))
      : 100;

  const handleDiscard = async (lot: IngredientLot) => {
    setBusyLotId(lot.id);
    try {
      await onDiscardLot(ingredient, lot);
    } finally {
      setBusyLotId(null);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteIngredient(ingredient);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-900/35 flex justify-end" role="dialog" aria-modal="true">
      <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{ingredient.category}</span>
              <span aria-hidden="true">·</span>
              <span>{ingredient.storageZone}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5 truncate">
              {ingredient.name}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onEditIngredient(ingredient)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ingredient details"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {/* Stock Summary */}
          <section className="space-y-4">
            <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">On Hand</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatQty(ingredient.currentQty)} {ingredient.unit}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Par Level</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-700 mt-0.5">
                  {formatQty(ingredient.minThreshold)} {ingredient.unit}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Stock Value</p>
                <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatCurrency(ingredient.currentQty * ingredient.costPerUnit)}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  {stockHealth === 'out' && 'Out of stock — restock required'}
                  {stockHealth === 'critical' && 'Critical low — below 50% of par level'}
                  {stockHealth === 'low' && 'Low stock — at or below par level'}
                  {stockHealth === 'healthy' && 'Stock level healthy'}
                </span>
                <span className="text-slate-500 font-mono tabular-nums">
                  Supplier: {ingredient.supplier || 'Unassigned'}
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    stockHealth === 'out' || stockHealth === 'critical'
                      ? 'bg-red-600'
                      : stockHealth === 'low'
                        ? 'bg-amber-600'
                        : 'bg-emerald-600'
                  }`}
                  style={{ width: `${Math.max(4, stockRatio)}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onRestock(ingredient)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Restock Batch
              </button>
              <button
                type="button"
                disabled={activeLots.length === 0}
                onClick={() => onLogUsage(ingredient)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Utensils className="w-3.5 h-3.5" />
                Log Usage (FEFO)
              </button>
            </div>
          </section>

          {/* Active Lots */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Active Lots ({activeLots.length})
              </h3>
              <span className="text-xs text-slate-500">Sorted earliest expiration first</span>
            </div>

            {activeLots.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">No active batches on shelf</p>
                <p className="text-xs text-slate-500">
                  Receive a new delivery batch to start tracking expiration dates.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {activeLots.map((lot) => {
                  const expHealth = getExpiryHealth(lot.expiresAt, warningDays);
                  return (
                    <div key={lot.id} className="p-3.5 flex items-center justify-between gap-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-semibold text-slate-900">
                            {lot.lotCode}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-xs font-mono tabular-nums font-medium text-slate-700">
                            {formatQty(lot.qty)} / {formatQty(lot.initialQty)} {lot.unit}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          {expHealth === 'expired' && (
                            <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              {formatExpiryCountdown(lot.expiresAt)}
                            </span>
                          )}
                          {expHealth === 'expiring' && (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {formatExpiryCountdown(lot.expiresAt)}
                            </span>
                          )}
                          {expHealth === 'fresh' && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              {formatExpiryCountdown(lot.expiresAt)}
                            </span>
                          )}
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-500 font-mono tabular-nums">
                            Exp {formatShortDate(lot.expiresAt)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLogUsage(ingredient, lot.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                        >
                          Use
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditLot(ingredient, lot)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyLotId === lot.id}
                          onClick={() => handleDiscard(lot)}
                          className="px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          {busyLotId === lot.id ? '...' : 'Discard'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Past Lots */}
          {pastLots.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Closed Batches
              </h3>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {pastLots.map((lot) => (
                  <div key={lot.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-700">{lot.lotCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>Exp {lot.expiresAt}</span>
                    </div>
                    <span className="capitalize font-medium">{lot.status}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Ingredient Movements */}
          {ingMovements.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900">Recent Stock Ledger</h3>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {ingMovements.map((mov) => (
                  <div key={mov.id} className="px-3.5 py-2.5 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">{mov.note || mov.type}</p>
                      <p className="text-slate-500 font-mono">
                        {mov.lotCode || '—'} · {mov.type}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-semibold shrink-0 ${
                        mov.deltaQty >= 0 ? 'text-emerald-700' : 'text-slate-700'
                      }`}
                    >
                      {mov.deltaQty > 0 ? `+${formatQty(mov.deltaQty)}` : formatQty(mov.deltaQty)} {mov.unit}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Danger Zone */}
          <section className="pt-4 border-t border-slate-200">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete ingredient and all lots
              </button>
            ) : (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-4">
                <p className="text-xs text-red-800 font-medium">
                  Remove {ingredient.name} permanently?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md"
                  >
                    {deleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
