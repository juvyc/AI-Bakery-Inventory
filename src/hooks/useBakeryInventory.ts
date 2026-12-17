import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../lib/firebase';
import { ensureWorkspace } from '../services/inventoryService';
import type { Ingredient, IngredientLot, StockMovement, Workspace } from '../types/inventory';

export interface BakeryInventoryState {
  authReady: boolean;
  user: User | null;
  authError: string | null;
  workspace: Workspace | null;
  ingredients: Ingredient[];
  lots: IngredientLot[];
  movements: StockMovement[];
  loadingData: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

export function useBakeryInventory(): BakeryInventoryState {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [rawIngredients, setRawIngredients] = useState<Ingredient[]>([]);
  const [rawLots, setRawLots] = useState<IngredientLot[]>([]);
  const [rawMovements, setRawMovements] = useState<StockMovement[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setWorkspace(null);
        setRawIngredients([]);
        setRawLots([]);
        setRawMovements([]);
        setLoadingData(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) return;
    let active = true;
    const unsubs: Array<() => void> = [];
    setLoadingData(true);

    const startSubscriptions = async () => {
      try {
        const ws = await ensureWorkspace(uid);
        if (!active) return;
        setWorkspace(ws);
      } catch (err) {
        if (active) {
          setAuthError(err instanceof Error ? err.message : 'Unable to load workspace.');
          setLoadingData(false);
        }
        return;
      }

      if (!active) return;

      const wsPath = `workspaces/${uid}`;
      unsubs.push(
        onSnapshot(
          doc(db, 'workspaces', uid),
          (snap) => {
            if (snap.exists()) {
              setWorkspace({ id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) });
            }
          },
          (error) => handleFirestoreError(error, OperationType.GET, wsPath)
        )
      );

      const ingPath = `workspaces/${uid}/ingredients`;
      const ingQuery = query(
        collection(db, 'workspaces', uid, 'ingredients'),
        where('ownerId', '==', uid),
        limit(200)
      );
      unsubs.push(
        onSnapshot(
          ingQuery,
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ingredient, 'id'>) }));
            setRawIngredients(list);
            setLoadingData(false);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, ingPath)
        )
      );

      const lotPath = `workspaces/${uid}/lots`;
      const lotQuery = query(
        collection(db, 'workspaces', uid, 'lots'),
        where('ownerId', '==', uid),
        limit(500)
      );
      unsubs.push(
        onSnapshot(
          lotQuery,
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IngredientLot, 'id'>) }));
            setRawLots(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, lotPath)
        )
      );

      const movPath = `workspaces/${uid}/movements`;
      const movQuery = query(
        collection(db, 'workspaces', uid, 'movements'),
        where('ownerId', '==', uid),
        limit(150)
      );
      unsubs.push(
        onSnapshot(
          movQuery,
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) }));
            setRawMovements(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, movPath)
        )
      );
    };

    void startSubscriptions();

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid]);

  const ingredients = useMemo(
    () => [...rawIngredients].sort((a, b) => a.name.localeCompare(b.name)),
    [rawIngredients]
  );

  const lots = useMemo(
    () => [...rawLots].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)),
    [rawLots]
  );

  const movements = useMemo(
    () =>
      [...rawMovements].sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      }),
    [rawMovements]
  );

  const signInWithGoogle = async (): Promise<void> => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Sign-in cancelled or failed.');
    }
  };

  const signOutUser = async (): Promise<void> => {
    setAuthError(null);
    await signOut(auth);
  };

  return {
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
  };
}
