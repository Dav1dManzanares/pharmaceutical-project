import axios from 'axios';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpDown,
  ArrowUpNarrowWide,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DollarSign,
  MapPin,
  PackageOpen,
  RefreshCw,
  ShoppingCart,
  Tag,
  X,
} from 'lucide-react';
import { addCartItemRequest, revalidateCartRequest } from '../../api/cart.api';
import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  buildCategoryNameMap,
  findApproximateProductNames,
  findCategoryInTree,
  getCatalogCategoriesRequest,
  getCatalogProductsRequest,
  getEffectiveProductPrice,
  validatePriceRange,
  type CatalogProductItem,
  type CatalogSortOption,
} from '../../api/catalog.api';
import { getApiErrorMessage } from '../../api/http';
import { ProductCard } from '../../components/ProductCard';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import { CondicionVenta, Rol, type CategoryDTO, type ProductCardDTO } from '../../types';

export const CatalogPage = () => {
  const { user } = useAuth();
  const {
    selectedBranch,
    setSelectedBranch,
    branches,
    branchesLoading,
    branchesError,
    refreshBranches,
    revalidatingCart,
    cartRevalidationNotice,
    clearCartRevalidationNotice,
  } = useBranch();

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawSearch = (searchParams.get('search') ?? '').trim();
  const activeSearch =
    rawSearch.length >= SEARCH_MIN_LENGTH && rawSearch.length <= SEARCH_MAX_LENGTH
      ? rawSearch
      : undefined;
  const searchTooShort = rawSearch.length > 0 && rawSearch.length < SEARCH_MIN_LENGTH;
  const searchTooLong = rawSearch.length > SEARCH_MAX_LENGTH;
  const selectedCategoryId = (searchParams.get('categoryId') ?? '').trim();

  const [knownProductNames, setKnownProductNames] = useState<string[]>([]);

  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [minPriceInput, setMinPriceInput] = useState<string>('');
  const [maxPriceInput, setMaxPriceInput] = useState<string>('');
  const [appliedMinPrice, setAppliedMinPrice] = useState<number | undefined>(undefined);
  const [appliedMaxPrice, setAppliedMaxPrice] = useState<number | undefined>(undefined);
  const [priceValidationError, setPriceValidationError] = useState<string | null>(null);
  const [priceSort, setPriceSort] = useState<CatalogSortOption | undefined>(undefined);

  const [rawProducts, setRawProducts] = useState<CatalogProductItem[]>([]);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categoryNames, setCategoryNames] = useState<Map<string, string>>(() => new Map());

  const [addingProductId, setAddingProductId] = useState<string | null>(null);
  const [cartFeedback, setCartFeedback] = useState<{
    ok: boolean;
    text: string;
    showCartLink?: boolean;
  } | null>(null);

  const catalogRequestSeq = useRef<number>(0);
  const cachedBranchNamesRef = useRef<Map<string, string[]>>(new Map());

  useEffect(() => {
    let active = true;
    const loadCategories = async () => {
      setCategoriesLoading(true);
      setCategoriesError(null);
      try {
        const categorias = await getCatalogCategoriesRequest();
        if (!active) return;
        setCategories(categorias);
        setCategoryNames(buildCategoryNameMap(categorias));
      } catch (err) {
        if (!active) return;
        setCategoriesError(
          getApiErrorMessage(err, 'No se pudieron cargar las categorías del catálogo.'),
        );
      } finally {
        if (active) setCategoriesLoading(false);
      }
    };
    void loadCategories();
    return () => {
      active = false;
    };
  }, []);

  const selectedCategoryInfo = useMemo(
    () => findCategoryInTree(categories, selectedCategoryId),
    [categories, selectedCategoryId],
  );

  const selectedCategoryLabel = useMemo(() => {
    if (selectedCategoryInfo) {
      return selectedCategoryInfo.subcategory
        ? `${selectedCategoryInfo.root.nombre} / ${selectedCategoryInfo.subcategory.nombre}`
        : selectedCategoryInfo.root.nombre;
    }
    return selectedCategoryId ? 'Categoría seleccionada' : null;
  }, [selectedCategoryId, selectedCategoryInfo]);

  useEffect(() => {
    const validation = validatePriceRange(minPriceInput, maxPriceInput);
    if (!validation.valid) {
      setPriceValidationError(validation.error);
      return;
    }

    setPriceValidationError(null);
    const timer = window.setTimeout(() => {
      setAppliedMinPrice(validation.minPrice);
      setAppliedMaxPrice(validation.maxPrice);
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [minPriceInput, maxPriceInput]);

  const loadProducts = useCallback(async () => {
    if (!selectedBranch) {
      setRawProducts([]);
      setProductsError(null);
      setLoadingProducts(false);
      return;
    }

    const seq = ++catalogRequestSeq.current;
    setLoadingProducts(true);
    setProductsError(null);

    try {
      const result = await getCatalogProductsRequest({
        branchId: selectedBranch.id,
        onlyAvailable,
        search: activeSearch,
        categoryId: selectedCategoryId || undefined,
        minPrice: appliedMinPrice,
        maxPrice: appliedMaxPrice,
        sort: priceSort,
      });
      if (seq !== catalogRequestSeq.current) return;
      setRawProducts(result.productos);

      if (
        !activeSearch &&
        !selectedCategoryId &&
        !onlyAvailable &&
        appliedMinPrice === undefined &&
        appliedMaxPrice === undefined
      ) {
        const names = result.productos.map((item) => item.nombre);
        cachedBranchNamesRef.current.set(selectedBranch.id, names);
        setKnownProductNames(names);
      } else {
        const cached = cachedBranchNamesRef.current.get(selectedBranch.id);
        if (cached) {
          setKnownProductNames(cached);
        }
      }
    } catch (err) {
      if (seq !== catalogRequestSeq.current) return;
      setProductsError(
        getApiErrorMessage(err, 'No se pudo cargar el catálogo de esta sucursal.'),
      );
    } finally {
      if (seq === catalogRequestSeq.current) {
        setLoadingProducts(false);
      }
    }
  }, [
    activeSearch,
    appliedMaxPrice,
    appliedMinPrice,
    onlyAvailable,
    priceSort,
    selectedBranch,
    selectedCategoryId,
  ]);

  const products = useMemo<ProductCardDTO[]>(() => {
    const mapped = rawProducts.map((item) => ({
      ...item,
      categoriaNombre:
        (item.categoriaId ? categoryNames.get(item.categoriaId) : undefined) ??
        item.categoriaNombre,
    }));

    const hasPromoPrices = mapped.some((item) => item.precioPromocional !== null);
    if (!hasPromoPrices) return mapped;

    const filtered = mapped.filter((item) => {
      const effective = getEffectiveProductPrice(item);
      if (appliedMinPrice !== undefined && effective < appliedMinPrice) return false;
      if (appliedMaxPrice !== undefined && effective > appliedMaxPrice) return false;
      return true;
    });

    if (priceSort === 'price_asc') {
      return [...filtered].sort(
        (a, b) =>
          getEffectiveProductPrice(a) - getEffectiveProductPrice(b) ||
          a.nombre.localeCompare(b.nombre),
      );
    }
    if (priceSort === 'price_desc') {
      return [...filtered].sort(
        (a, b) =>
          getEffectiveProductPrice(b) - getEffectiveProductPrice(a) ||
          a.nombre.localeCompare(b.nombre),
      );
    }
    return filtered;
  }, [appliedMaxPrice, appliedMinPrice, categoryNames, priceSort, rawProducts]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!selectedBranch || !activeSearch || loadingProducts || rawProducts.length > 0) {
      return;
    }
    const cached = cachedBranchNamesRef.current.get(selectedBranch.id);
    if (cached) {
      setKnownProductNames(cached);
      return;
    }

    let active = true;
    const loadBranchNames = async () => {
      try {
        const res = await getCatalogProductsRequest({ branchId: selectedBranch.id });
        if (!active) return;
        const names = res.productos.map((item) => item.nombre);
        cachedBranchNamesRef.current.set(selectedBranch.id, names);
        setKnownProductNames(names);
      } catch {
        // Sin nombres de respaldo si falla la consulta auxiliar
      }
    };
    void loadBranchNames();
    return () => {
      active = false;
    };
  }, [activeSearch, loadingProducts, rawProducts.length, selectedBranch]);

  const approximateMatches = useMemo(() => {
    if (!activeSearch || rawProducts.length > 0) return [];
    return findApproximateProductNames(activeSearch, knownProductNames);
  }, [activeSearch, knownProductNames, rawProducts.length]);

  const handleSelectBranchById = (branchId: string) => {
    if (!branchId) {
      setSelectedBranch(null);
      return;
    }
    const found = branches.find((b) => b.id === branchId) ?? null;
    setSelectedBranch(found);
    setCartFeedback(null);
  };

  const applySearchQuery = (query: string) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('search', query);
    setSearchParams(nextParams);
  };

  const handleClearSearch = () => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextParams.has('search')) {
      nextParams.delete('search');
      setSearchParams(nextParams);
    }
  };

  const handleSelectCategory = (categoryId: string | null) => {
    const nextParams = new URLSearchParams(searchParams);
    if (categoryId) {
      nextParams.set('categoryId', categoryId);
    } else {
      nextParams.delete('categoryId');
    }
    setSearchParams(nextParams);
  };

  const handleClearPriceFilters = () => {
    setMinPriceInput('');
    setMaxPriceInput('');
    setAppliedMinPrice(undefined);
    setAppliedMaxPrice(undefined);
    setPriceValidationError(null);
    setPriceSort(undefined);
  };

  const hasPriceInputsOrSort =
    minPriceInput.trim() !== '' || maxPriceInput.trim() !== '' || priceSort !== undefined;
  const hasAppliedPriceRange =
    appliedMinPrice !== undefined || appliedMaxPrice !== undefined;

  const handleAddToCart = async (product: ProductCardDTO) => {
    if (!selectedBranch) return;

    if (!user) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
      return;
    }

    if (user.rol !== Rol.CLIENTE) {
      setCartFeedback({
        ok: false,
        text: 'Solo las cuentas con rol de cliente pueden agregar medicamentos al carrito.',
      });
      return;
    }

    if (product.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
      setCartFeedback({
        ok: false,
        text: 'Este medicamento requiere receta médica y solo está disponible en farmacia.',
      });
      return;
    }

    if (product.disponible <= 0 || product.estadoStock === 'AGOTADO') {
      setCartFeedback({
        ok: false,
        text: 'Este producto está agotado en la sucursal seleccionada.',
      });
      return;
    }

    setAddingProductId(product.id);
    setCartFeedback(null);

    try {
      await addCartItemRequest({
        branchId: selectedBranch.id,
        productoId: product.id,
        cantidad: 1,
      });
      setCartFeedback({
        ok: true,
        text: `Se agregó "${product.nombre}" al carrito (${selectedBranch.nombre}).`,
        showCartLink: true,
      });
    } catch (err) {
      if (
        axios.isAxiosError(err) &&
        err.response?.status === 409 &&
        typeof err.response.data?.message === 'string' &&
        err.response.data.message.includes('otra sucursal')
      ) {
        try {
          const revalidated = await revalidateCartRequest(selectedBranch.id);
          const adjusted = revalidated.items.filter(
            (item) =>
              Boolean(item.requiereAjuste) ||
              item.disponible <= 0 ||
              item.cantidad > item.disponible,
          );
          if (adjusted.length > 0) {
            setCartFeedback({
              ok: false,
              text: `Tu carrito anterior se revalidó para ${selectedBranch.nombre} y ${adjusted.length} ${adjusted.length === 1 ? 'producto requiere' : 'productos requieren'} ajuste antes de continuar.`,
              showCartLink: true,
            });
            return;
          }

          await addCartItemRequest({
            branchId: selectedBranch.id,
            productoId: product.id,
            cantidad: 1,
          });
          setCartFeedback({
            ok: true,
            text: `Tu carrito se actualizó a ${selectedBranch.nombre} y se agregó "${product.nombre}".`,
            showCartLink: true,
          });
          return;
        } catch (innerErr) {
          setCartFeedback({
            ok: false,
            text: getApiErrorMessage(innerErr, 'No se pudo agregar el producto al carrito.'),
          });
          return;
        }
      }

      setCartFeedback({
        ok: false,
        text: getApiErrorMessage(err, 'No se pudo agregar el producto al carrito.'),
      });
    } finally {
      setAddingProductId(null);
    }
  };

  const stockCounts = useMemo(() => {
    let available = 0;
    let low = 0;
    let out = 0;
    for (const p of products) {
      if (p.estadoStock === 'AGOTADO') out += 1;
      else if (p.estadoStock === 'POCAS_UNIDADES') low += 1;
      else available += 1;
    }
    return { available, low, out };
  }, [products]);

  return (
    <section>
      <div className="section-header" style={{ marginBottom: 16 }}>
        <div>
          <span className="badge badge-lime">Disponibilidad en tiempo real</span>
          <h1 className="section-title" style={{ marginTop: 8 }}>
            Catálogo por sucursal
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: 13 }}>
            Selecciona una sucursal para verificar las existencias actualizadas de cada producto.
          </p>
        </div>

        {selectedBranch && (
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => void loadProducts()}
            disabled={loadingProducts}
          >
            <RefreshCw size={14} />
            <span>{loadingProducts ? 'Actualizando...' : 'Actualizar existencias'}</span>
          </button>
        )}
      </div>

      {/* Barra de selector de sucursal, filtros de disponibilidad, precio y ordenamiento */}
      <div className="catalog-toolbar catalog-toolbar-stacked">
        <div className="catalog-toolbar-row">
          <div className="catalog-branch-control">
            <label htmlFor="catalog-branch-select" className="catalog-control-label">
              <MapPin size={14} />
              <span>Sucursal</span>
            </label>
            <select
              id="catalog-branch-select"
              className="input-control"
              value={selectedBranch?.id ?? ''}
              onChange={(e) => handleSelectBranchById(e.target.value)}
              disabled={branchesLoading}
            >
              <option value="">
                {branchesLoading ? 'Cargando sucursales...' : 'Selecciona una sucursal'}
              </option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.nombre} — {branch.municipio}
                </option>
              ))}
            </select>
          </div>

          <label className="catalog-filter-pill checkbox-label">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
            />
            <span>Solo disponibles</span>
          </label>

          {selectedCategoryLabel && (
            <div className="catalog-search-pill">
              <Tag size={12} />
              <span>
                Categoría: <strong>{selectedCategoryLabel}</strong>
              </span>
              <button
                type="button"
                onClick={() => handleSelectCategory(null)}
                aria-label="Quitar filtro de categoría"
                title="Quitar filtro de categoría"
              >
                <X size={13} />
              </button>
            </div>
          )}

          {activeSearch && (
            <div className="catalog-search-pill">
              <span>
                Búsqueda: <strong>{activeSearch}</strong>
              </span>
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Limpiar búsqueda"
                title="Limpiar búsqueda"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </div>

        <div className="catalog-toolbar-row catalog-price-bar">
          <div className="catalog-price-range">
            <span className="catalog-control-label">
              <DollarSign size={14} />
              <span>Precio</span>
            </span>

            <input
              id="catalog-min-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              className="input-control catalog-price-input"
              placeholder="Mínimo"
              aria-label="Precio mínimo"
              value={minPriceInput}
              onChange={(e) => setMinPriceInput(e.target.value)}
            />

            <span className="catalog-price-sep">a</span>

            <input
              id="catalog-max-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              className="input-control catalog-price-input"
              placeholder="Máximo"
              aria-label="Precio máximo"
              value={maxPriceInput}
              onChange={(e) => setMaxPriceInput(e.target.value)}
            />
          </div>

          <div className="catalog-sort-group" role="group" aria-label="Ordenar por precio">
            <span className="catalog-control-label">
              <ArrowUpDown size={14} />
              <span>Orden</span>
            </span>

            <button
              type="button"
              className={`btn catalog-sort-btn ${priceSort === 'price_asc' ? 'btn-lime' : 'btn-soft'}`}
              onClick={() =>
                setPriceSort((prev) => (prev === 'price_asc' ? undefined : 'price_asc'))
              }
              aria-pressed={priceSort === 'price_asc'}
            >
              <ArrowUpNarrowWide size={14} />
              <span>Menor a Mayor</span>
            </button>

            <button
              type="button"
              className={`btn catalog-sort-btn ${priceSort === 'price_desc' ? 'btn-lime' : 'btn-soft'}`}
              onClick={() =>
                setPriceSort((prev) => (prev === 'price_desc' ? undefined : 'price_desc'))
              }
              aria-pressed={priceSort === 'price_desc'}
            >
              <ArrowDownWideNarrow size={14} />
              <span>Mayor a Menor</span>
            </button>
          </div>

          {hasPriceInputsOrSort && (
            <button
              type="button"
              className="btn btn-ghost catalog-clear-price-btn"
              onClick={handleClearPriceFilters}
            >
              <X size={13} />
              <span>Limpiar precios</span>
            </button>
          )}
        </div>
      </div>

      {priceValidationError && (
        <div className="alert alert-warning" role="alert">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Rango de precios inválido:</strong> {priceValidationError}
          </div>
        </div>
      )}

      {(searchTooShort || searchTooLong) && (
        <div className="alert alert-warning" role="status">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            {searchTooLong
              ? `La búsqueda admite como máximo ${SEARCH_MAX_LENGTH} caracteres.`
              : `Para filtrar el catálogo por búsqueda, ingresa al menos ${SEARCH_MIN_LENGTH} caracteres.`}
          </div>
        </div>
      )}

      {revalidatingCart && (
        <div className="alert" role="status">
          <RefreshCw size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>Revalidando los productos de tu carrito en la sucursal seleccionada...</div>
        </div>
      )}

      {cartRevalidationNotice && (
        <div
          className={`alert ${
            cartRevalidationNotice.adjustedCount > 0 ? 'alert-error' : 'alert-success'
          }`}
          role={cartRevalidationNotice.adjustedCount > 0 ? 'alert' : 'status'}
          style={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            {cartRevalidationNotice.adjustedCount > 0 ? (
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <div>
              {cartRevalidationNotice.adjustedCount > 0 ? (
                <>
                  <strong>Carrito revalidado en {cartRevalidationNotice.branchName}:</strong>{' '}
                  {cartRevalidationNotice.adjustedCount}{' '}
                  {cartRevalidationNotice.adjustedCount === 1
                    ? 'producto requiere'
                    : 'productos requieren'}{' '}
                  ajuste por disponibilidad.{' '}
                  <Link to="/carrito" className="link-accent">
                    Revisar y ajustar carrito →
                  </Link>
                </>
              ) : (
                <>
                  <strong>Carrito revalidado en {cartRevalidationNotice.branchName}:</strong> todos
                  tus productos ({cartRevalidationNotice.totalItems}) siguen disponibles.{' '}
                  <Link to="/carrito" className="link-accent">
                    Ir al carrito →
                  </Link>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={clearCartRevalidationNotice}
            aria-label="Ocultar aviso del carrito"
            style={{
              border: 0,
              background: 'transparent',
              cursor: 'pointer',
              color: 'inherit',
              padding: 4,
              display: 'inline-grid',
              placeItems: 'center',
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {cartFeedback && (
        <div
          className={`alert ${cartFeedback.ok ? 'alert-success' : 'alert-error'}`}
          role="status"
        >
          {cartFeedback.ok ? (
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          ) : (
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          )}
          <div>
            <span>{cartFeedback.text}</span>
            {cartFeedback.showCartLink && (
              <>
                {' '}
                <Link to="/carrito" className="link-accent">
                  <ShoppingCart
                    size={13}
                    style={{ verticalAlign: 'text-bottom', marginRight: 4 }}
                  />
                  Ver mi carrito →
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {branchesError && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span>{branchesError}</span>
            <button type="button" className="btn btn-soft" onClick={() => void refreshBranches()}>
              Reintentar
            </button>
          </div>
        </div>
      )}

      {!selectedBranch ? (
        <div className="card" style={{ marginTop: 8 }}>
          <div style={{ maxWidth: 620 }}>
            <span className="badge badge-yellow">Paso 1 · Elegir sede</span>
            <h2 style={{ fontSize: 22, marginTop: 10 }}>
              Elige una sucursal para consultar el catálogo
            </h2>
            <p style={{ color: 'var(--muted)', margin: '6px 0 18px' }}>
              Cada sede mantiene su propio inventario. Selecciona la farmacia más cercana para ver
              los productos disponibles, pocas unidades o agotados
              {selectedCategoryLabel ? ` en ${selectedCategoryLabel}` : ''}.
            </p>
          </div>

          {branchesLoading ? (
            <p style={{ color: 'var(--muted)', margin: 0 }}>Cargando sucursales activas...</p>
          ) : branches.length === 0 ? (
            <p style={{ color: 'var(--muted)', margin: 0 }}>
              No hay sucursales disponibles en este momento.
            </p>
          ) : (
            <div className="branch-pick-grid">
              {branches.map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  className="branch-pick-card"
                  onClick={() => setSelectedBranch(branch)}
                >
                  <div className="branch-pick-head">
                    <strong>{branch.nombre}</strong>
                    {branch.abierta !== null && branch.abierta !== undefined && (
                      <span className={`badge ${branch.abierta ? 'badge-lime' : 'badge-neutral'}`}>
                        {branch.abierta ? 'Abierta' : 'Cerrada'}
                      </span>
                    )}
                  </div>
                  <div className="branch-pick-meta">
                    <span>
                      {branch.municipio} · {branch.direccion}
                    </span>
                    <span>{branch.horario}</span>
                  </div>
                  <span className="branch-pick-cta">Consultar catálogo →</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="catalog-layout">
          <aside className="catalog-sidebar card" aria-label="Categorías del catálogo">
            <div className="catalog-sidebar-head">
              <span className="catalog-control-label">
                <Tag size={14} />
                <span>Categorías</span>
              </span>
              {selectedCategoryId && (
                <button
                  type="button"
                  className="catalog-sidebar-clear"
                  onClick={() => handleSelectCategory(null)}
                >
                  Ver todas
                </button>
              )}
            </div>

            {categoriesLoading ? (
              <p style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
                Cargando categorías...
              </p>
            ) : categoriesError ? (
              <p style={{ fontSize: 12, color: 'var(--danger-text)', margin: 0 }}>
                {categoriesError}
              </p>
            ) : (
              <nav className="catalog-cat-list" aria-label="Navegación por categorías">
                <button
                  type="button"
                  className={`catalog-cat-btn${!selectedCategoryId ? ' is-active' : ''}`}
                  onClick={() => handleSelectCategory(null)}
                >
                  <span>Todas las categorías</span>
                </button>

                {categories.map((cat) => {
                  const subcategorias = cat.subcategorias ?? [];
                  const hasSubcategories = subcategorias.length > 0;
                  const isRootSelected = selectedCategoryId === cat.id;
                  const isBranchOpen = selectedCategoryInfo?.root.id === cat.id;

                  return (
                    <div key={cat.id} className="catalog-cat-group">
                      <button
                        type="button"
                        className={`catalog-cat-btn${
                          isRootSelected
                            ? ' is-active'
                            : isBranchOpen
                              ? ' is-parent-active'
                              : ''
                        }`}
                        onClick={() => handleSelectCategory(cat.id)}
                        aria-expanded={hasSubcategories ? isBranchOpen : undefined}
                      >
                        <span>{cat.nombre}</span>
                        {hasSubcategories &&
                          (isBranchOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
                      </button>

                      {hasSubcategories && isBranchOpen && (
                        <div className="catalog-subcat-list">
                          <button
                            type="button"
                            className={`catalog-subcat-btn${isRootSelected ? ' is-active' : ''}`}
                            onClick={() => handleSelectCategory(cat.id)}
                          >
                            Todas en {cat.nombre}
                          </button>

                          {subcategorias.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              className={`catalog-subcat-btn${
                                selectedCategoryId === sub.id ? ' is-active' : ''
                              }`}
                              onClick={() => handleSelectCategory(sub.id)}
                            >
                              {sub.nombre}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>
            )}
          </aside>

          <div className="catalog-main">
            {loadingProducts ? (
              <div className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
                <p style={{ color: 'var(--muted)', margin: 0 }}>
                  Consultando existencias en <strong>{selectedBranch.nombre}</strong>...
                </p>
              </div>
            ) : productsError ? (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <span>{productsError}</span>
                  <button type="button" className="btn btn-soft" onClick={() => void loadProducts()}>
                    Reintentar
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="catalog-summary-bar">
                  <div className="catalog-summary-branch">
                    <span className="badge badge-teal">
                      <MapPin size={12} />
                      {selectedBranch.nombre}
                    </span>
                    {selectedBranch.abierta !== null && selectedBranch.abierta !== undefined && (
                      <span
                        className={`badge ${selectedBranch.abierta ? 'badge-lime' : 'badge-neutral'}`}
                      >
                        {selectedBranch.abierta ? 'Abierta' : 'Cerrada'}
                      </span>
                    )}
                    {selectedCategoryLabel && (
                      <span className="badge badge-neutral">
                        <Tag size={11} />
                        {selectedCategoryLabel}
                      </span>
                    )}
                    <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                      {products.length} {products.length === 1 ? 'producto' : 'productos'}
                      {onlyAvailable ? ' con existencias' : ' en catálogo'}
                    </span>
                  </div>

                  <div className="catalog-summary-badges">
                    <span className="badge badge-lime">Disponibles: {stockCounts.available}</span>
                    <span className="badge badge-yellow">Pocas unidades: {stockCounts.low}</span>
                    {!onlyAvailable && (
                      <span className="badge badge-danger">Agotados: {stockCounts.out}</span>
                    )}
                  </div>
                </div>

                {products.length === 0 ? (
                  <div className="placeholder-box">
                    <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
                      <PackageOpen size={18} />
                    </span>
                    <h2>{activeSearch ? 'Sin resultados' : 'Sin productos para mostrar'}</h2>
                    <p>
                      {activeSearch
                        ? `No encontramos medicamentos que coincidan con "${activeSearch}"${selectedCategoryLabel ? ` en "${selectedCategoryLabel}"` : ''} en ${selectedBranch.nombre}. Revisa la ortografía o amplía los filtros.`
                        : hasAppliedPriceRange
                          ? `No hay productos dentro del rango de precio seleccionado en ${selectedBranch.nombre}${selectedCategoryLabel ? ` para "${selectedCategoryLabel}"` : ''}. Prueba ampliar o limpiar el rango de precios.`
                          : selectedCategoryLabel
                            ? `No hay productos disponibles para "${selectedCategoryLabel}" en ${selectedBranch.nombre}${onlyAvailable ? ' con los filtros aplicados' : ''}.`
                            : onlyAvailable
                              ? `No hay productos con existencias disponibles en ${selectedBranch.nombre} con los filtros actuales.`
                              : `No hay productos publicados disponibles para consultar en ${selectedBranch.nombre}.`}
                    </p>
                    {approximateMatches.length > 0 && (
                      <div className="catalog-typo-suggestions">
                        <span>¿Quisiste decir?</span>
                        {approximateMatches.map((suggestedName) => (
                          <button
                            key={suggestedName}
                            type="button"
                            className="badge badge-lime catalog-typo-btn"
                            onClick={() => applySearchQuery(suggestedName)}
                          >
                            {suggestedName}
                          </button>
                        ))}
                      </div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                        marginTop: 18,
                      }}
                    >
                      {hasAppliedPriceRange && (
                        <button
                          type="button"
                          className="btn btn-soft"
                          onClick={handleClearPriceFilters}
                        >
                          Limpiar filtro de precios
                        </button>
                      )}
                      {selectedCategoryId && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => handleSelectCategory(null)}
                        >
                          Ver todas las categorías
                        </button>
                      )}
                      {onlyAvailable && (
                        <button
                          type="button"
                          className="btn btn-lime"
                          onClick={() => setOnlyAvailable(false)}
                        >
                          Mostrar también agotados
                        </button>
                      )}
                      {rawSearch && (
                        <button type="button" className="btn btn-ghost" onClick={handleClearSearch}>
                          Limpiar búsqueda
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid-4">
                    {products.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onAddToCart={(item) => void handleAddToCart(item)}
                        adding={addingProductId === product.id}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
