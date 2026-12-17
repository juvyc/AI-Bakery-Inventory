import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  VALIDATION_LIMITS,
  type Ingredient,
  type IngredientCategory,
  type IngredientLot,
  type IngredientUnit,
  type StorageZone,
  type Workspace,
} from '../types/inventory';
import {
  addDaysIso,
  computeIngredientAggregates,
  generateDocId,
  getTodayIso,
  suggestLotCode,
} from '../utils/inventoryUtils';

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value * 1000) / 1000));
}

function sanitizeLotCode(value: string, fallbackName: string, receivedAt: string): string {
  const cleaned = value.trim().replace(/[^a-zA-Z0-9_.\-/]/g, '').slice(0, VALIDATION_LIMITS.LOT_CODE_MAX_LENGTH);
  if (cleaned.length >= 1) return cleaned;
  return suggestLotCode(fallbackName, receivedAt);
}

export async function ensureWorkspace(uid: string): Promise<Workspace> {
  const path = `workspaces/${uid}`;
  const ref = doc(db, 'workspaces', uid);
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data() as Omit<Workspace, 'id'>;
    return { id: snap.id, ...data };
  }

  const payload = {
    ownerId: uid,
    bakeryName: 'Artisan Hearth Bakery',
    expiryWarningDays: 5,
    seededSample: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return {
      id: uid,
      ownerId: uid,
      bakeryName: payload.bakeryName,
      expiryWarningDays: payload.expiryWarningDays,
      seededSample: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkspaceSettings(
  uid: string,
  bakeryName: string,
  expiryWarningDays: number
): Promise<void> {
  const path = `workspaces/${uid}`;
  const ref = doc(db, 'workspaces', uid);
  try {
    await updateDoc(ref, {
      bakeryName: sanitizeString(bakeryName, VALIDATION_LIMITS.NAME_MAX_LENGTH) || 'Artisan Hearth Bakery',
      expiryWarningDays: Math.round(
        sanitizeNumber(expiryWarningDays, VALIDATION_LIMITS.MIN_WARNING_DAYS, VALIDATION_LIMITS.MAX_WARNING_DAYS)
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface CreateIngredientInput {
  name: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  minThreshold: number;
  costPerUnit: number;
  storageZone: StorageZone;
  supplier: string;
  initialLotQty: number;
  lotCode: string;
  expiresAt: string;
  receivedAt: string;
}

export async function createIngredientWithOptionalLot(
  uid: string,
  input: CreateIngredientInput
): Promise<void> {
  const ingredientId = generateDocId('ing');
  const path = `workspaces/${uid}/ingredients/${ingredientId}`;
  const cleanName = sanitizeString(input.name, VALIDATION_LIMITS.NAME_MAX_LENGTH);
  if (!cleanName) throw new Error('Ingredient name is required.');

  const cleanSupplier = sanitizeString(input.supplier, VALIDATION_LIMITS.SUPPLIER_MAX_LENGTH);
  const cleanMin = sanitizeNumber(input.minThreshold, 0, VALIDATION_LIMITS.MAX_QTY);
  const cleanCost = sanitizeNumber(input.costPerUnit, 0, VALIDATION_LIMITS.MAX_COST);
  const cleanLotQty = sanitizeNumber(input.initialLotQty, 0, VALIDATION_LIMITS.MAX_QTY);

  const hasLot = cleanLotQty > 0 && VALIDATION_LIMITS.ISO_DATE_PATTERN.test(input.expiresAt);
  const receivedAt = VALIDATION_LIMITS.ISO_DATE_PATTERN.test(input.receivedAt)
    ? input.receivedAt
    : getTodayIso();

  try {
    const batch = writeBatch(db);
    const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingredientId);
    batch.set(ingRef, {
      ownerId: uid,
      name: cleanName,
      category: input.category,
      unit: input.unit,
      currentQty: hasLot ? cleanLotQty : 0,
      minThreshold: cleanMin,
      costPerUnit: cleanCost,
      storageZone: input.storageZone,
      supplier: cleanSupplier,
      nearestExpiry: hasLot ? input.expiresAt : '',
      activeLotsCount: hasLot ? 1 : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (hasLot) {
      const lotId = generateDocId('lot');
      const lotCode = sanitizeLotCode(input.lotCode, cleanName, receivedAt);
      const lotRef = doc(db, 'workspaces', uid, 'lots', lotId);
      batch.set(lotRef, {
        ownerId: uid,
        ingredientId,
        ingredientName: cleanName,
        lotCode,
        qty: cleanLotQty,
        initialQty: cleanLotQty,
        unit: input.unit,
        expiresAt: input.expiresAt,
        receivedAt,
        supplier: cleanSupplier,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const movId = generateDocId('mov');
      const movRef = doc(db, 'workspaces', uid, 'movements', movId);
      batch.set(movRef, {
        ownerId: uid,
        ingredientId,
        ingredientName: cleanName,
        lotId,
        lotCode,
        type: 'restock',
        deltaQty: cleanLotQty,
        unit: input.unit,
        note: 'Initial batch received',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface UpdateIngredientInput {
  name: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  minThreshold: number;
  costPerUnit: number;
  storageZone: StorageZone;
  supplier: string;
}

export async function updateIngredientDetails(
  uid: string,
  ingredient: Ingredient,
  input: UpdateIngredientInput,
  activeLots: IngredientLot[]
): Promise<void> {
  const path = `workspaces/${uid}/ingredients/${ingredient.id}`;
  const cleanName = sanitizeString(input.name, VALIDATION_LIMITS.NAME_MAX_LENGTH);
  if (!cleanName) throw new Error('Ingredient name is required.');

  try {
    const batch = writeBatch(db);
    const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingredient.id);
    batch.update(ingRef, {
      name: cleanName,
      category: input.category,
      unit: input.unit,
      minThreshold: sanitizeNumber(input.minThreshold, 0, VALIDATION_LIMITS.MAX_QTY),
      costPerUnit: sanitizeNumber(input.costPerUnit, 0, VALIDATION_LIMITS.MAX_COST),
      storageZone: input.storageZone,
      supplier: sanitizeString(input.supplier, VALIDATION_LIMITS.SUPPLIER_MAX_LENGTH),
      updatedAt: serverTimestamp(),
    });

    if (cleanName !== ingredient.name) {
      for (const lot of activeLots) {
        if (lot.ingredientId === ingredient.id && lot.status === 'active') {
          const lotRef = doc(db, 'workspaces', uid, 'lots', lot.id);
          batch.update(lotRef, {
            ingredientName: cleanName,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface RestockBatchInput {
  qty: number;
  lotCode: string;
  expiresAt: string;
  receivedAt: string;
  supplier: string;
  note: string;
}

export async function restockIngredientLot(
  uid: string,
  ingredient: Ingredient,
  existingLots: IngredientLot[],
  input: RestockBatchInput
): Promise<void> {
  const path = `workspaces/${uid}/lots`;
  const cleanQty = sanitizeNumber(input.qty, 0.001, VALIDATION_LIMITS.MAX_QTY);
  if (cleanQty <= 0) throw new Error('Restock quantity must be greater than zero.');
  if (!VALIDATION_LIMITS.ISO_DATE_PATTERN.test(input.expiresAt)) {
    throw new Error('Expiration date is required.');
  }

  const receivedAt = VALIDATION_LIMITS.ISO_DATE_PATTERN.test(input.receivedAt)
    ? input.receivedAt
    : getTodayIso();
  const lotId = generateDocId('lot');
  const lotCode = sanitizeLotCode(input.lotCode, ingredient.name, receivedAt);
  const cleanSupplier = sanitizeString(
    input.supplier || ingredient.supplier,
    VALIDATION_LIMITS.SUPPLIER_MAX_LENGTH
  );

  const newLotVirtual: IngredientLot = {
    id: lotId,
    ownerId: uid,
    ingredientId: ingredient.id,
    ingredientName: ingredient.name,
    lotCode,
    qty: cleanQty,
    initialQty: cleanQty,
    unit: ingredient.unit,
    expiresAt: input.expiresAt,
    receivedAt,
    supplier: cleanSupplier,
    status: 'active',
  };

  const ingLots = existingLots.filter((l) => l.ingredientId === ingredient.id);
  const aggregates = computeIngredientAggregates([...ingLots, newLotVirtual]);

  try {
    const batch = writeBatch(db);

    const lotRef = doc(db, 'workspaces', uid, 'lots', lotId);
    batch.set(lotRef, {
      ownerId: uid,
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      lotCode,
      qty: cleanQty,
      initialQty: cleanQty,
      unit: ingredient.unit,
      expiresAt: input.expiresAt,
      receivedAt,
      supplier: cleanSupplier,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingredient.id);
    batch.update(ingRef, {
      currentQty: aggregates.currentQty,
      nearestExpiry: aggregates.nearestExpiry,
      activeLotsCount: aggregates.activeLotsCount,
      updatedAt: serverTimestamp(),
    });

    const movId = generateDocId('mov');
    const movRef = doc(db, 'workspaces', uid, 'movements', movId);
    batch.set(movRef, {
      ownerId: uid,
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      lotId,
      lotCode,
      type: 'restock',
      deltaQty: cleanQty,
      unit: ingredient.unit,
      note: sanitizeString(input.note || 'Batch restocked', VALIDATION_LIMITS.NOTE_MAX_LENGTH),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function consumeIngredientFefo(
  uid: string,
  ingredient: Ingredient,
  existingLots: IngredientLot[],
  amount: number,
  note: string,
  specificLotId?: string
): Promise<void> {
  const path = `workspaces/${uid}/ingredients/${ingredient.id}`;
  const cleanAmount = sanitizeNumber(amount, 0.001, VALIDATION_LIMITS.MAX_QTY);
  if (cleanAmount <= 0) throw new Error('Usage amount must be greater than zero.');

  const ingLots = existingLots
    .filter((l) => l.ingredientId === ingredient.id && l.status === 'active' && l.qty > 0)
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));

  if (ingLots.length === 0) {
    throw new Error('No active lots available to deduct from.');
  }

  let orderedCandidates = ingLots;
  if (specificLotId) {
    const selected = ingLots.find((l) => l.id === specificLotId);
    if (!selected) throw new Error('Selected batch is no longer active.');
    orderedCandidates = [selected, ...ingLots.filter((l) => l.id !== specificLotId)];
  }

  const totalAvailable = orderedCandidates.reduce((sum, l) => sum + l.qty, 0);
  if (cleanAmount > totalAvailable + 0.0001) {
    throw new Error(`Requested ${cleanAmount} ${ingredient.unit} exceeds available stock (${totalAvailable} ${ingredient.unit}).`);
  }

  let remaining = cleanAmount;
  const updatedLotsMap = new Map<string, IngredientLot>();
  const deductions: { lot: IngredientLot; deducted: number; newQty: number }[] = [];

  for (const lot of orderedCandidates) {
    if (remaining <= 0.0001) break;
    const take = Math.min(lot.qty, remaining);
    const newQty = sanitizeNumber(Math.max(0, lot.qty - take), 0, VALIDATION_LIMITS.MAX_QTY);
    remaining = sanitizeNumber(Math.max(0, remaining - take), 0, VALIDATION_LIMITS.MAX_QTY);
    const updatedLot: IngredientLot = {
      ...lot,
      qty: newQty,
      status: newQty <= 0 ? 'depleted' : 'active',
    };
    updatedLotsMap.set(lot.id, updatedLot);
    deductions.push({ lot, deducted: take, newQty });
  }

  const nextAllLots = existingLots
    .filter((l) => l.ingredientId === ingredient.id)
    .map((l) => updatedLotsMap.get(l.id) ?? l);
  const aggregates = computeIngredientAggregates(nextAllLots);

  try {
    const batch = writeBatch(db);

    for (const { lot, deducted, newQty } of deductions) {
      const lotRef = doc(db, 'workspaces', uid, 'lots', lot.id);
      batch.update(lotRef, {
        qty: newQty,
        status: newQty <= 0 ? 'depleted' : 'active',
        updatedAt: serverTimestamp(),
      });

      const movId = generateDocId('mov');
      const movRef = doc(db, 'workspaces', uid, 'movements', movId);
      batch.set(movRef, {
        ownerId: uid,
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        lotId: lot.id,
        lotCode: lot.lotCode,
        type: 'usage',
        deltaQty: -sanitizeNumber(deducted, 0, VALIDATION_LIMITS.MAX_QTY),
        unit: ingredient.unit,
        note: sanitizeString(note || 'Bake usage logged (FEFO)', VALIDATION_LIMITS.NOTE_MAX_LENGTH),
        createdAt: serverTimestamp(),
      });
    }

    const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingredient.id);
    batch.update(ingRef, {
      currentQty: aggregates.currentQty,
      nearestExpiry: aggregates.nearestExpiry,
      activeLotsCount: aggregates.activeLotsCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function discardLotBatch(
  uid: string,
  ingredient: Ingredient,
  existingLots: IngredientLot[],
  lot: IngredientLot,
  reason: string
): Promise<void> {
  if (lot.status !== 'active') return;
  const path = `workspaces/${uid}/lots/${lot.id}`;

  const nextAllLots = existingLots
    .filter((l) => l.ingredientId === ingredient.id)
    .map((l) => (l.id === lot.id ? { ...l, qty: 0, status: 'discarded' as const } : l));
  const aggregates = computeIngredientAggregates(nextAllLots);

  try {
    const batch = writeBatch(db);

    const lotRef = doc(db, 'workspaces', uid, 'lots', lot.id);
    batch.update(lotRef, {
      qty: 0,
      status: 'discarded',
      updatedAt: serverTimestamp(),
    });

    const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingredient.id);
    batch.update(ingRef, {
      currentQty: aggregates.currentQty,
      nearestExpiry: aggregates.nearestExpiry,
      activeLotsCount: aggregates.activeLotsCount,
      updatedAt: serverTimestamp(),
    });

    const movId = generateDocId('mov');
    const movRef = doc(db, 'workspaces', uid, 'movements', movId);
    batch.set(movRef, {
      ownerId: uid,
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      lotId: lot.id,
      lotCode: lot.lotCode,
      type: 'discard',
      deltaQty: -sanitizeNumber(lot.qty, 0, VALIDATION_LIMITS.MAX_QTY),
      unit: ingredient.unit,
      note: sanitizeString(reason || 'Expired or spoiled batch discarded', VALIDATION_LIMITS.NOTE_MAX_LENGTH),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateLotMetadata(
  uid: string,
  ingredient: Ingredient,
  existingLots: IngredientLot[],
  lot: IngredientLot,
  lotCode: string,
  expiresAt: string,
  supplier: string
): Promise<void> {
  if (lot.status !== 'active') return;
  if (!VALIDATION_LIMITS.ISO_DATE_PATTERN.test(expiresAt)) {
    throw new Error('Valid YYYY-MM-DD expiration date is required.');
  }
  const cleanCode = sanitizeLotCode(lotCode, ingredient.name, lot.receivedAt);
  const cleanSupplier = sanitizeString(supplier, VALIDATION_LIMITS.SUPPLIER_MAX_LENGTH);
  const path = `workspaces/${uid}/lots/${lot.id}`;

  const nextAllLots = existingLots
    .filter((l) => l.ingredientId === ingredient.id)
    .map((l) => (l.id === lot.id ? { ...l, expiresAt, lotCode: cleanCode, supplier: cleanSupplier } : l));
  const aggregates = computeIngredientAggregates(nextAllLots);

  try {
    const batch = writeBatch(db);
    const lotRef = doc(db, 'workspaces', uid, 'lots', lot.id);
    batch.update(lotRef, {
      lotCode: cleanCode,
      expiresAt,
      supplier: cleanSupplier,
      updatedAt: serverTimestamp(),
    });

    const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingredient.id);
    batch.update(ingRef, {
      currentQty: aggregates.currentQty,
      nearestExpiry: aggregates.nearestExpiry,
      activeLotsCount: aggregates.activeLotsCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteIngredientAndLots(
  uid: string,
  ingredientId: string,
  lotsForIngredient: IngredientLot[]
): Promise<void> {
  const path = `workspaces/${uid}/ingredients/${ingredientId}`;
  try {
    const batch = writeBatch(db);
    const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingredientId);
    batch.delete(ingRef);

    for (const lot of lotsForIngredient) {
      if (lot.ingredientId === ingredientId) {
        batch.delete(doc(db, 'workspaces', uid, 'lots', lot.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleBakeryPantry(uid: string): Promise<void> {
  const path = `workspaces/${uid}`;
  const today = getTodayIso();

  const samples: Array<{
    name: string;
    category: IngredientCategory;
    unit: IngredientUnit;
    minThreshold: number;
    costPerUnit: number;
    storageZone: StorageZone;
    supplier: string;
    lots: Array<{ lotCode: string; qty: number; offsetDays: number; receivedOffset: number }>;
  }> = [
    {
      name: 'Stoneground Bread Flour T65',
      category: 'Flour & Grains',
      unit: 'kg',
      minThreshold: 50,
      costPerUnit: 2.4,
      storageZone: 'Dry Pantry',
      supplier: 'Central Milling Co.',
      lots: [
        { lotCode: 'CMF-2611-A', qty: 45, offsetDays: 42, receivedOffset: -14 },
        { lotCode: 'CMF-2612-B', qty: 75, offsetDays: 78, receivedOffset: -3 },
      ],
    },
    {
      name: 'Cultured European Butter 84%',
      category: 'Fats & Oils',
      unit: 'kg',
      minThreshold: 20,
      costPerUnit: 11.5,
      storageZone: 'Walk-In Cooler',
      supplier: 'Normandy Creamery',
      lots: [
        { lotCode: 'NCB-1208-X', qty: 6.5, offsetDays: 2, receivedOffset: -18 },
        { lotCode: 'NCB-1215-Y', qty: 10, offsetDays: 16, receivedOffset: -2 },
      ],
    },
    {
      name: 'Fresh Cake Yeast',
      category: 'Yeast & Leaveners',
      unit: 'kg',
      minThreshold: 4,
      costPerUnit: 9.8,
      storageZone: 'Walk-In Cooler',
      supplier: 'Lesaffre North America',
      lots: [
        { lotCode: 'LSF-2611-OLD', qty: 1.2, offsetDays: -1, receivedOffset: -22 },
        { lotCode: 'LSF-2612-NEW', qty: 2.3, offsetDays: 9, receivedOffset: -4 },
      ],
    },
    {
      name: 'Organic Heavy Whipping Cream',
      category: 'Dairy & Eggs',
      unit: 'L',
      minThreshold: 12,
      costPerUnit: 5.2,
      storageZone: 'Walk-In Cooler',
      supplier: 'Clover Meadow Dairy',
      lots: [
        { lotCode: 'CMD-1214-CR', qty: 5.5, offsetDays: 3, receivedOffset: -5 },
      ],
    },
    {
      name: 'Pasture-Raised Whole Eggs',
      category: 'Dairy & Eggs',
      unit: 'cases',
      minThreshold: 5,
      costPerUnit: 46.0,
      storageZone: 'Walk-In Cooler',
      supplier: 'Sunridge Farms',
      lots: [
        { lotCode: 'SRF-1210-EG', qty: 2, offsetDays: 4, receivedOffset: -7 },
      ],
    },
    {
      name: 'Valrhona 70% Dark Couverture',
      category: 'Chocolate & Nuts',
      unit: 'kg',
      minThreshold: 10,
      costPerUnit: 24.5,
      storageZone: 'Pastry Prep',
      supplier: 'Gourmet Pantry Imports',
      lots: [
        { lotCode: 'VLR-2609-70', qty: 18, offsetDays: 145, receivedOffset: -30 },
      ],
    },
    {
      name: 'Fine Caster Sugar',
      category: 'Sugars & Sweeteners',
      unit: 'kg',
      minThreshold: 25,
      costPerUnit: 1.85,
      storageZone: 'Dry Pantry',
      supplier: 'Pacific Sugar Co.',
      lots: [
        { lotCode: 'PSC-2610-SG', qty: 14, offsetDays: 310, receivedOffset: -25 },
      ],
    },
    {
      name: 'Roasted California Almond Flour',
      category: 'Chocolate & Nuts',
      unit: 'kg',
      minThreshold: 8,
      costPerUnit: 14.2,
      storageZone: 'Freezer',
      supplier: 'Orchard Valley Nuts',
      lots: [],
    },
  ];

  try {
    const batch = writeBatch(db);
    const wsRef = doc(db, 'workspaces', uid);
    batch.update(wsRef, {
      seededSample: true,
      updatedAt: serverTimestamp(),
    });

    samples.forEach((item, idx) => {
      const ingId = `sample_ing_${idx + 1}`;
      const ingRef = doc(db, 'workspaces', uid, 'ingredients', ingId);

      const lotsVirtual: IngredientLot[] = item.lots.map((lot, lIdx) => {
        const receivedAt = addDaysIso(today, lot.receivedOffset);
        const expiresAt = addDaysIso(today, lot.offsetDays);
        return {
          id: `sample_lot_${idx + 1}_${lIdx + 1}`,
          ownerId: uid,
          ingredientId: ingId,
          ingredientName: item.name,
          lotCode: lot.lotCode,
          qty: lot.qty,
          initialQty: lot.qty,
          unit: item.unit,
          expiresAt,
          receivedAt,
          supplier: item.supplier,
          status: 'active',
        };
      });

      const agg = computeIngredientAggregates(lotsVirtual);

      batch.set(ingRef, {
        ownerId: uid,
        name: item.name,
        category: item.category,
        unit: item.unit,
        currentQty: agg.currentQty,
        minThreshold: item.minThreshold,
        costPerUnit: item.costPerUnit,
        storageZone: item.storageZone,
        supplier: item.supplier,
        nearestExpiry: agg.nearestExpiry,
        activeLotsCount: agg.activeLotsCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      lotsVirtual.forEach((lot) => {
        const lotRef = doc(db, 'workspaces', uid, 'lots', lot.id);
        batch.set(lotRef, {
          ownerId: uid,
          ingredientId: lot.ingredientId,
          ingredientName: lot.ingredientName,
          lotCode: lot.lotCode,
          qty: lot.qty,
          initialQty: lot.initialQty,
          unit: lot.unit,
          expiresAt: lot.expiresAt,
          receivedAt: lot.receivedAt,
          supplier: lot.supplier,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const movRef = doc(db, 'workspaces', uid, 'movements', `sample_mov_${lot.id}`);
        batch.set(movRef, {
          ownerId: uid,
          ingredientId: lot.ingredientId,
          ingredientName: lot.ingredientName,
          lotId: lot.id,
          lotCode: lot.lotCode,
          type: 'restock',
          deltaQty: lot.qty,
          unit: lot.unit,
          note: 'Sample pantry batch loaded',
          createdAt: serverTimestamp(),
        });
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
