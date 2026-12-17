import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpirationWatchView } from './components/ExpirationWatchView';
import { IngredientDetailDrawer } from './components/IngredientDetailDrawer';
import { IngredientsView } from './components/IngredientsView';
import {
  EditLotModal,
  IngredientFormModal,
  RestockModal,
  UsageModal,
  WorkspaceSettingsModal,
} from './components/InventoryModals';
import { LowStockView } from './components/LowStockView';
import { MovementsView } from './components/MovementsView';
import { OverviewView } from './components/OverviewView';
import { SignInView } from './components/SignInView';
import { useBakeryInventory } from './hooks/useBakeryInventory';
import {
  consumeIngredientFefo,
  createIngredientWithOptionalLot,
  deleteIngredientAndLots,
  discardLotBatch,
  restockIngredientLot,
  seedSampleBakeryPantry,
  updateIngredientDetails,
  updateLotMetadata,
  updateWorkspaceSettings,
} from './services/inventoryService';
import type { Ingredient, IngredientLot } from './types/inventory';
import { getExpiryHealth } from './utils/inventoryUtils';

type NavTab = 'overview' | 'ingredients' | 'expirations' | 'low-stock' | 'movements';

const NAV_LABELS: Record<NavTab, string> = {
  overview: 'Overview',
  ingredients: 'Ingredients',
  expirations: 'Expiration Watch',
  'low-stock': 'Low Stock & Reorder',
  movements: 'Activity Log',
};

function BakeryAppShell() {
  const {
    authReady,
    user,
    authError,
    workspace,
    ingredients,
    lots,
    movements,
    loadingData,
    signInWithGoogle,
    signOutUser,
  } = useBakeryInventory();

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal & drawer state
  const [selectedIngredientId, setSelectedIngredientId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);
  const [restockTarget, setRestockTarget] = useState<Ingredient | null>(null);
  const [usageTarget, setUsageTarget] = useState<{
    ingredient: Ingredient;
    lotId?: string;
  } | null>(null);
  const [editLotTarget, setEditLotTarget] = useState<{
    ingredient: Ingredient;
    lot: IngredientLot;
  } | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const warningDays = workspace?.expiryWarningDays ?? 5;
  const bakeryName = workspace?.bakeryName ?? 'Artisan Hearth Bakery';

  const expiryAlertCount = useMemo(() => {
    return lots.filter((l) => {
      if (l.status !== 'active' || l.qty <= 0) return false;
      const h = getExpiryHealth(l.expiresAt, warningDays);
      return h === 'expired' || h === 'expiring';
    }).length;
  }, [lots, warningDays]);

  const lowStockCount = useMemo(() => {
    return ingredients.filter((i) => i.currentQty <= i.minThreshold).length;
  }, [ingredients]);

  const selectedIngredient = useMemo(() => {
    if (!selectedIngredientId) return null;
    return ingredients.find((i) => i.id === selectedIngredientId) ?? null;
  }, [ingredients, selectedIngredientId]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return <SignInView onSignIn={signInWithGoogle} authError={authError} />;
  }

  const uid = user.uid;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
    badgeTone?: 'danger' | 'warn';
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'ingredients', label: 'Ingredients', icon: Package, badgeCount: ingredients.length },
    {
      id: 'expirations',
      label: 'Expiration Watch',
      icon: CalendarClock,
      badgeCount: expiryAlertCount,
      badgeTone: expiryAlertCount > 0 ? 'danger' : undefined,
    },
    {
      id: 'low-stock',
      label: 'Low Stock',
      icon: AlertTriangle,
      badgeCount: lowStockCount,
      badgeTone: lowStockCount > 0 ? 'warn' : undefined,
    },
    { id: 'movements', label: 'Activity Log', icon: ClipboardList },
  ];

  const handleNavClick = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 border-b border-slate-200 flex items-center">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Levain Ledger
          </span>
        </div>

        <div className="px-4 py-4 border-b border-slate-200">
          <p className="text-xs text-slate-500">Bakery Workspace</p>
          <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">{bakeryName}</p>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-50 text-amber-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-amber-800' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                      item.badgeTone === 'danger'
                        ? 'text-red-700'
                        : item.badgeTone === 'warn'
                          ? 'text-amber-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {item.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-1">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap"
          >
            <Settings className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Alert Settings</span>
          </button>

          <div className="pt-2 mt-2 border-t border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Baker'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">Levain Ledger</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-amber-50 text-amber-900' : 'text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span className="text-xs font-mono tabular-nums font-semibold">
                        {item.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowSettings(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 rounded-lg"
              >
                <Settings className="w-4 h-4" />
                <span>Alert Settings</span>
              </button>
              <button
                type="button"
                onClick={signOutUser}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-600 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                {bakeryName}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {NAV_LABELS[activeTab]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Ingredient</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              workspace={workspace}
              ingredients={ingredients}
              lots={lots}
              movements={movements}
              loadingData={loadingData}
              onAddIngredient={() => setShowAddModal(true)}
              onSeedSample={() => seedSampleBakeryPantry(uid)}
              onSelectIngredient={(ing) => setSelectedIngredientId(ing.id)}
              onRestock={(ing) => setRestockTarget(ing)}
              onLogUsage={(ing, lotId) => setUsageTarget({ ingredient: ing, lotId })}
              onDiscardLot={(ing, lot) =>
                discardLotBatch(uid, ing, lots, lot, 'Expired or spoiled batch discarded')
              }
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'ingredients' && (
            <IngredientsView
              ingredients={ingredients}
              warningDays={warningDays}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onAddIngredient={() => setShowAddModal(true)}
              onSelectIngredient={(ing) => setSelectedIngredientId(ing.id)}
              onRestock={(ing) => setRestockTarget(ing)}
              onLogUsage={(ing) => setUsageTarget({ ingredient: ing })}
            />
          )}

          {activeTab === 'expirations' && (
            <ExpirationWatchView
              ingredients={ingredients}
              lots={lots}
              warningDays={warningDays}
              onSelectIngredient={(ing) => setSelectedIngredientId(ing.id)}
              onLogUsage={(ing, lotId) => setUsageTarget({ ingredient: ing, lotId })}
              onEditLot={(ing, lot) => setEditLotTarget({ ingredient: ing, lot })}
              onDiscardLot={(ing, lot) =>
                discardLotBatch(uid, ing, lots, lot, 'Expired or spoiled batch discarded')
              }
            />
          )}

          {activeTab === 'low-stock' && (
            <LowStockView
              ingredients={ingredients}
              bakeryName={bakeryName}
              onSelectIngredient={(ing) => setSelectedIngredientId(ing.id)}
              onRestock={(ing) => setRestockTarget(ing)}
            />
          )}

          {activeTab === 'movements' && <MovementsView movements={movements} />}
        </main>
      </div>

      {/* Ingredient Detail Slide-Over Drawer */}
      {selectedIngredient && (
        <IngredientDetailDrawer
          ingredient={selectedIngredient}
          lots={lots}
          movements={movements}
          warningDays={warningDays}
          onClose={() => setSelectedIngredientId(null)}
          onEditIngredient={(ing) => setEditingIngredient(ing)}
          onRestock={(ing) => setRestockTarget(ing)}
          onLogUsage={(ing, lotId) => setUsageTarget({ ingredient: ing, lotId })}
          onEditLot={(ing, lot) => setEditLotTarget({ ingredient: ing, lot })}
          onDiscardLot={(ing, lot) =>
            discardLotBatch(uid, ing, lots, lot, 'Expired or spoiled batch discarded')
          }
          onDeleteIngredient={(ing) => deleteIngredientAndLots(uid, ing.id, lots)}
        />
      )}

      {/* Modals */}
      {(showAddModal || editingIngredient) && (
        <IngredientFormModal
          ingredient={editingIngredient}
          onClose={() => {
            setShowAddModal(false);
            setEditingIngredient(null);
          }}
          onCreate={(input) => createIngredientWithOptionalLot(uid, input)}
          onUpdate={(ing, input) => updateIngredientDetails(uid, ing, input, lots)}
        />
      )}

      {restockTarget && (
        <RestockModal
          ingredient={restockTarget}
          onClose={() => setRestockTarget(null)}
          onRestock={(ing, input) => restockIngredientLot(uid, ing, lots, input)}
        />
      )}

      {usageTarget && (
        <UsageModal
          ingredient={usageTarget.ingredient}
          activeLots={lots}
          initialLotId={usageTarget.lotId}
          onClose={() => setUsageTarget(null)}
          onConsume={(ing, amount, note, specificLotId) =>
            consumeIngredientFefo(uid, ing, lots, amount, note, specificLotId)
          }
        />
      )}

      {editLotTarget && (
        <EditLotModal
          lot={editLotTarget.lot}
          ingredient={editLotTarget.ingredient}
          onClose={() => setEditLotTarget(null)}
          onSave={(ing, lot, lotCode, expiresAt, supplier) =>
            updateLotMetadata(uid, ing, lots, lot, lotCode, expiresAt, supplier)
          }
        />
      )}

      {showSettings && workspace && (
        <WorkspaceSettingsModal
          workspace={workspace}
          onClose={() => setShowSettings(false)}
          onSave={(name, days) => updateWorkspaceSettings(uid, name, days)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BakeryAppShell />
    </ErrorBoundary>
  );
}
