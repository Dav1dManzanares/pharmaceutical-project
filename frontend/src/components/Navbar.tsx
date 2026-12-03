import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Percent,
  RefreshCw,
  Search,
  ShieldPlus,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  getProductSuggestionsRequest,
  validateCatalogSearchQuery,
  type ProductSuggestionDTO,
} from '../api/catalog.api';
import { getApiErrorMessage } from '../api/http';
import { getHomeRouteByRole, useAuth } from '../context/AuthContext';
import { useBranch } from '../context/BranchContext';
import { CondicionVenta, Rol } from '../types';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const {
    selectedBranch,
    setSelectedBranch,
    branches,
    branchesLoading,
    branchesError,
    refreshBranches,
    cartRevalidationNotice,
  } = useBranch();

  const navigate = useNavigate();
  const location = useLocation();

  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchValidationError, setSearchValidationError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<ProductSuggestionDTO[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);

  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const branchMenuRef = useRef<HTMLDivElement>(null);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const suggestionsSeqRef = useRef<number>(0);

  useEffect(() => {
    setMobileMenuOpen(false);
    setBranchMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (location.pathname !== '/catalogo') return;
    const params = new URLSearchParams(location.search);
    const urlSearch = params.get('search') ?? '';
    setSearchTerm(urlSearch);
    setSearchValidationError(null);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (
      !branchMenuOpen &&
      !mobileMenuOpen &&
      !suggestionsOpen &&
      !searchValidationError &&
      !searchFocused
    ) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (branchMenuRef.current && !branchMenuRef.current.contains(target)) {
        setBranchMenuOpen(false);
      }
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(target)) {
        setSuggestionsOpen(false);
        setSearchFocused(false);
        setSearchValidationError(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBranchMenuOpen(false);
        setMobileMenuOpen(false);
        setSuggestionsOpen(false);
        setSearchFocused(false);
        setSearchValidationError(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [branchMenuOpen, mobileMenuOpen, searchFocused, searchValidationError, suggestionsOpen]);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (
      !suggestionsOpen ||
      trimmed.length < SEARCH_MIN_LENGTH ||
      trimmed.length > SEARCH_MAX_LENGTH
    ) {
      suggestionsSeqRef.current += 1;
      setSuggestions([]);
      setLoadingSuggestions(false);
      setSuggestionsError(null);
      return;
    }

    const seq = ++suggestionsSeqRef.current;
    setLoadingSuggestions(true);
    setSuggestionsError(null);

    const timer = window.setTimeout(async () => {
      try {
        const list = await getProductSuggestionsRequest(trimmed);
        if (seq !== suggestionsSeqRef.current) return;
        setSuggestions(list);
      } catch (err) {
        if (seq !== suggestionsSeqRef.current) return;
        setSuggestions([]);
        setSuggestionsError(getApiErrorMessage(err, 'No se pudieron obtener sugerencias.'));
      } finally {
        if (seq === suggestionsSeqRef.current) {
          setLoadingSuggestions(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchTerm, suggestionsOpen]);

  const navigateToCatalogSearch = (query: string | null) => {
    const params =
      location.pathname === '/catalogo'
        ? new URLSearchParams(location.search)
        : new URLSearchParams();

    if (query) {
      params.set('search', query);
    } else {
      params.delete('search');
    }

    const qs = params.toString();
    navigate(qs ? `/catalogo?${qs}` : '/catalogo');
  };

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    const trimmed = value.trim();

    if (trimmed.length > SEARCH_MAX_LENGTH) {
      setSearchValidationError(
        `La búsqueda admite como máximo ${SEARCH_MAX_LENGTH} caracteres.`,
      );
      setSuggestionsOpen(false);
    } else {
      setSearchValidationError(null);
      setSuggestionsOpen(trimmed.length >= SEARCH_MIN_LENGTH);
    }

    if (value === '' && location.pathname === '/catalogo') {
      const currentParams = new URLSearchParams(location.search);
      if (currentParams.has('search')) {
        navigateToCatalogSearch(null);
      }
    }
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();

    if (trimmed.length === 0) {
      setSearchValidationError(null);
      setSuggestionsOpen(false);
      navigateToCatalogSearch(null);
      return;
    }

    const validation = validateCatalogSearchQuery(searchTerm);
    if (!validation.valid) {
      setSearchValidationError(validation.error);
      setSuggestionsOpen(false);
      return;
    }

    setSearchValidationError(null);
    setSuggestionsOpen(false);
    navigateToCatalogSearch(validation.trimmed);
  };

  const handleSelectSuggestion = (suggestion: ProductSuggestionDTO) => {
    setSearchTerm(suggestion.nombre);
    setSearchValidationError(null);
    setSuggestionsOpen(false);
    setSearchFocused(false);
    navigateToCatalogSearch(suggestion.nombre);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    setSearchValidationError(null);
    setSuggestions([]);
    setSuggestionsOpen(false);
    if (location.pathname === '/catalogo') {
      navigateToCatalogSearch(null);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isStaff = user && user.rol !== Rol.CLIENTE;
  const cartAdjustments = cartRevalidationNotice?.adjustedCount ?? 0;
  const trimmedSearch = searchTerm.trim();
  const showShortHint =
    !suggestionsOpen &&
    !searchValidationError &&
    searchFocused &&
    trimmedSearch.length > 0 &&
    trimmedSearch.length < SEARCH_MIN_LENGTH;

  return (
    <header className="store-nav">
      <Link to="/" className="brand-logo">
        <span className="brand-mark-icon">
          <ShieldPlus size={18} strokeWidth={2.5} />
        </span>
        <span>Farmacia La Bendición</span>
      </Link>

      <div className="nav-branch-wrapper" ref={branchMenuRef}>
        <button
          type="button"
          className="nav-branch-btn"
          onClick={() => setBranchMenuOpen((prev) => !prev)}
          aria-expanded={branchMenuOpen}
          aria-haspopup="listbox"
          title="Seleccionar sucursal"
        >
          <MapPin size={16} />
          <span>
            <span className="nav-branch-label">Sucursal</span>
            <span className="nav-branch-value">
              {selectedBranch ? selectedBranch.nombre : 'Elegir sede'}
            </span>
          </span>
          <ChevronDown
            size={14}
            style={{
              transition: 'transform 0.14s ease',
              transform: branchMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            }}
          />
        </button>

        {branchMenuOpen && (
          <div className="nav-branch-dropdown" role="listbox" aria-label="Sucursales disponibles">
            <div className="nav-branch-dropdown-head">
              <span>Selecciona una sucursal</span>
              {branchesError && (
                <button
                  type="button"
                  className="nav-branch-retry"
                  onClick={() => void refreshBranches()}
                >
                  <RefreshCw size={12} />
                  <span>Reintentar</span>
                </button>
              )}
            </div>

            {branchesLoading ? (
              <div className="nav-branch-empty">Cargando sucursales...</div>
            ) : branchesError ? (
              <div className="nav-branch-empty" style={{ color: 'var(--danger-text)' }}>
                {branchesError}
              </div>
            ) : branches.length === 0 ? (
              <div className="nav-branch-empty">No hay sucursales activas disponibles.</div>
            ) : (
              <div className="nav-branch-list">
                {branches.map((branch) => {
                  const isSelected = selectedBranch?.id === branch.id;
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`nav-branch-option${isSelected ? ' is-selected' : ''}`}
                      onClick={() => {
                        setSelectedBranch(branch);
                        setBranchMenuOpen(false);
                      }}
                    >
                      <div className="nav-branch-option-main">
                        <span className="nav-branch-option-title">{branch.nombre}</span>
                        <span className="nav-branch-option-meta">
                          {branch.municipio} · {branch.direccion}
                        </span>
                      </div>

                      <div className="nav-branch-option-side">
                        {branch.abierta !== null && branch.abierta !== undefined && (
                          <span
                            className={`badge ${branch.abierta ? 'badge-lime' : 'badge-neutral'}`}
                            style={{ fontSize: 10, padding: '2px 8px' }}
                          >
                            {branch.abierta ? 'Abierta' : 'Cerrada'}
                          </span>
                        )}
                        {isSelected && <Check size={15} color="var(--forest)" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="nav-branch-dropdown-foot">
              <Link
                to="/sucursales"
                className="link-accent"
                style={{ fontSize: 12 }}
                onClick={() => setBranchMenuOpen(false)}
              >
                Ver ubicaciones y horarios →
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className="nav-search-wrapper" ref={searchWrapperRef}>
        <form className="nav-search" onSubmit={handleSearch} noValidate>
          <button type="submit" className="nav-search-btn" aria-label="Buscar medicamentos">
            <Search size={15} />
          </button>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => {
              setSearchFocused(true);
              if (
                trimmedSearch.length >= SEARCH_MIN_LENGTH &&
                trimmedSearch.length <= SEARCH_MAX_LENGTH
              ) {
                setSuggestionsOpen(true);
              }
            }}
            placeholder="Buscar medicamento o activo..."
            aria-label="Buscar medicamentos o componentes activos"
            aria-autocomplete="list"
            aria-expanded={suggestionsOpen}
            aria-controls="nav-search-suggestions"
            maxLength={120}
          />
          {searchTerm && (
            <button
              type="button"
              className="nav-search-clear"
              onClick={handleClearSearch}
              aria-label="Limpiar búsqueda"
              title="Limpiar búsqueda"
            >
              <X size={13} />
            </button>
          )}
        </form>

        {suggestionsOpen && (
          <div
            id="nav-search-suggestions"
            className="nav-search-dropdown"
            role="listbox"
            aria-label="Sugerencias de medicamentos"
          >
            {loadingSuggestions ? (
              <div className="catalog-suggestion-empty">Buscando sugerencias...</div>
            ) : suggestionsError ? (
              <div className="catalog-suggestion-empty" style={{ color: 'var(--danger-text)' }}>
                {suggestionsError}
              </div>
            ) : suggestions.length === 0 ? (
              <div className="catalog-suggestion-empty">
                Sin sugerencias para &quot;{trimmedSearch}&quot;. Presiona Enter para buscar o
                revisa la ortografía.
              </div>
            ) : (
              suggestions.map((suggestion) => {
                const requiresPrescription =
                  suggestion.condicionVenta === CondicionVenta.REQUIERE_RECETA;
                return (
                  <button
                    key={suggestion.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="catalog-suggestion-item"
                    onClick={() => handleSelectSuggestion(suggestion)}
                  >
                    <div className="catalog-suggestion-main">
                      <strong>{suggestion.nombre}</strong>
                      <span>{suggestion.presentacion}</span>
                    </div>
                    <span
                      className={`badge ${requiresPrescription ? 'badge-peach' : 'badge-neutral'}`}
                      style={{ fontSize: 10, padding: '2px 8px', flexShrink: 0 }}
                    >
                      {requiresPrescription ? 'Venta con Receta' : 'Venta libre'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {(searchValidationError || showShortHint) && (
          <div
            className={`nav-search-hint${searchValidationError ? ' is-error' : ''}`}
            role={searchValidationError ? 'alert' : 'status'}
          >
            {searchValidationError ??
              `Escribe al menos ${SEARCH_MIN_LENGTH} caracteres para ver sugerencias y buscar.`}
          </div>
        )}
      </div>

      <div className="nav-mobile-actions">
        {!isStaff && (
          <NavLink to="/carrito" className="nav-icon-btn" aria-label="Ir al carrito" title="Carrito">
            <ShoppingCart size={18} />
            {cartAdjustments > 0 && (
              <span className="nav-icon-badge" aria-label={`${cartAdjustments} ajustes en carrito`}>
                {cartAdjustments}
              </span>
            )}
          </NavLink>
        )}

        <button
          type="button"
          className="nav-icon-btn"
          onClick={() => {
            setMobileMenuOpen((prev) => !prev);
            setBranchMenuOpen(false);
          }}
          aria-expanded={mobileMenuOpen}
          aria-controls="store-nav-menu"
          aria-label={mobileMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
        >
          {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      <nav
        id="store-nav-menu"
        className={`nav-links${mobileMenuOpen ? ' is-open' : ''}`}
        aria-label="Navegación principal"
      >
        <NavLink to="/catalogo" className="nav-link">
          Catálogo
        </NavLink>

        <NavLink to="/ofertas" className="nav-link nav-link-offers">
          <Percent size={14} />
          <span>Ofertas</span>
        </NavLink>

        {user?.rol === Rol.CLIENTE && (
          <>
            <NavLink to="/favoritos" className="nav-link" title="Mis Favoritos">
              <Heart size={15} />
              <span className="nav-mobile-only-label">Mis favoritos</span>
            </NavLink>
            <NavLink to="/notificaciones" className="nav-link" title="Notificaciones">
              <Bell size={15} />
              <span className="nav-mobile-only-label">Notificaciones</span>
            </NavLink>
            <NavLink to="/pedidos" className="nav-link">
              Mis pedidos
            </NavLink>
          </>
        )}

        {!isStaff && (
          <NavLink to="/carrito" className="nav-link">
            <ShoppingCart size={15} />
            <span>Carrito</span>
            {cartAdjustments > 0 && (
              <span
                className="badge badge-danger"
                style={{ padding: '1px 7px', fontSize: 10 }}
                title="Hay productos en tu carrito que requieren ajuste de cantidad"
              >
                {cartAdjustments}
              </span>
            )}
          </NavLink>
        )}

        {isStaff && (
          <Link to={getHomeRouteByRole(user.rol)} className="btn btn-lime" style={{ padding: '7px 14px' }}>
            <LayoutDashboard size={14} />
            <span>Panel</span>
          </Link>
        )}

        {user ? (
          <div className="nav-user-pill">
            <User size={14} />
            <span>{user.nombre.split(' ')[0]}</span>
            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              style={{
                border: 0,
                background: 'none',
                cursor: 'pointer',
                color: 'var(--forest)',
                display: 'inline-grid',
                placeItems: 'center',
                padding: 2,
              }}
            >
              <LogOut size={14} />
            </button>
          </div>
        ) : (
          <Link to="/login" className="btn nav-login-btn" style={{ padding: '8px 16px' }}>
            <User size={14} />
            <span>Iniciar sesión</span>
          </Link>
        )}
      </nav>
    </header>
  );
};
