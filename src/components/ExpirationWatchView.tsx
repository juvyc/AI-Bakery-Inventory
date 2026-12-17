import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type { Ingredient, IngredientLot } from '../types/inventory';
import {
  formatExpiryCountdown,
  formatQty,
  formatShortDate,
  getExpiryHealth,
} from '../utils/inventoryUtils';

type ExpiryFilter = 'attention' | 'expired' | 'expiring' | 'active' | 'closed';

interface ExpirationWatchViewProps {
  ingredients: Ingredient[];
  lots: IngredientLot[];
  warningDays: number;
  onSelectIngredient: (ingredient: Ingredient) => void;
  onLogUsage: (ingredient: Ingredient, lotId: string) => void;
  onEditLot: (ingredient: Ingredient, lot: IngredientLot) => void;
  onDiscardLot: (ingredient: Ingredient, lot: IngredientLot) => Promise<void>;
}

export function ExpirationWatchView({
  ingredients,
  lots,
  warningDays,
  onSelectIngredient,
  onLogUsage,
  onEditLot,
  onDiscardLot,
}: ExpirationWatchViewProps) {
  const [filter, setFilter] = useState<ExpiryFilter>('attention');
  const [busyLotId, setBusyLotId] = useState<string | null>(null);

  const ingredientMap = useMemo(
    () => new Map(ingredients.map((i) => [i.id, i])),
    [ingredients]
  );

  const counts = useMemo(() => {
    const active = lots.filter((l) => l.status === 'active' && l.qty > 0);
    const expired = active.filter((l) => getExpiryHealth(l.expiresAt, warningDays) === 'expired');
    const expiring = active.filter((l) => getExpiryHealth(l.expiresAt, warningDays) === 'expiring');
    const closed = lots.filter((l) => l.status !== 'active');
    return {
      attention: expired.length + expiring.length,
      expired: expired.length,
      expiring: expiring.length,
      active: active.length,
      closed: closed.length,
    };
  }, [lots, warningDays]);

  const visibleLots = useMemo(() => {
    if (filter === 'closed') {
      return lots.filter((l) => l.status !== 'active');
    }
    const active = lots.filter((l) => l.status === 'active' && l.qty > 0);
    if (filter === 'active') return active;
    if (filter === 'expired') {
      return active.filter((l) => getExpiryHealth(l.expiresAt, warningDays) === 'expired');
    }
    if (filter === 'expiring') {
      return active.filter((l) => getExpiryHealth(l.expiresAt, warningDays) === 'expiring');
    }
    return active.filter((l) => {
      const h = getExpiryHealth(l.expiresAt, warningDays);
      return h === 'expired' || h === 'expiring';
    });
  }, [lots, filter, warningDays]);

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

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              { id: 'attention', label: `Needs Attention (${counts.attention})` },
              { id: 'expired', label: `Expired (${counts.expired})` },
              { id: 'expiring', label: `Expiring ≤${warningDays}d (${counts.expiring})` },
              { id: 'active', label: `All Active (${counts.active})` },
              { id: 'closed', label: `Closed (${counts.closed})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500">
          FEFO queue ordered earliest expiration date first
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {visibleLots.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              {filter === 'attention' || filter === 'expired' || filter === 'expiring'
                ? 'No batches require urgent action'
                : 'No batches in this view'}
            </p>
            <p className="text-xs text-slate-500">
              Active ingredient lots appear here ordered by upcoming expiration date.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Ingredient</th>
                  <th className="py-3 px-4">Lot Code</th>
                  <th className="py-3 px-4">Received</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {visibleLots.map((lot) => {
                  const ing = ingredientMap.get(lot.ingredientId);
                  const expHealth = getExpiryHealth(lot.expiresAt, warningDays);

                  return (
                    <tr key={lot.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => ing && onSelectIngredient(ing)}
                          className="font-semibold text-slate-900 hover:text-amber-800 text-left"
                        >
                          {lot.ingredientName}
                        </button>
                        {lot.supplier && (
                          <p className="text-xs text-slate-500">{lot.supplier}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                        {lot.lotCode}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatShortDate(lot.receivedAt)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs font-medium text-slate-800 whitespace-nowrap">
                        {formatShortDate(lot.expiresAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {lot.status !== 'active' ? (
                          <span className="capitalize text-slate-500 font-medium">
                            {lot.status}
                          </span>
                        ) : expHealth === 'expired' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {formatExpiryCountdown(lot.expiresAt)}
                          </span>
                        ) : expHealth === 'expiring' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {formatExpiryCountdown(lot.expiresAt)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {formatExpiryCountdown(lot.expiresAt)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <span className="font-semibold text-slate-900">
                          {formatQty(lot.qty)}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          / {formatQty(lot.initialQty)} {lot.unit}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {lot.status === 'active' && ing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onLogUsage(ing, lot.id)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              Use
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditLot(ing, lot)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={busyLotId === lot.id}
                              onClick={() => handleDiscard(lot)}
                              className="px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors"
                            >
                              {busyLotId === lot.id ? '...' : 'Discard'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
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
