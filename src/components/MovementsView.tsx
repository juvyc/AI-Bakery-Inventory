import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Trash2 } from 'lucide-react';
import type { MovementType, StockMovement } from '../types/inventory';
import { formatQty } from '../utils/inventoryUtils';

interface MovementsViewProps {
  movements: StockMovement[];
}

export function MovementsView({ movements }: MovementsViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | MovementType>('all');

  const filtered = useMemo(() => {
    if (typeFilter === 'all') return movements;
    return movements.filter((m) => m.type === typeFilter);
  }, [movements, typeFilter]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              { id: 'all', label: 'All Activity' },
              { id: 'restock', label: 'Restocks' },
              { id: 'usage', label: 'Bake Usage' },
              { id: 'discard', label: 'Discarded' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 font-mono tabular-nums">
          {filtered.length} recorded movement{filtered.length === 1 ? '' : 's'}
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-900">No stock movements yet</p>
            <p className="text-xs text-slate-500">
              Deliveries, bake usage deductions, and waste disposals appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Ingredient</th>
                  <th className="py-3 px-4">Lot Code</th>
                  <th className="py-3 px-4">Note</th>
                  <th className="py-3 px-5 text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((mov) => {
                  const ts = mov.createdAt?.toDate?.();
                  const dateLabel = ts
                    ? ts.toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : 'Just now';

                  return (
                    <tr key={mov.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {dateLabel}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {mov.type === 'restock' && (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                            Restock
                          </span>
                        )}
                        {mov.type === 'usage' && (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                            Bake usage
                          </span>
                        )}
                        {mov.type === 'discard' && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            Discarded
                          </span>
                        )}
                        {mov.type === 'adjustment' && (
                          <span className="font-medium text-slate-600">Adjustment</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {mov.ingredientName}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {mov.lotCode || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-sm truncate">
                        {mov.note || '—'}
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
                          mov.deltaQty >= 0 ? 'text-emerald-700' : 'text-slate-800'
                        }`}
                      >
                        {mov.deltaQty > 0 ? `+${formatQty(mov.deltaQty)}` : formatQty(mov.deltaQty)}{' '}
                        {mov.unit}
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
