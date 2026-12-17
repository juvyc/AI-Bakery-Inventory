import { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
} from 'lucide-react';
import type { Ingredient } from '../types/inventory';
import {
  exportReorderCsv,
  formatCurrency,
  formatQty,
  getStockHealth,
} from '../utils/inventoryUtils';

interface LowStockViewProps {
  ingredients: Ingredient[];
  bakeryName: string;
  onSelectIngredient: (ingredient: Ingredient) => void;
  onRestock: (ingredient: Ingredient) => void;
}

export function LowStockView({
  ingredients,
  bakeryName,
  onSelectIngredient,
  onRestock,
}: LowStockViewProps) {
  const lowItems = useMemo(() => {
    return ingredients
      .filter((item) => item.currentQty <= item.minThreshold)
      .sort((a, b) => {
        const ra = a.minThreshold > 0 ? a.currentQty / a.minThreshold : 1;
        const rb = b.minThreshold > 0 ? b.currentQty / b.minThreshold : 1;
        return ra - rb;
      });
  }, [ingredients]);

  const totalEstimatedOrderCost = useMemo(() => {
    return lowItems.reduce((sum, item) => {
      const target = Math.max(item.minThreshold * 2, item.minThreshold + 1);
      const suggestedQty = Math.max(0, target - item.currentQty);
      return sum + suggestedQty * item.costPerUnit;
    }, 0);
  }, [lowItems]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="font-semibold text-slate-900">
            {lowItems.length} item{lowItems.length === 1 ? '' : 's'} at or below par
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-slate-600">
            Estimated replenishment cost:{' '}
            <strong className="font-mono tabular-nums text-slate-900">
              {formatCurrency(totalEstimatedOrderCost)}
            </strong>
          </span>
        </div>

        <button
          type="button"
          disabled={lowItems.length === 0}
          onClick={() => exportReorderCsv(ingredients, bakeryName)}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download CSV
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {lowItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">No supplies running low</p>
            <p className="text-xs text-slate-500">
              Every ingredient in your pantry is currently above its minimum par threshold.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Ingredient</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4 text-right">Par Level</th>
                  <th className="py-3 px-4 text-right">Suggested Order</th>
                  <th className="py-3 px-4 text-right">Est. Cost</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {lowItems.map((item) => {
                  const status = getStockHealth(item.currentQty, item.minThreshold);
                  const target = Math.max(item.minThreshold * 2, item.minThreshold + 1);
                  const suggestedQty = Math.max(0, Math.round((target - item.currentQty) * 100) / 100);
                  const estCost = suggestedQty * item.costPerUnit;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          onClick={() => onSelectIngredient(item)}
                          className="font-semibold text-slate-900 hover:text-amber-800 text-left"
                        >
                          {item.name}
                        </button>
                        <p className="text-xs text-slate-500">
                          {item.category} · {item.storageZone}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {item.supplier || 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {status === 'out' && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            Out of stock
                          </span>
                        )}
                        {status === 'critical' && (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            Critical low
                          </span>
                        )}
                        {status === 'low' && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Below par
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {formatQty(item.currentQty)} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatQty(item.minThreshold)} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-amber-900 whitespace-nowrap">
                        +{formatQty(suggestedQty)} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatCurrency(estCost)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onRestock(item)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-md transition-colors"
                        >
                          Receive Batch
                        </button>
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
