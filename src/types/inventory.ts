import type { Timestamp } from 'firebase/firestore';

export const INGREDIENT_CATEGORIES = [
  'Flour & Grains',
  'Dairy & Eggs',
  'Sugars & Sweeteners',
  'Fats & Oils',
  'Yeast & Leaveners',
  'Chocolate & Nuts',
  'Fruit & Botanicals',
  'Packaging',
] as const;

export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number];

export const INGREDIENT_UNITS = [
  'kg',
  'g',
  'L',
  'mL',
  'pcs',
  'bags',
  'cases',
] as const;

export type IngredientUnit = (typeof INGREDIENT_UNITS)[number];

export const STORAGE_ZONES = [
  'Dry Pantry',
  'Walk-In Cooler',
  'Freezer',
  'Pastry Prep',
] as const;

export type StorageZone = (typeof STORAGE_ZONES)[number];

export const LOT_STATUSES = ['active', 'depleted', 'discarded'] as const;
export type LotStatus = (typeof LOT_STATUSES)[number];

export const MOVEMENT_TYPES = ['restock', 'usage', 'discard', 'adjustment'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const VALIDATION_LIMITS = {
  ID_MAX_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  NAME_MAX_LENGTH: 80,
  SUPPLIER_MAX_LENGTH: 80,
  LOT_CODE_MAX_LENGTH: 40,
  LOT_CODE_PATTERN: /^[a-zA-Z0-9_.\-/]+$/,
  ISO_DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  NOTE_MAX_LENGTH: 200,
  MAX_QTY: 1_000_000,
  MAX_COST: 100_000,
  MIN_WARNING_DAYS: 1,
  MAX_WARNING_DAYS: 60,
} as const;

export interface Workspace {
  id: string;
  ownerId: string;
  bakeryName: string;
  expiryWarningDays: number;
  seededSample: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Ingredient {
  id: string;
  ownerId: string;
  name: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  currentQty: number;
  minThreshold: number;
  costPerUnit: number;
  storageZone: StorageZone;
  supplier: string;
  nearestExpiry: string;
  activeLotsCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface IngredientLot {
  id: string;
  ownerId: string;
  ingredientId: string;
  ingredientName: string;
  lotCode: string;
  qty: number;
  initialQty: number;
  unit: IngredientUnit;
  expiresAt: string;
  receivedAt: string;
  supplier: string;
  status: LotStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  ingredientId: string;
  ingredientName: string;
  lotId: string;
  lotCode: string;
  type: MovementType;
  deltaQty: number;
  unit: IngredientUnit;
  note: string;
  createdAt?: Timestamp;
}

export type StockHealth = 'out' | 'critical' | 'low' | 'healthy';
export type ExpiryHealth = 'expired' | 'expiring' | 'fresh' | 'none';
