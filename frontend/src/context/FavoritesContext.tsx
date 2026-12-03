import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  toggleFavorite: (productId: string) => Promise<{ ok: boolean; esFavorito?: boolean; error?: string }>;
  refreshFavorites: () => Promise<void>;
}

const FavoritesContext = createContext<FavoritesContextValue | undefined>(undefined);

export const FavoritesProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { selectedBranch, loading: loadingBranches } = useBranch();

  const isClient = Boolean(user && user.rol === Rol.CLIENTE);

  const [favorites, setFavorites] = useState<FavoriteProductItem[]>([]);
  const [branchName, setBranchName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());

  const refreshFavorites = useCallback(async () => {
    if (!isClient) {
      setFavorites([]);
      setBranchName(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await getFavoritesRequest(selectedBranch?.id);
      setFavorites(response.favoritos);
      setBranchName(response.sucursal?.nombre ?? selectedBranch?.nombre ?? null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'No se pudieron cargar tus favoritos.'));
    } finally {
      setLoading(false);
    }
  }, [isClient, selectedBranch?.id, selectedBranch?.nombre]);

  useEffect(() => {
    if (!isClient) {
      setFavorites([]);
      setBranchName(null);
      setError(null);
      setLoading(false);
      return;
    }
    if (loadingBranches) return;
    void refreshFavorites();
  }, [isClient, loadingBranches, refreshFavorites]);

  const favoriteIds = useMemo(() => new Set(favorites.map((item) => item.id)), [favorites]);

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

      if (togglingIds.has(productId)) {
        return { ok: false };
      }

      const currentlyFavorite = favoriteIds.has(productId);
      setTogglingIds((prev) => new Set(prev).add(productId));

      try {
        if (currentlyFavorite) {
          await removeFavoriteRequest(productId);
          setFavorites((prev) => prev.filter((item) => item.id !== productId));
          return { ok: true, esFavorito: false };
        }

        await addFavoriteRequest(productId);
        // Recargamos la lista completa para tener los datos actualizados en Mis Favoritos
        await refreshFavorites();
        return { ok: true, esFavorito: true };
      } catch (err) {
        return {
          ok: false,
          error: getApiErrorMessage(err, 'No se pudo actualizar tus favoritos.'),
        };
      } finally {
        setTogglingIds((prev) => {
          const next = new Set(prev);
          next.delete(productId);
          return next;
        });
      }
    },
    [favoriteIds, isClient, refreshFavorites, togglingIds],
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
