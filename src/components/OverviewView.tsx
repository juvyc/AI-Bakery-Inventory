import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  PackageOpen,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { Ingredient, IngredientLot, StockMovement, Workspace } from '../types/inventory';
import {
  formatCurrency,
  formatExpiryCountdown,
  formatQty,
  getExpiryHealth,
  getStockHealth,
} from '../utils/inventoryUtils';

interface OverviewViewProps {
  workspace: Workspace | null;
  ingredients: Ingredient[];
  lots: IngredientLot[];
  movements: StockMovement[];
  loadingData: boolean;
  onAddIngredient: () => void;
  onSeedSample: () => Promise<void>;
  onSelectIngredient: (ingredient: Ingredient) => void;
  onRestock: (ingredient: Ingredient) => void;
  onLogUsage: (ingredient: Ingredient, lotId?: string) => void;
  onDiscardLot: (ingredient: Ingredient, lot: IngredientLot) => Promise<void>;
  onNavigate: (tab: 'ingredients' | 'expirations' | 'low-stock' | 'movements') => void;
}

export function OverviewView({
  workspace,
  ingredients,
  lots,
  movements,
  loadingData,
  onAddIngredient,
  onSeedSample,
  onSelectIngredient,
  onRestock,
  onLogUsage,
  onDiscardLot,
  onNavigate,
}: OverviewViewProps) {
  const [seeding, setSeeding] = useState(false);
  const [busyLotId, setBusyLotId] = useState<string | null>(null);

  const warningDays = workspace?.expiryWarningDays ?? 5;
  const activeLots = lots.filter((l) => l.status === 'active' && l.qty > 0);
  const ingredientMap = new Map(ingredients.map((i) => [i.id, i]));

  const expiringLots = activeLots.filter((lot) => {
    const h = getExpiryHealth(lot.expiresAt, warningDays);
    return h === 'expired' || h === 'expiring';
  });
  const expiredCount = expiringLots.filter(
    (l) => getExpiryHealth(l.expiresAt, warningDays) === 'expired'
  ).length;

  const lowStockItems = ingredients
    .filter((i) => i.currentQty <= i.minThreshold)
    .sort((a, b) => {
      const ra = a.minThreshold > 0 ? a.currentQty / a.minThreshold : 1;
      const rb = b.minThreshold > 0 ? b.currentQty / b.minThreshold : 1;
      return ra - rb;
    });

  const outCount = lowStockItems.filter((i) => i.currentQty <= 0).length;

  const totalPantryValue = ingredients.reduce(
    (sum, item) => sum + item.currentQty * item.costPerUnit,
    0
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSample();
    } finally {
      setSeeding(false);
    }
  };

  const handleDiscard = async (lot: IngredientLot) => {
    const ing = ingredientMap.get(lot.ingredientId);
    if (!ing) return;
    setBusyLotId(lot.id);
    try {
      await onDiscardLot(ing, lot);
    } finally {
      setBusyLotId(null);
    }
  };

  if (loadingData && ingredients.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 h-24 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
          <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
        </div>
      </div>
    );
  }

  if (ingredients.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto my-8 space-y-5">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mx-auto">
          <PackageOpen className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-slate-900">Your bakery pantry is empty</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Add your first flour, butter, or yeast ingredient with a par threshold and expiration date, or load a sample bakery pantry to explore alerts right away.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onAddIngredient}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add First Ingredient
          </button>
          {workspace && !workspace.seededSample && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-amber-800" />
              {seeding ? 'Loading Pantry...' : 'Load Sample Pantry'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* 4-column KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Tracked Ingredients</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {ingredients.length}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {activeLots.length} active batch{activeLots.length === 1 ? '' : 'es'}
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Expiration Alerts</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              expiredCount > 0
                ? 'text-red-700'
                : expiringLots.length > 0
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            {expiringLots.length}
          </p>
          <p className="text-xs text-slate-500">
            {expiredCount > 0
              ? `${expiredCount} expired · ${expiringLots.length - expiredCount} within ${warningDays}d`
              : expiringLots.length > 0
                ? `Expiring within ${warningDays} days`
                : 'All active lots fresh'}
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Low-Stock Supplies</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              outCount > 0
                ? 'text-red-700'
                : lowStockItems.length > 0
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            {lowStockItems.length}
          </p>
          <p className="text-xs text-slate-500">
            {outCount > 0
              ? `${outCount} out of stock · ${lowStockItems.length - outCount} below par`
              : lowStockItems.length > 0
                ? 'At or below par threshold'
                : 'All supplies above par'}
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Pantry Valuation</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatCurrency(totalPantryValue)}
          </p>
          <p className="text-xs text-slate-500">Current on-hand cost basis</p>
        </div>
      </section>

      {/* Alert Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Expiration Queue */}
        <section className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Expiration Watch Queue</h2>
              <p className="text-xs text-slate-500">
                Expired batches &amp; items within {warningDays}-day window
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expirations')}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline whitespace-nowrap shrink-0"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {expiringLots.length === 0 ? (
            <div className="p-8 text-center space-y-1.5 flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <p className="text-sm font-medium text-slate-800">No urgent expirations</p>
              <p className="text-xs text-slate-500">
                No active batches expire within the next {warningDays} days.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {expiringLots.slice(0, 5).map((lot) => {
                const ing = ingredientMap.get(lot.ingredientId);
                const health = getExpiryHealth(lot.expiresAt, warningDays);
                const isExpired = health === 'expired';
                return (
                  <div
                    key={lot.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => ing && onSelectIngredient(ing)}
                        className="text-sm font-semibold text-slate-900 hover:text-amber-800 truncate block text-left"
                      >
                        {lot.ingredientName}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isExpired ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {isExpired ? (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {formatExpiryCountdown(lot.expiresAt)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono text-slate-600">{lot.lotCode}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {formatQty(lot.qty)} {lot.unit}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isExpired && ing && (
                        <button
                          type="button"
                          onClick={() => onLogUsage(ing, lot.id)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          Use First
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyLotId === lot.id}
                        onClick={() => handleDiscard(lot)}
                        className="px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap"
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

        {/* Low Stock Queue */}
        <section className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Low-Stock Reorder Queue</h2>
              <p className="text-xs text-slate-500">Ingredients at or below par threshold</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('low-stock')}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline whitespace-nowrap shrink-0"
            >
              Reorder list
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="p-8 text-center space-y-1.5 flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <p className="text-sm font-medium text-slate-800">All ingredients stocked</p>
              <p className="text-xs text-slate-500">
                Every tracked ingredient is currently above its par threshold.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {lowStockItems.slice(0, 5).map((item) => {
                const stockState = getStockHealth(item.currentQty, item.minThreshold);
                const isOut = stockState === 'out' || stockState === 'critical';
                return (
                  <div
                    key={item.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onSelectIngredient(item)}
                        className="text-sm font-semibold text-slate-900 hover:text-amber-800 truncate block text-left"
                      >
                        {item.name}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isOut ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {isOut ? (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {stockState === 'out'
                            ? 'Out of stock'
                            : stockState === 'critical'
                              ? 'Critical low'
                              : 'Below par'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {formatQty(item.currentQty)} / {formatQty(item.minThreshold)} {item.unit}
                        </span>
                        {item.supplier && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-slate-500 truncate">{item.supplier}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRestock(item)}
                      className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      Restock
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Pantry Activity */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Stock Movements</h2>
            <p className="text-xs text-slate-500">Latest deliveries, bake usage, and batch disposals</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('movements')}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:underline whitespace-nowrap shrink-0"
          >
            Full ledger
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {movements.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Stock movements will appear here as batches are received or used.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-5">Ingredient</th>
                  <th className="py-2.5 px-4">Lot</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Note</th>
                  <th className="py-2.5 px-5 text-right">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {movements.slice(0, 6).map((mov) => (
                  <tr key={mov.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-5 font-medium text-slate-900 whitespace-nowrap">
                      {mov.ingredientName}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {mov.lotCode || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs capitalize text-slate-600 whitespace-nowrap">
                      {mov.type}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 max-w-xs truncate">
                      {mov.note || '—'}
                    </td>
                    <td
                      className={`py-2.5 px-5 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                        mov.deltaQty >= 0 ? 'text-emerald-700' : 'text-slate-800'
                      }`}
                    >
                      {mov.deltaQty > 0 ? `+${formatQty(mov.deltaQty)}` : formatQty(mov.deltaQty)}{' '}
                      {mov.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
