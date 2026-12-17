import {
  VALIDATION_LIMITS,
  type ExpiryHealth,
  type Ingredient,
  type IngredientLot,
  type StockHealth,
} from '../types/inventory';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function daysUntilDate(targetIso: string, todayIso: string = getTodayIso()): number {
  if (!VALIDATION_LIMITS.ISO_DATE_PATTERN.test(targetIso)) return 9999;
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [cy, cm, cd] = todayIso.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const currentUtc = Date.UTC(cy, cm - 1, cd);
  return Math.round((targetUtc - currentUtc) / (1000 * 60 * 60 * 24));
}

export function formatShortDate(iso: string): string {
  if (!VALIDATION_LIMITS.ISO_DATE_PATTERN.test(iso)) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getExpiryHealth(
  isoDate: string,
  warningDays: number,
  todayIso: string = getTodayIso()
): ExpiryHealth {
  if (!isoDate || !VALIDATION_LIMITS.ISO_DATE_PATTERN.test(isoDate)) return 'none';
  const delta = daysUntilDate(isoDate, todayIso);
  if (delta < 0) return 'expired';
  if (delta <= warningDays) return 'expiring';
  return 'fresh';
}

export function formatExpiryCountdown(isoDate: string, todayIso: string = getTodayIso()): string {
  if (!isoDate || !VALIDATION_LIMITS.ISO_DATE_PATTERN.test(isoDate)) return 'No active lots';
  const delta = daysUntilDate(isoDate, todayIso);
  if (delta < -1) return `Expired ${Math.abs(delta)}d ago`;
  if (delta === -1) return 'Expired yesterday';
  if (delta === 0) return 'Expires today';
  if (delta === 1) return 'Expires tomorrow';
  return `${delta}d remaining`;
}

export function getStockHealth(currentQty: number, minThreshold: number): StockHealth {
  if (currentQty <= 0) return 'out';
  if (minThreshold <= 0) return 'healthy';
  if (currentQty <= minThreshold * 0.5) return 'critical';
  if (currentQty <= minThreshold) return 'low';
  return 'healthy';
}

export function formatQty(qty: number): string {
  if (!Number.isFinite(qty)) return '0';
  const rounded = Math.round(qty * 100) / 100;
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 1,
    maximumFractionDigits: 2,
  });
}

export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) return '$0.00';
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function sanitizeId(input: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, VALIDATION_LIMITS.ID_MAX_LENGTH);
  return cleaned || `id_${Date.now()}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

export function suggestLotCode(ingredientName: string, receivedIso: string): string {
  const prefix =
    ingredientName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3) || 'LOT';
  const datePart = receivedIso.replace(/-/g, '').slice(2, 8);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 4);
  return `${prefix}-${datePart}-${rand}`.slice(0, VALIDATION_LIMITS.LOT_CODE_MAX_LENGTH);
}

export function computeIngredientAggregates(lots: IngredientLot[]): {
  currentQty: number;
  nearestExpiry: string;
  activeLotsCount: number;
} {
  const activeLots = lots.filter((l) => l.status === 'active' && l.qty > 0);
  const totalQty = activeLots.reduce((sum, lot) => sum + lot.qty, 0);
  const sortedDates = activeLots
    .map((l) => l.expiresAt)
    .filter((d) => VALIDATION_LIMITS.ISO_DATE_PATTERN.test(d))
    .sort();
  return {
    currentQty: Math.round(totalQty * 1000) / 1000,
    nearestExpiry: sortedDates[0] ?? '',
    activeLotsCount: activeLots.length,
  };
}

export function exportReorderCsv(
  ingredients: Ingredient[],
  bakeryName: string
): void {
  const lowItems = ingredients.filter((item) => item.currentQty <= item.minThreshold);
  const rows = [
    ['Ingredient', 'Category', 'Storage Zone', 'On Hand', 'Par Level', 'Suggested Order', 'Unit', 'Est. Unit Cost', 'Supplier', 'Nearest Expiry'],
    ...lowItems.map((item) => {
      const targetQty = Math.max(item.minThreshold * 2, item.minThreshold + 1);
      const suggested = Math.max(0, Math.round((targetQty - item.currentQty) * 100) / 100);
      return [
        item.name,
        item.category,
        item.storageZone,
        String(formatQty(item.currentQty)),
        String(formatQty(item.minThreshold)),
        String(formatQty(suggested)),
        item.unit,
        String(item.costPerUnit.toFixed(2)),
        item.supplier || 'Unassigned',
        item.nearestExpiry || 'None',
      ];
    }),
  ];

  const csvContent = rows
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = bakeryName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'bakery';
  link.href = url;
  link.download = `${safeName}-reorder-list-${getTodayIso()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
