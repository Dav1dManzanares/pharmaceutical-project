import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { revalidateCartRequest } from '../api/cart.api';
import { getCatalogBranchesRequest } from '../api/catalog.api';
import { getApiErrorMessage } from '../api/http';
import { Rol, type BranchDTO } from '../types';
import { useAuth } from './AuthContext';

const BRANCH_STORAGE_KEY = 'farmacia_selected_branch';

export interface CartRevalidationNotice {
  branchId: string;
  branchName: string;
  totalItems: number;
  adjustedCount: number;
}

interface BranchContextValue {
  selectedBranch: BranchDTO | null;
  setSelectedBranch: (branch: BranchDTO | null) => void;
  branches: BranchDTO[];
  branchesLoading: boolean;
  branchesError: string | null;
  refreshBranches: () => Promise<void>;
  revalidatingCart: boolean;
  cartRevalidationNotice: CartRevalidationNotice | null;
  clearCartRevalidationNotice: () => void;
}

const BranchContext = createContext<BranchContextValue | undefined>(undefined);

const readStoredBranch = (): BranchDTO | null => {
  try {
    const raw = localStorage.getItem(BRANCH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as BranchDTO) : null;
  } catch {
    return null;
  }
};

const persistBranch = (branch: BranchDTO | null): void => {
  if (branch) {
    localStorage.setItem(BRANCH_STORAGE_KEY, JSON.stringify(branch));
  } else {
    localStorage.removeItem(BRANCH_STORAGE_KEY);
  }
};

export const BranchProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const location = useLocation();

  const [selectedBranch, setSelectedBranchState] = useState<BranchDTO | null>(readStoredBranch);
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [branchesLoading, setBranchesLoading] = useState<boolean>(true);
  const [branchesError, setBranchesError] = useState<string | null>(null);
  const [revalidatingCart, setRevalidatingCart] = useState<boolean>(false);
  const [cartRevalidationNotice, setCartRevalidationNotice] =
    useState<CartRevalidationNotice | null>(null);

  const selectedBranchRef = useRef<BranchDTO | null>(selectedBranch);
  selectedBranchRef.current = selectedBranch;
  const revalidationSeqRef = useRef<number>(0);

  const refreshBranches = useCallback(async () => {
    setBranchesLoading(true);
    setBranchesError(null);
    try {
      const list = await getCatalogBranchesRequest();
      setBranches(list);

      const current = selectedBranchRef.current;
      if (current) {
        const freshMatch = list.find((item) => item.id === current.id) ?? null;
        setSelectedBranchState(freshMatch);
        persistBranch(freshMatch);
      }
    } catch (err) {
      setBranchesError(
        getApiErrorMessage(err, 'No se pudieron cargar las sucursales disponibles.'),
      );
    } finally {
      setBranchesLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBranches();
  }, [refreshBranches]);

  useEffect(() => {
    if (!user || user.rol !== Rol.CLIENTE) {
      setCartRevalidationNotice(null);
    }
  }, [user]);

  useEffect(() => {
    if (location.pathname === '/carrito') {
      setCartRevalidationNotice(null);
    }
  }, [location.pathname]);

  const clearCartRevalidationNotice = useCallback(() => {
    setCartRevalidationNotice(null);
  }, []);

  const revalidateForBranch = useCallback(async (branch: BranchDTO) => {
    const seq = ++revalidationSeqRef.current;
    setRevalidatingCart(true);
    try {
      const updatedCart = await revalidateCartRequest(branch.id);
      if (seq !== revalidationSeqRef.current) return;

      if (updatedCart.items.length > 0) {
        const adjustedCount = updatedCart.items.filter(
          (item) =>
            Boolean(item.requiereAjuste) || item.disponible <= 0 || item.cantidad > item.disponible,
        ).length;

        setCartRevalidationNotice({
          branchId: branch.id,
          branchName: branch.nombre,
          totalItems: updatedCart.items.length,
          adjustedCount,
        });
      } else {
        setCartRevalidationNotice(null);
      }
    } catch {
      if (seq === revalidationSeqRef.current) {
        setCartRevalidationNotice(null);
      }
    } finally {
      if (seq === revalidationSeqRef.current) {
        setRevalidatingCart(false);
      }
    }
  }, []);

  const setSelectedBranch = useCallback(
    (branch: BranchDTO | null) => {
      const previousId = selectedBranchRef.current?.id ?? null;
      setSelectedBranchState(branch);
      persistBranch(branch);

      if (!branch) {
        setCartRevalidationNotice(null);
        return;
      }

      if (
        previousId !== branch.id &&
        user?.rol === Rol.CLIENTE &&
        location.pathname !== '/carrito'
      ) {
        void revalidateForBranch(branch);
      }
    },
    [location.pathname, revalidateForBranch, user?.rol],
  );

  return (
    <BranchContext.Provider
      value={{
        selectedBranch,
        setSelectedBranch,
        branches,
        branchesLoading,
        branchesError,
        refreshBranches,
        revalidatingCart,
        cartRevalidationNotice,
        clearCartRevalidationNotice,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
};

export const useBranch = (): BranchContextValue => {
  const ctx = useContext(BranchContext);
  if (!ctx) {
    throw new Error('useBranch debe utilizarse dentro de BranchProvider.');
  }
  return ctx;
};
