import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_UNITS,
  STORAGE_ZONES,
  VALIDATION_LIMITS,
  type Ingredient,
  type IngredientCategory,
  type IngredientLot,
  type IngredientUnit,
  type StorageZone,
  type Workspace,
} from '../types/inventory';
import { addDaysIso, formatQty, getTodayIso, suggestLotCode } from '../utils/inventoryUtils';
import type {
  CreateIngredientInput,
  RestockBatchInput,
  UpdateIngredientInput,
} from '../services/inventoryService';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, subtitle, onClose, children }: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

interface IngredientFormModalProps {
  ingredient?: Ingredient | null;
  onClose: () => void;
  onCreate: (input: CreateIngredientInput) => Promise<void>;
  onUpdate: (ingredient: Ingredient, input: UpdateIngredientInput) => Promise<void>;
}

export function IngredientFormModal({
  ingredient,
  onClose,
  onCreate,
  onUpdate,
}: IngredientFormModalProps) {
  const isEditing = Boolean(ingredient);
  const today = getTodayIso();

  const [name, setName] = useState(ingredient?.name ?? '');
  const [category, setCategory] = useState<IngredientCategory>(
    ingredient?.category ?? 'Flour & Grains'
  );
  const [unit, setUnit] = useState<IngredientUnit>(ingredient?.unit ?? 'kg');
  const [storageZone, setStorageZone] = useState<StorageZone>(
    ingredient?.storageZone ?? 'Dry Pantry'
  );
  const [minThreshold, setMinThreshold] = useState(
    ingredient ? String(ingredient.minThreshold) : '10'
  );
  const [costPerUnit, setCostPerUnit] = useState(
    ingredient ? String(ingredient.costPerUnit) : '0'
  );
  const [supplier, setSupplier] = useState(ingredient?.supplier ?? '');

  // Optional initial batch when creating
  const [includeInitialLot, setIncludeInitialLot] = useState(!isEditing);
  const [initialLotQty, setInitialLotQty] = useState('25');
  const [lotCode, setLotCode] = useState('');
  const [receivedAt, setReceivedAt] = useState(today);
  const [expiresAt, setExpiresAt] = useState(addDaysIso(today, 30));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Ingredient name is required.');
      return;
    }
    const parsedMin = Number(minThreshold);
    const parsedCost = Number(costPerUnit);
    if (!Number.isFinite(parsedMin) || parsedMin < 0) {
      setError('Par threshold must be zero or greater.');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setError('Unit cost must be zero or greater.');
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && ingredient) {
        await onUpdate(ingredient, {
          name: trimmedName,
          category,
          unit,
          minThreshold: parsedMin,
          costPerUnit: parsedCost,
          storageZone,
          supplier: supplier.trim(),
        });
      } else {
        const parsedQty = includeInitialLot ? Number(initialLotQty) : 0;
        if (includeInitialLot && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
          setError('Initial batch quantity must be greater than zero.');
          setSubmitting(false);
          return;
        }
        if (includeInitialLot && !VALIDATION_LIMITS.ISO_DATE_PATTERN.test(expiresAt)) {
          setError('Please enter a valid expiration date.');
          setSubmitting(false);
          return;
        }
        await onCreate({
          name: trimmedName,
          category,
          unit,
          minThreshold: parsedMin,
          costPerUnit: parsedCost,
          storageZone,
          supplier: supplier.trim(),
          initialLotQty: includeInitialLot ? parsedQty : 0,
          lotCode: lotCode.trim(),
          expiresAt,
          receivedAt,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save ingredient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={isEditing ? 'Edit Ingredient' : 'Add Bakery Ingredient'}
      subtitle={
        isEditing
          ? 'Update par level, storage zone, and supplier details.'
          : 'Create an ingredient and optionally log its first delivery batch.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="ing-name" className="block text-xs font-medium text-slate-700 mb-1">
            Ingredient Name
          </label>
          <input
            id="ing-name"
            type="text"
            required
            maxLength={VALIDATION_LIMITS.NAME_MAX_LENGTH}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Organic Bread Flour T65"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ing-category" className="block text-xs font-medium text-slate-700 mb-1">
              Category
            </label>
            <select
              id="ing-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as IngredientCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            >
              {INGREDIENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ing-zone" className="block text-xs font-medium text-slate-700 mb-1">
              Storage Zone
            </label>
            <select
              id="ing-zone"
              value={storageZone}
              onChange={(e) => setStorageZone(e.target.value as StorageZone)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            >
              {STORAGE_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="ing-unit" className="block text-xs font-medium text-slate-700 mb-1">
              Unit
            </label>
            <select
              id="ing-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as IngredientUnit)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            >
              {INGREDIENT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ing-par" className="block text-xs font-medium text-slate-700 mb-1">
              Low-Stock Par ({unit})
            </label>
            <input
              id="ing-par"
              type="number"
              step="0.01"
              min="0"
              max={VALIDATION_LIMITS.MAX_QTY}
              required
              value={minThreshold}
              onChange={(e) => setMinThreshold(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            />
          </div>
          <div>
            <label htmlFor="ing-cost" className="block text-xs font-medium text-slate-700 mb-1">
              Cost / {unit} ($)
            </label>
            <input
              id="ing-cost"
              type="number"
              step="0.01"
              min="0"
              max={VALIDATION_LIMITS.MAX_COST}
              required
              value={costPerUnit}
              onChange={(e) => setCostPerUnit(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ing-supplier" className="block text-xs font-medium text-slate-700 mb-1">
            Preferred Supplier
          </label>
          <input
            id="ing-supplier"
            type="text"
            maxLength={VALIDATION_LIMITS.SUPPLIER_MAX_LENGTH}
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            placeholder="e.g., Central Milling Co."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        {!isEditing && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeInitialLot}
                onChange={(e) => setIncludeInitialLot(e.target.checked)}
                className="rounded border-slate-300 text-amber-800 focus:ring-amber-800"
              />
              <span>Log initial stock batch &amp; expiration date now</span>
            </label>

            {includeInitialLot && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="init-qty" className="block text-xs font-medium text-slate-700 mb-1">
                      Initial Quantity ({unit})
                    </label>
                    <input
                      id="init-qty"
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={VALIDATION_LIMITS.MAX_QTY}
                      required
                      value={initialLotQty}
                      onChange={(e) => setInitialLotQty(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="init-lot" className="block text-xs font-medium text-slate-700">
                        Lot Code
                      </label>
                      <button
                        type="button"
                        onClick={() => setLotCode(suggestLotCode(name || 'LOT', receivedAt))}
                        className="text-[11px] font-medium text-amber-800 hover:underline"
                      >
                        Auto-fill
                      </button>
                    </div>
                    <input
                      id="init-lot"
                      type="text"
                      maxLength={VALIDATION_LIMITS.LOT_CODE_MAX_LENGTH}
                      value={lotCode}
                      onChange={(e) => setLotCode(e.target.value)}
                      placeholder="Auto-generated if blank"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="init-recv" className="block text-xs font-medium text-slate-700 mb-1">
                      Received Date
                    </label>
                    <input
                      id="init-recv"
                      type="date"
                      value={receivedAt}
                      onChange={(e) => setReceivedAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="init-exp" className="block text-xs font-medium text-slate-700 mb-1">
                      Expiration Date
                    </label>
                    <input
                      id="init-exp"
                      type="date"
                      required
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-800 hover:bg-amber-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Ingredient'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface RestockModalProps {
  ingredient: Ingredient;
  onClose: () => void;
  onRestock: (ingredient: Ingredient, input: RestockBatchInput) => Promise<void>;
}

export function RestockModal({ ingredient, onClose, onRestock }: RestockModalProps) {
  const today = getTodayIso();
  const suggestedOrder = Math.max(
    1,
    Math.ceil(Math.max(ingredient.minThreshold * 2 - ingredient.currentQty, ingredient.minThreshold || 10))
  );

  const [qty, setQty] = useState(String(suggestedOrder));
  const [receivedAt, setReceivedAt] = useState(today);
  const [expiresAt, setExpiresAt] = useState(addDaysIso(today, 21));
  const [lotCode, setLotCode] = useState(suggestLotCode(ingredient.name, today));
  const [supplier, setSupplier] = useState(ingredient.supplier);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedQty = Number(qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (!VALIDATION_LIMITS.ISO_DATE_PATTERN.test(expiresAt)) {
      setError('Expiration date is required.');
      return;
    }
    setSubmitting(true);
    try {
      await onRestock(ingredient, {
        qty: parsedQty,
        lotCode: lotCode.trim(),
        expiresAt,
        receivedAt,
        supplier: supplier.trim(),
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restock batch.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Restock ${ingredient.name}`}
      subtitle={`Current stock: ${formatQty(ingredient.currentQty)} ${ingredient.unit} · Par level: ${formatQty(ingredient.minThreshold)} ${ingredient.unit}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="restock-qty" className="block text-xs font-medium text-slate-700 mb-1">
              Quantity Received ({ingredient.unit})
            </label>
            <input
              id="restock-qty"
              type="number"
              step="0.01"
              min="0.01"
              max={VALIDATION_LIMITS.MAX_QTY}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            />
          </div>
          <div>
            <label htmlFor="restock-code" className="block text-xs font-medium text-slate-700 mb-1">
              Lot / Batch Code
            </label>
            <input
              id="restock-code"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.LOT_CODE_MAX_LENGTH}
              value={lotCode}
              onChange={(e) => setLotCode(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="restock-recv" className="block text-xs font-medium text-slate-700 mb-1">
              Received Date
            </label>
            <input
              id="restock-recv"
              type="date"
              required
              value={receivedAt}
              onChange={(e) => setReceivedAt(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            />
          </div>
          <div>
            <label htmlFor="restock-exp" className="block text-xs font-medium text-slate-700 mb-1">
              Expiration Date
            </label>
            <input
              id="restock-exp"
              type="date"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
            />
          </div>
        </div>

        <div>
          <label htmlFor="restock-sup" className="block text-xs font-medium text-slate-700 mb-1">
            Supplier
          </label>
          <input
            id="restock-sup"
            type="text"
            maxLength={VALIDATION_LIMITS.SUPPLIER_MAX_LENGTH}
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        <div>
          <label htmlFor="restock-note" className="block text-xs font-medium text-slate-700 mb-1">
            Delivery Note (optional)
          </label>
          <input
            id="restock-note"
            type="text"
            maxLength={VALIDATION_LIMITS.NOTE_MAX_LENGTH}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Invoice #4812, cold chain verified"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-800 hover:bg-amber-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Adding Batch...' : 'Receive Batch'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface UsageModalProps {
  ingredient: Ingredient;
  activeLots: IngredientLot[];
  initialLotId?: string;
  onClose: () => void;
  onConsume: (
    ingredient: Ingredient,
    amount: number,
    note: string,
    specificLotId?: string
  ) => Promise<void>;
}

export function UsageModal({
  ingredient,
  activeLots,
  initialLotId,
  onClose,
  onConsume,
}: UsageModalProps) {
  const sortedLots = [...activeLots]
    .filter((l) => l.ingredientId === ingredient.id && l.status === 'active' && l.qty > 0)
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));

  const [selectedLotId, setSelectedLotId] = useState<string>(initialLotId ?? 'auto');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedLot = selectedLotId !== 'auto' ? sortedLots.find((l) => l.id === selectedLotId) : undefined;
  const maxAvailable = selectedLot ? selectedLot.qty : ingredient.currentQty;

  useEffect(() => {
    if (!amount && maxAvailable > 0) {
      const defaultUse = Math.min(maxAvailable, Math.max(1, Math.round(maxAvailable * 0.25 * 10) / 10));
      setAmount(String(defaultUse));
    }
  }, [maxAvailable, amount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Usage quantity must be greater than zero.');
      return;
    }
    if (parsed > ingredient.currentQty + 0.0001) {
      setError(`Only ${formatQty(ingredient.currentQty)} ${ingredient.unit} on hand.`);
      return;
    }
    setSubmitting(true);
    try {
      await onConsume(
        ingredient,
        parsed,
        note.trim() || 'Bake usage logged',
        selectedLotId === 'auto' ? undefined : selectedLotId
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log usage.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Log Usage · ${ingredient.name}`}
      subtitle={`Available stock: ${formatQty(ingredient.currentQty)} ${ingredient.unit} across ${sortedLots.length} active lot${sortedLots.length === 1 ? '' : 's'}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="usage-lot" className="block text-xs font-medium text-slate-700 mb-1">
            Batch Deduction Order
          </label>
          <select
            id="usage-lot"
            value={selectedLotId}
            onChange={(e) => setSelectedLotId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          >
            <option value="auto">Automatic FEFO (Earliest Expiration First)</option>
            {sortedLots.map((lot) => (
              <option key={lot.id} value={lot.id}>
                {lot.lotCode} · {formatQty(lot.qty)} {lot.unit} · Exp {lot.expiresAt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="usage-amt" className="block text-xs font-medium text-slate-700">
              Amount Used ({ingredient.unit})
            </label>
            {selectedLot && (
              <button
                type="button"
                onClick={() => setAmount(String(selectedLot.qty))}
                className="text-[11px] font-medium text-amber-800 hover:underline"
              >
                Use full batch ({formatQty(selectedLot.qty)} {ingredient.unit})
              </button>
            )}
          </div>
          <input
            id="usage-amt"
            type="number"
            step="0.01"
            min="0.01"
            max={ingredient.currentQty}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        <div>
          <label htmlFor="usage-note" className="block text-xs font-medium text-slate-700 mb-1">
            Bake / Production Note
          </label>
          <input
            id="usage-note"
            type="text"
            maxLength={VALIDATION_LIMITS.NOTE_MAX_LENGTH}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Morning country sourdough & croissant dough"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || sortedLots.length === 0}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-800 hover:bg-amber-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Updating...' : 'Deduct Stock'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface EditLotModalProps {
  lot: IngredientLot;
  ingredient: Ingredient;
  onClose: () => void;
  onSave: (
    ingredient: Ingredient,
    lot: IngredientLot,
    lotCode: string,
    expiresAt: string,
    supplier: string
  ) => Promise<void>;
}

export function EditLotModal({ lot, ingredient, onClose, onSave }: EditLotModalProps) {
  const [lotCode, setLotCode] = useState(lot.lotCode);
  const [expiresAt, setExpiresAt] = useState(lot.expiresAt);
  const [supplier, setSupplier] = useState(lot.supplier);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!lotCode.trim()) {
      setError('Lot code is required.');
      return;
    }
    if (!VALIDATION_LIMITS.ISO_DATE_PATTERN.test(expiresAt)) {
      setError('Valid expiration date is required.');
      return;
    }
    setSubmitting(true);
    try {
      await onSave(ingredient, lot, lotCode.trim(), expiresAt, supplier.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update batch.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Edit Batch · ${lot.lotCode}`}
      subtitle={`${ingredient.name} · ${formatQty(lot.qty)} ${lot.unit} remaining`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="edit-lot-code" className="block text-xs font-medium text-slate-700 mb-1">
            Lot Code
          </label>
          <input
            id="edit-lot-code"
            type="text"
            required
            maxLength={VALIDATION_LIMITS.LOT_CODE_MAX_LENGTH}
            value={lotCode}
            onChange={(e) => setLotCode(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>
        <div>
          <label htmlFor="edit-lot-exp" className="block text-xs font-medium text-slate-700 mb-1">
            Expiration Date
          </label>
          <input
            id="edit-lot-exp"
            type="date"
            required
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>
        <div>
          <label htmlFor="edit-lot-sup" className="block text-xs font-medium text-slate-700 mb-1">
            Supplier
          </label>
          <input
            id="edit-lot-sup"
            type="text"
            maxLength={VALIDATION_LIMITS.SUPPLIER_MAX_LENGTH}
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-800 hover:bg-amber-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Saving...' : 'Save Batch'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface WorkspaceSettingsModalProps {
  workspace: Workspace;
  onClose: () => void;
  onSave: (bakeryName: string, expiryWarningDays: number) => Promise<void>;
}

export function WorkspaceSettingsModal({
  workspace,
  onClose,
  onSave,
}: WorkspaceSettingsModalProps) {
  const [bakeryName, setBakeryName] = useState(workspace.bakeryName);
  const [warningDays, setWarningDays] = useState(String(workspace.expiryWarningDays));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = bakeryName.trim();
    const parsedDays = Number(warningDays);
    if (!trimmed) {
      setError('Bakery name is required.');
      return;
    }
    if (
      !Number.isFinite(parsedDays) ||
      parsedDays < VALIDATION_LIMITS.MIN_WARNING_DAYS ||
      parsedDays > VALIDATION_LIMITS.MAX_WARNING_DAYS
    ) {
      setError('Expiry warning window must be between 1 and 60 days.');
      return;
    }
    setSubmitting(true);
    try {
      await onSave(trimmed, Math.round(parsedDays));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Pantry Alert Settings"
      subtitle="Configure your bakery display name and expiration alert lead time."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="ws-name" className="block text-xs font-medium text-slate-700 mb-1">
            Bakery Name
          </label>
          <input
            id="ws-name"
            type="text"
            required
            maxLength={VALIDATION_LIMITS.NAME_MAX_LENGTH}
            value={bakeryName}
            onChange={(e) => setBakeryName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
        </div>

        <div>
          <label htmlFor="ws-days" className="block text-xs font-medium text-slate-700 mb-1">
            Expiration Warning Window (days before expiry)
          </label>
          <input
            id="ws-days"
            type="number"
            min={VALIDATION_LIMITS.MIN_WARNING_DAYS}
            max={VALIDATION_LIMITS.MAX_WARNING_DAYS}
            required
            value={warningDays}
            onChange={(e) => setWarningDays(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-800"
          />
          <p className="text-xs text-slate-500 mt-1">
            Lots expiring within {warningDays || 5} days are flagged as Expiring Soon.
          </p>
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-white bg-amber-800 hover:bg-amber-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
