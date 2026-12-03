import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  addFavoriteRequest,
  type FavoriteProductItem,
  getFavoritesRequest,
  removeFavoriteRequest,
} from '../api/catalog.api';
import { getApiErrorMessage } from '../api/http';
import { Rol } from '../types';
import { useAuth } from './AuthContext';
import { useBranch } from './BranchContext';

interface FavoritesContextValue {
  favorites: FavoriteProductItem[];
  favoriteIds: Set<string>;
  loading: boolean;
  error: string | null;
  branchName: string | null;
  isFavorite: (productId: string) => boolean;
  isToggling: (productId: string) => boolean;
  toggleFavorite: (
    productId: string,
  ) => Promise<{ ok: boolean; esFavorito?: boolean; error?: string }>;
  refreshFavorites: (options?: { silent?: boolean }) => Promise<void>;
}

const FavoritesContext = createContext<FavoritesContextValue | undefined>(undefined);

export const FavoritesProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { selectedBranch, branchesLoading: loadingBranches } = useBranch();

  const isClient = Boolean(user && user.rol === Rol.CLIENTE);

  const [favorites, setFavorites] = useState<FavoriteProductItem[]>([]);
  const [branchName, setBranchName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());

  const requestSeqRef = useRef<number>(0);
  const togglingIdsRef = useRef<Set<string>>(new Set());
  const favoriteIdsRef = useRef<Set<string>>(new Set());

  const favoriteIds = useMemo(() => {
    const ids = new Set(favorites.map((item) => item.id));
    favoriteIdsRef.current = ids;
    return ids;
  }, [favorites]);

  const refreshFavorites = useCallback(
    async (options?: { silent?: boolean }) => {
      const seq = ++requestSeqRef.current;

      if (!isClient) {
        setFavorites([]);
        setBranchName(null);
        setError(null);
        setLoading(false);
        return;
      }

      if (!options?.silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const response = await getFavoritesRequest(selectedBranch?.id);
        if (seq !== requestSeqRef.current) return;
        setFavorites(response.favoritos);
        setBranchName(response.sucursal?.nombre ?? selectedBranch?.nombre ?? null);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(getApiErrorMessage(err, 'No se pudieron cargar tus favoritos.'));
      } finally {
        if (seq === requestSeqRef.current && !options?.silent) {
          setLoading(false);
        }
      }
    },
    [isClient, selectedBranch?.id, selectedBranch?.nombre],
  );

  useEffect(() => {
    if (!isClient) {
      requestSeqRef.current += 1;
      togglingIdsRef.current.clear();
      setTogglingIds(new Set());
      setFavorites([]);
      setBranchName(null);
      setError(null);
      setLoading(false);
      return;
    }
    if (loadingBranches) return;
    void refreshFavorites();
  }, [isClient, loadingBranches, refreshFavorites]);

  const isFavorite = useCallback(
    (productId: string) => favoriteIds.has(productId),
    [favoriteIds],
  );

  const isToggling = useCallback(
    (productId: string) => togglingIds.has(productId),
    [togglingIds],
  );

  const toggleFavorite = useCallback(
    async (
      productId: string,
    ): Promise<{ ok: boolean; esFavorito?: boolean; error?: string }> => {
      if (!isClient) {
        return {
          ok: false,
          error: 'Inicia sesión con tu cuenta de cliente para guardar favoritos.',
        };
      }

      if (togglingIdsRef.current.has(productId)) {
        return { ok: false };
      }

      const currentlyFavorite = favoriteIdsRef.current.has(productId);
      togglingIdsRef.current.add(productId);
      setTogglingIds(new Set(togglingIdsRef.current));

      try {
        if (currentlyFavorite) {
          await removeFavoriteRequest(productId);
          // Invalida cualquier GET previo en vuelo para que no resucite el favorito recién quitado
          requestSeqRef.current += 1;
          setFavorites((prev) => prev.filter((item) => item.id !== productId));
          return { ok: true, esFavorito: false };
        }

        await addFavoriteRequest(productId);
        await refreshFavorites({ silent: true });
        return { ok: true, esFavorito: true };
      } catch (err) {
        return {
          ok: false,
          error: getApiErrorMessage(err, 'No se pudo actualizar tus favoritos.'),
        };
      } finally {
        togglingIdsRef.current.delete(productId);
        setTogglingIds(new Set(togglingIdsRef.current));
      }
    },
    [isClient, refreshFavorites],
  );

  const value = useMemo<FavoritesContextValue>(
    () => ({
      favorites,
      favoriteIds,
      loading,
      error,
      branchName,
      isFavorite,
      isToggling,
      toggleFavorite,
      refreshFavorites,
    }),
    [
      favorites,
      favoriteIds,
      loading,
      error,
      branchName,
      isFavorite,
      isToggling,
      toggleFavorite,
      refreshFavorites,
    ],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useFavorites = (): FavoritesContextValue => {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites debe usarse dentro de FavoritesProvider.');
  }
  return ctx;
};
