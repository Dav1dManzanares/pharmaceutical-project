import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileWarning,
  Heart,
  LocateFixed,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import { addCartItemRequest } from '../../api/cart.api';
import {
  getNearestBranchesRequest,
  getRelatedProductsRequest,
  type NearestBranchDTO,
  type RelatedProductItem,
} from '../../api/catalog.api';
import { getApiErrorMessage, http } from '../../api/http';
import { ProductCard } from '../../components/ProductCard';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import { useFavorites } from '../../context/FavoritesContext';
import { CondicionVenta, Rol, type ProductCardDTO, type ProductDetailDTO } from '../../types';

interface ProductDetailApiResponse extends ProductDetailDTO {
  precioVigente?: number;
}

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat('es-SV', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount);

export const ProductDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { isFavorite, isToggling, toggleFavorite } = useFavorites();
  const {
    selectedBranch,
    setSelectedBranch,
    cartRevalidationNotice,
    clearCartRevalidationNotice,
  } = useBranch();

  const [producto, setProducto] = useState<ProductDetailApiResponse | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [cantidad, setCantidad] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [adding, setAdding] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [stockWarning, setStockWarning] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    linkTo?: { to: string; label: string };
  } | null>(null);

  const [otherBranches, setOtherBranches] = useState<NearestBranchDTO[]>([]);
  const [loadingBranches, setLoadingBranches] = useState<boolean>(false);
  const [branchesError, setBranchesError] = useState<string | null>(null);
  const [zoneInput, setZoneInput] = useState<string>('');
  const [activeZone, setActiveZone] = useState<string>('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [geoWarning, setGeoWarning] = useState<string | null>(null);

  const [relatedProducts, setRelatedProducts] = useState<RelatedProductItem[]>([]);
  const [loadingRelated, setLoadingRelated] = useState<boolean>(false);
  const [relatedError, setRelatedError] = useState<string | null>(null);
  const [addingRelatedId, setAddingRelatedId] = useState<string | null>(null);
  const [relatedFeedback, setRelatedFeedback] = useState<{
    ok: boolean;
    text: string;
    showCartLink?: boolean;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopiedLink(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [id]);

  const loadNearestBranchesForProduct = useCallback(async () => {
    if (!id) return;
    setLoadingBranches(true);
    setBranchesError(null);
    try {
      const res = await getNearestBranchesRequest({
        productId: id,
        lat: coords?.lat,
        lng: coords?.lng,
        zone: activeZone || undefined,
      });
      setOtherBranches(res.sucursales);
    } catch (err) {
      setBranchesError(
        getApiErrorMessage(err, 'No se pudo consultar la disponibilidad en otras sucursales.'),
      );
    } finally {
      setLoadingBranches(false);
    }
  }, [activeZone, coords, id]);

  useEffect(() => {
    void loadNearestBranchesForProduct();
  }, [loadNearestBranchesForProduct]);

  const handleUseLocationForProduct = () => {
    if (!('geolocation' in navigator)) {
      setGeoWarning('Tu navegador no soporta geolocalización. Usa el campo de zona o municipio.');
      return;
    }
    setLocating(true);
    setGeoWarning(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          lat: Math.round(position.coords.latitude * 100000) / 100000,
          lng: Math.round(position.coords.longitude * 100000) / 100000,
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGeoWarning('No se pudo obtener tu ubicación. Puedes escribir tu zona o municipio.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  const handleProductZoneSubmit = (event: FormEvent) => {
    event.preventDefault();
    setActiveZone(zoneInput.trim());
  };

  const handleClearProductLocation = () => {
    setZoneInput('');
    setActiveZone('');
    setCoords(null);
    setGeoWarning(null);
  };

  const handleSwitchBranch = (branch: NearestBranchDTO) => {
    setSelectedBranch(branch);
    setFeedback({
      ok: true,
      text: `Sucursal cambiada a ${branch.nombre}. Existencias actualizadas.`,
    });
  };

  useEffect(() => {
    let active = true;

    const loadDetail = async () => {
      if (!id) {
        setError('Identificador de producto no válido.');
        setLoading(false);
        return;
      }

      if (!selectedBranch) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setFeedback(null);
      setStockWarning(null);

      try {
        const { data } = await http.get<{ producto: ProductDetailApiResponse }>(
          `/catalog/products/${id}`,
          { params: { branchId: selectedBranch.id } },
        );

        if (!active) return;
        setProducto(data.producto);
        setSelectedImage(data.producto.imagenes?.[0] ?? null);
        setCantidad(1);
      } catch (err) {
        if (!active) return;
        setError(getApiErrorMessage(err, 'No se pudo cargar la información del medicamento.'));
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDetail();
    return () => {
      active = false;
    };
  }, [id, selectedBranch]);

  useEffect(() => {
    let active = true;

    const loadRelated = async () => {
      if (!id || !selectedBranch) {
        setRelatedProducts([]);
        return;
      }
      setLoadingRelated(true);
      setRelatedError(null);
      setRelatedFeedback(null);
      try {
        const res = await getRelatedProductsRequest(id, selectedBranch.id);
        if (!active) return;
        setRelatedProducts(res.relacionados);
      } catch (err) {
        if (!active) return;
        setRelatedError(
          getApiErrorMessage(err, 'No se pudieron cargar los productos relacionados.'),
        );
      } finally {
        if (active) setLoadingRelated(false);
      }
    };

    void loadRelated();
    return () => {
      active = false;
    };
  }, [id, selectedBranch]);

  const handleAddRelatedToCart = async (item: ProductCardDTO) => {
    setRelatedFeedback(null);

    if (item.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
      setRelatedFeedback({
        ok: false,
        text: 'Disponible solo en farmacia presentando receta médica.',
      });
      return;
    }

    if (authLoading) return;

    if (!user) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }

    if (user.rol !== Rol.CLIENTE) {
      setRelatedFeedback({
        ok: false,
        text: 'Solo las cuentas de cliente pueden agregar productos al carrito.',
      });
      return;
    }

    if (!selectedBranch) {
      setRelatedFeedback({
        ok: false,
        text: 'Selecciona una sucursal antes de agregar productos al carrito.',
      });
      return;
    }

    setAddingRelatedId(item.id);
    try {
      await addCartItemRequest({
        branchId: selectedBranch.id,
        productoId: item.id,
        cantidad: 1,
      });
      setRelatedFeedback({
        ok: true,
        text: `Se agregó "${item.nombre}" a tu carrito en ${selectedBranch.nombre}.`,
        showCartLink: true,
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'No se pudo agregar el producto alternativo al carrito.');
      setRelatedFeedback({
        ok: false,
        text: msg,
        showCartLink: msg.toLowerCase().includes('carrito') || msg.toLowerCase().includes('sucursal'),
      });
    } finally {
      setAddingRelatedId(null);
    }
  };

  const handleDecrease = () => {
    setStockWarning(null);
    setCantidad((prev) => Math.max(1, prev - 1));
  };

  const handleIncrease = () => {
    if (!producto) return;
    if (cantidad + 1 > producto.disponible) {
      setStockWarning(
        `Solo hay ${producto.disponible} ${producto.disponible === 1 ? 'unidad disponible' : 'unidades disponibles'} en ${selectedBranch?.nombre ?? 'esta sucursal'}.`,
      );
      return;
    }
    setStockWarning(null);
    setCantidad((prev) => prev + 1);
  };

  const handleQuantityInput = (rawValue: string) => {
    if (!producto) return;
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
      setStockWarning(null);
      setCantidad(1);
      return;
    }
    if (parsed > producto.disponible) {
      setCantidad(Math.max(1, producto.disponible));
      setStockWarning(
        `La cantidad máxima disponible en esta sucursal es ${producto.disponible}.`,
      );
      return;
    }
    setStockWarning(null);
    setCantidad(parsed);
  };

  const handleAddToCart = async () => {
    if (!producto || !selectedBranch || authLoading) return;

    if (!user) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }

    if (user.rol !== Rol.CLIENTE) {
      setFeedback({
        ok: false,
        text: 'Solo las cuentas con rol de cliente pueden agregar medicamentos al carrito.',
      });
      return;
    }

    if (producto.condicionVenta === CondicionVenta.REQUIERE_RECETA) {
      setFeedback({
        ok: false,
        text: 'Este medicamento requiere receta médica y no puede agregarse al carrito en línea.',
      });
      return;
    }

    if (producto.disponible <= 0 || cantidad < 1 || cantidad > producto.disponible) {
      setStockWarning('No hay stock suficiente para la cantidad seleccionada.');
      return;
    }

    setAdding(true);
    setFeedback(null);
    setStockWarning(null);

    try {
      await addCartItemRequest({
        branchId: selectedBranch.id,
        productoId: producto.id,
        cantidad,
      });
      setFeedback({
        ok: true,
        text: `Se agregó "${producto.nombre}" (${cantidad} ${cantidad === 1 ? 'unidad' : 'unidades'}) a tu carrito.`,
        linkTo: { to: '/carrito', label: 'Ir a revisar mi carrito →' },
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'No se pudo agregar el medicamento al carrito.');
      setFeedback({
        ok: false,
        text: msg,
        linkTo:
          msg.toLowerCase().includes('carrito') || msg.toLowerCase().includes('sucursal')
            ? { to: '/carrito', label: 'Ir a revisar mi carrito →' }
            : undefined,
      });
    } finally {
      setAdding(false);
    }
  };

  if (!selectedBranch) {
    return (
      <section className="auth-wrapper" style={{ gridTemplateColumns: '1fr', maxWidth: 680 }}>
        <div className="auth-card">
          <span className="badge badge-yellow">Sucursal requerida</span>
          <h2 style={{ marginTop: 12 }}>Selecciona una sucursal</h2>
          <p className="auth-subtitle">
            Para consultar precios, existencias y agregar medicamentos al carrito, primero elige
            tu sucursal de retiro.
          </p>
          <Link to="/sucursales" className="btn">
            <MapPin size={16} />
            <span>Elegir sucursal</span>
          </Link>
        </div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="auth-wrapper" style={{ gridTemplateColumns: '1fr', maxWidth: 960 }}>
        <div className="auth-card">
          <p style={{ color: 'var(--muted)' }}>Cargando ficha técnica del medicamento...</p>
        </div>
      </section>
    );
  }

  if (error || !producto) {
    return (
      <section className="auth-wrapper" style={{ gridTemplateColumns: '1fr', maxWidth: 720 }}>
        <div className="auth-card">
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>{error ?? 'No se encontró el medicamento solicitado.'}</div>
          </div>
          <Link to="/catalogo" className="btn btn-ghost" style={{ marginTop: 12 }}>
            <ArrowLeft size={16} />
            <span>Volver al catálogo</span>
          </Link>
        </div>
      </section>
    );
  }

  const requiereReceta = producto.condicionVenta === CondicionVenta.REQUIERE_RECETA;
  const agotado = producto.disponible <= 0 || producto.estadoStock.toUpperCase() === 'AGOTADO';
  const pocasUnidades =
    !agotado && producto.estadoStock.toUpperCase().replace(/\s+/g, '_') === 'POCAS_UNIDADES';
  const precioFinal =
    producto.precioVigente ?? producto.precioPromocional ?? producto.precioRegular;

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/producto/${producto.id}` : '';
  const shareText = `Mira ${producto.nombre} (${producto.presentacion}) a ${formatCurrency(precioFinal)} en Farmacia La Bendición: ${shareUrl}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
  const emailShareUrl = `mailto:?subject=${encodeURIComponent(`${producto.nombre} — Farmacia La Bendición`)}&body=${encodeURIComponent(shareText)}`;

  const handleCopyProductLink = async () => {
    const copyWithFallback = (): boolean => {
      const tempInput = document.createElement('textarea');
      tempInput.value = shareUrl;
      tempInput.style.position = 'fixed';
      tempInput.style.opacity = '0';
      document.body.appendChild(tempInput);
      tempInput.focus();
      tempInput.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(tempInput);
      return ok;
    };

    try {
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(shareUrl);
        } catch {
          if (!copyWithFallback()) {
            throw new Error('copy-failed');
          }
        }
      } else if (!copyWithFallback()) {
        throw new Error('copy-failed');
      }

      setFeedback(null);
      setCopiedLink(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
      }, 2800);
    } catch {
      setFeedback({
        ok: false,
        text: 'No se pudo copiar el enlace automáticamente. Puedes copiarlo desde la barra de direcciones.',
      });
    }
  };

  return (
    <section style={{ maxWidth: 1080, margin: '0 auto', padding: '24px 16px' }}>
      <div style={{ marginBottom: 16 }}>
        <Link to="/catalogo" className="link-accent" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={15} />
          <span>Volver al catálogo</span>
        </Link>
      </div>

      <div
        className="auth-wrapper"
        style={{
          maxWidth: '100%',
          margin: 0,
          gridTemplateColumns: 'minmax(280px, 1fr) minmax(320px, 1.35fr)',
          alignItems: 'start',
        }}
      >
        <div className="auth-aside" style={{ gap: 18 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="badge badge-yellow">{producto.categoriaNombre}</span>
            <span className="badge">
              {requiereReceta ? 'Requiere receta médica' : 'Venta libre'}
            </span>
          </div>

          <div
            style={{
              background: '#fff',
              borderRadius: 12,
              padding: 20,
              minHeight: 260,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {selectedImage ? (
              <img
                src={selectedImage}
                alt={producto.nombre}
                style={{ maxHeight: 230, maxWidth: '100%', objectFit: 'contain' }}
              />
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--muted)' }}>
                <PackageCheck size={42} style={{ margin: '0 auto 8px' }} />
                <div style={{ fontSize: 13 }}>Sin imagen disponible</div>
              </div>
            )}
          </div>

          {producto.imagenes && producto.imagenes.length > 1 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {producto.imagenes.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(imgUrl)}
                  style={{
                    width: 56,
                    height: 56,
                    padding: 4,
                    borderRadius: 8,
                    background: '#fff',
                    border:
                      selectedImage === imgUrl
                        ? '2px solid currentColor'
                        : '1px solid rgba(255,255,255,0.35)',
                    cursor: 'pointer',
                  }}
                >
                  <img
                    src={imgUrl}
                    alt={`${producto.nombre} vista ${idx + 1}`}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                </button>
              ))}
            </div>
          )}

          <ul className="auth-aside-list">
            <li>
              <span className="icon-circle" style={{ width: 28, height: 28 }}>
                <MapPin size={15} />
              </span>
              <span>
                Sucursal seleccionada: <strong>{selectedBranch.nombre}</strong>
              </span>
            </li>
            <li>
              <span className="icon-circle" style={{ width: 28, height: 28 }}>
                <ShieldCheck size={15} />
              </span>
              <span>Precio final con IVA incluido</span>
            </li>
          </ul>
        </div>

        <div className="auth-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 12,
              marginBottom: 4,
            }}
          >
            <h1 style={{ fontSize: 24, margin: 0 }}>{producto.nombre}</h1>
            {(!user || user.rol === Rol.CLIENTE) && (
              <button
                type="button"
                className="btn btn-soft btn-sm"
                style={{
                  flexShrink: 0,
                  color: isFavorite(producto.id) ? '#dc2626' : 'var(--head)',
                  borderColor: isFavorite(producto.id) ? 'rgba(220, 38, 38, 0.35)' : undefined,
                  background: isFavorite(producto.id) ? '#fff5f5' : undefined,
                }}
                disabled={isToggling(producto.id)}
                onClick={async () => {
                  if (authLoading) return;
                  if (!user) {
                    navigate('/login', { state: { from: location.pathname } });
                    return;
                  }
                  const res = await toggleFavorite(producto.id);
                  if (res.ok) {
                    setFeedback({
                      ok: true,
                      text: res.esFavorito
                        ? 'Producto guardado en "Mis Favoritos".'
                        : 'Producto eliminado de "Mis Favoritos".',
                      linkTo: res.esFavorito
                        ? { to: '/favoritos', label: 'Ver Mis Favoritos →' }
                        : undefined,
                    });
                  } else if (res.error) {
                    setFeedback({ ok: false, text: res.error });
                  }
                }}
                aria-pressed={isFavorite(producto.id)}
                title={
                  !user
                    ? 'Inicia sesión para guardar favoritos'
                    : isFavorite(producto.id)
                      ? 'Quitar de favoritos'
                      : 'Guardar en favoritos'
                }
              >
                <Heart size={15} fill={isFavorite(producto.id) ? 'currentColor' : 'none'} />
                <span>{isFavorite(producto.id) ? 'En favoritos' : 'Favorito'}</span>
              </button>
            )}
          </div>
          <p className="auth-subtitle" style={{ marginBottom: 16 }}>
            {producto.presentacion}
          </p>

          <div
            style={{
              padding: '14px 16px',
              borderRadius: 10,
              background: 'rgba(0, 0, 0, 0.03)',
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 26, fontWeight: 700 }}>{formatCurrency(precioFinal)}</span>
              {producto.precioPromocional !== null && (
                <>
                  <span
                    style={{
                      fontSize: 15,
                      color: 'var(--muted)',
                      textDecoration: 'line-through',
                    }}
                  >
                    {formatCurrency(producto.precioRegular)}
                  </span>
                  {producto.porcentajeDescuento !== null && (
                    <span className="badge badge-yellow">-{producto.porcentajeDescuento}%</span>
                  )}
                </>
              )}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              IVA incluido · Retiro en sucursal {selectedBranch.nombre}
            </div>
          </div>

          <div style={{ marginBottom: 16, fontSize: 14 }}>
            <strong>Disponibilidad: </strong>
            {agotado ? (
              <span style={{ color: '#b91c1c', fontWeight: 600 }}>Agotado en esta sucursal</span>
            ) : pocasUnidades ? (
              <span style={{ color: '#b45309', fontWeight: 600 }}>
                Pocas unidades ({producto.disponible} disponibles)
              </span>
            ) : (
              <span style={{ color: '#15803d', fontWeight: 600 }}>
                Disponible ({producto.disponible} unidades)
              </span>
            )}
          </div>

          {requiereReceta && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
              <FileWarning size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Medicamento sujeto a receta médica.</strong> No está habilitado para
                compra directa en el carrito en línea; preséntate en sucursal con tu receta
                vigente.
              </div>
            </div>
          )}

          {agotado && relatedProducts.some((item) => item.disponible > 0) && (
            <div className="alert alert-warning" role="status" style={{ marginBottom: 16 }}>
              <Sparkles size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ flex: 1 }}>
                <strong>Producto agotado en {selectedBranch.nombre}.</strong> Encontramos{' '}
                {relatedProducts.filter((item) => item.disponible > 0).length}{' '}
                {relatedProducts.filter((item) => item.disponible > 0).length === 1
                  ? 'alternativa similar disponible'
                  : 'alternativas similares disponibles'}{' '}
                en esta misma sucursal.{' '}
                <a
                  href="#productos-relacionados"
                  className="link-accent"
                  style={{ fontWeight: 700 }}
                >
                  Ver sugerencias ↓
                </a>
              </div>
            </div>
          )}

          {stockWarning && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>{stockWarning}</div>
            </div>
          )}

          {feedback && (
            <div
              className={`alert ${feedback.ok ? 'alert-success' : 'alert-error'}`}
              role="status"
              style={{ marginBottom: 16 }}
            >
              {feedback.ok ? (
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              ) : (
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              )}
              <div>
                <div>{feedback.text}</div>
                {feedback.linkTo && (
                  <div style={{ marginTop: 8 }}>
                    <Link to={feedback.linkTo.to} className="link-accent">
                      {feedback.linkTo.label}
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {!requiereReceta && (
            <div className="form-grid" style={{ marginBottom: 22 }}>
              <div className="form-field">
                <label htmlFor="product-qty">Cantidad</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 210 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleDecrease}
                    disabled={agotado || cantidad <= 1 || adding}
                    aria-label="Disminuir cantidad"
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    id="product-qty"
                    type="number"
                    min={1}
                    max={Math.max(1, producto.disponible)}
                    className="input-control"
                    style={{ textAlign: 'center' }}
                    value={cantidad}
                    onChange={(e) => handleQuantityInput(e.target.value)}
                    disabled={agotado || adding}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={handleIncrease}
                    disabled={agotado || adding}
                    aria-label="Aumentar cantidad"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-block"
                onClick={handleAddToCart}
                disabled={agotado || adding}
              >
                {!user ? (
                  <>
                    <Lock size={16} />
                    <span>Inicia sesión para agregar al carrito</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart size={16} />
                    <span>
                      {agotado
                        ? 'Producto agotado'
                        : adding
                          ? 'Agregando al carrito...'
                          : 'Agregar al carrito'}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* HU-14: Compartir producto en WhatsApp, Facebook, Email o copiar enlace */}
          <div
            style={{
              borderTop: '1px solid rgba(0, 0, 0, 0.08)',
              paddingTop: 14,
              marginBottom: 18,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                fontWeight: 700,
                color: 'var(--head)',
                marginBottom: 10,
              }}
            >
              <Share2 size={14} />
              <span>Compartir producto</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-soft btn-sm"
                aria-label="Compartir en WhatsApp"
              >
                <MessageCircle size={14} />
                <span>WhatsApp</span>
              </a>
              <a
                href={facebookShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-soft btn-sm"
                aria-label="Compartir en Facebook"
              >
                <Share2 size={14} />
                <span>Facebook</span>
              </a>
              <a
                href={emailShareUrl}
                className="btn btn-soft btn-sm"
                aria-label="Compartir por Email"
              >
                <Mail size={14} />
                <span>Email</span>
              </a>
              <button
                type="button"
                className={`btn btn-sm ${copiedLink ? 'btn-lime' : 'btn-soft'}`}
                onClick={() => void handleCopyProductLink()}
              >
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedLink ? 'Enlace copiado' : 'Copiar enlace'}</span>
              </button>
            </div>
          </div>

          <div
            style={{
              borderTop: '1px solid rgba(0, 0, 0, 0.08)',
              paddingTop: 18,
              display: 'grid',
              gap: 12,
              fontSize: 14,
            }}
          >
            <div>
              <strong>Descripción:</strong>
              <p style={{ marginTop: 4, color: 'var(--muted)' }}>{producto.descripcion}</p>
            </div>
            <div>
              <strong>Componentes activos:</strong>
              <p style={{ marginTop: 4, color: 'var(--muted)' }}>{producto.componentesActivos}</p>
            </div>
            <div>
              <strong>Modo de uso:</strong>
              <p style={{ marginTop: 4, color: 'var(--muted)' }}>{producto.modoUso}</p>
            </div>
            <div>
              <strong>Contraindicaciones:</strong>
              <p style={{ marginTop: 4, color: 'var(--muted)' }}>{producto.contraindicaciones}</p>
            </div>
          </div>
        </div>
      </div>

      {/* HU-15: Disponibilidad en otras sucursales con cambio directo de sede */}
      {(() => {
        const alternatives = otherBranches.filter((b) => b.id !== selectedBranch.id);
        const alternativesWithStock = alternatives.filter((b) => (b.disponible ?? 0) > 0);

        return (
          <div
            className="card"
            style={{
              marginTop: 22,
              borderColor: agotado && alternativesWithStock.length > 0 ? 'var(--forest)' : undefined,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 12,
                flexWrap: 'wrap',
                marginBottom: 14,
              }}
            >
              <div>
                <span className={`badge ${agotado ? 'badge-yellow' : 'badge-lime'}`}>
                  {agotado ? 'Alternativas con stock' : 'Disponibilidad por sucursal'}
                </span>
                <h2 style={{ margin: '8px 0 4px', fontSize: 20 }}>
                  Disponibilidad en otras sucursales
                </h2>
                <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                  {agotado
                    ? `Este medicamento está agotado en ${selectedBranch.nombre}. Revisa si otra sucursal cercana tiene existencias y cambia de sede con un clic.`
                    : 'Compara existencias en otras farmacias cercanas y cambia de sucursal si te conviene más.'}
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={handleUseLocationForProduct}
                  disabled={locating}
                >
                  <LocateFixed size={14} />
                  <span>{locating ? 'Ubicando...' : 'Usar mi ubicación'}</span>
                </button>
              </div>
            </div>

            <form
              onSubmit={handleProductZoneSubmit}
              style={{
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 14,
              }}
            >
              <input
                type="text"
                className="input-control"
                style={{ flex: '1 1 220px' }}
                placeholder="Filtrar otras sucursales por zona o municipio..."
                aria-label="Zona o municipio para disponibilidad"
                value={zoneInput}
                onChange={(e) => setZoneInput(e.target.value)}
                maxLength={100}
              />
              <button type="submit" className="btn">
                <Search size={14} />
                <span>Buscar zona</span>
              </button>
              {(coords || activeZone) && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleClearProductLocation}
                >
                  <X size={14} />
                  <span>Limpiar</span>
                </button>
              )}
            </form>

            {geoWarning && (
              <div className="alert alert-warning" role="status" style={{ marginBottom: 12 }}>
                <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                <span>{geoWarning}</span>
              </div>
            )}

            {cartRevalidationNotice && (
              <div
                className={`alert ${
                  cartRevalidationNotice.adjustedCount > 0 ? 'alert-error' : 'alert-success'
                }`}
                role="status"
                style={{ marginBottom: 12, justifyContent: 'space-between' }}
              >
                <span>
                  {cartRevalidationNotice.adjustedCount > 0
                    ? `Carrito revalidado en ${cartRevalidationNotice.branchName}: ${cartRevalidationNotice.adjustedCount} producto(s) requieren ajuste.`
                    : `Carrito revalidado en ${cartRevalidationNotice.branchName}: todos tus productos siguen disponibles.`}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={clearCartRevalidationNotice}
                >
                  Ocultar
                </button>
              </div>
            )}

            {loadingBranches ? (
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                Consultando existencias en otras sucursales...
              </p>
            ) : branchesError ? (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={16} />
                <span>{branchesError}</span>
              </div>
            ) : alternatives.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
                No hay otras sucursales activas registradas en este momento.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {alternatives.map((branch) => {
                  const hasStock = (branch.disponible ?? 0) > 0;
                  return (
                    <div
                      key={branch.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 14,
                        flexWrap: 'wrap',
                        padding: 14,
                        borderRadius: 14,
                        border: '1px solid var(--line)',
                        background: hasStock ? 'var(--surf)' : 'var(--card)',
                      }}
                    >
                      <div style={{ display: 'grid', gap: 4, flex: '1 1 260px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong>{branch.nombre}</strong>
                          <span className="badge badge-neutral">{branch.municipio}</span>
                          {branch.distanciaKm !== null && (
                            <span className="badge badge-yellow">
                              a {branch.distanciaKm.toFixed(2)} km
                            </span>
                          )}
                          {branch.abierta === true && (
                            <span className="badge badge-lime">Abierta</span>
                          )}
                          {branch.abierta === false && (
                            <span className="badge badge-danger">Cerrada</span>
                          )}
                        </div>

                        <div style={{ fontSize: 13, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <MapPin size={13} style={{ flexShrink: 0 }} />
                          <span>{branch.direccion}</span>
                        </div>

                        <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Clock size={12} style={{ flexShrink: 0 }} />
                          <span>{branch.horario}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        {branch.estadoStock === 'DISPONIBLE' && (
                          <span className="badge badge-lime">
                            Disponible ({branch.disponible})
                          </span>
                        )}
                        {branch.estadoStock === 'POCAS_UNIDADES' && (
                          <span className="badge badge-yellow">
                            Pocas unidades ({branch.disponible})
                          </span>
                        )}
                        {branch.estadoStock === 'AGOTADO' && (
                          <span className="badge badge-danger">Agotado</span>
                        )}

                        <button
                          type="button"
                          className={`btn ${hasStock ? 'btn-lime' : 'btn-ghost'}`}
                          onClick={() => handleSwitchBranch(branch)}
                        >
                          <span>{hasStock ? 'Cambiar a esta sede' : 'Ver en esta sede'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* HU-12: Productos Relacionados y sugerencias automáticas cuando está Agotado */}
      {(() => {
        const availableRelated = relatedProducts.filter((item) => item.disponible > 0);
        const highlightSuggestions = agotado && availableRelated.length > 0;

        return (
          <div
            id="productos-relacionados"
            className="card"
            style={{
              marginTop: 22,
              borderColor: highlightSuggestions ? 'var(--forest)' : undefined,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 12,
                flexWrap: 'wrap',
                marginBottom: 16,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className={highlightSuggestions ? 'badge badge-yellow' : 'badge badge-lime'}>
                    <Sparkles size={12} />
                    {highlightSuggestions
                      ? 'Sugerencias automáticas disponibles'
                      : 'Opciones similares'}
                  </span>
                  {relatedProducts.length > 0 && (
                    <span className="badge badge-neutral">
                      {relatedProducts.length}{' '}
                      {relatedProducts.length === 1 ? 'producto' : 'productos'}
                    </span>
                  )}
                </div>
                <h2 style={{ fontSize: 20, margin: '8px 0 4px', color: 'var(--head)' }}>
                  Productos Relacionados
                </h2>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                  {highlightSuggestions
                    ? `Como "${producto.nombre}" está agotado en ${selectedBranch.nombre}, te sugerimos estas alternativas con existencias del mismo componente activo o categoría.`
                    : `Medicamentos alternativos con el mismo componente activo o categoría en ${selectedBranch.nombre}.`}
                </p>
              </div>
            </div>

            {relatedFeedback && (
              <div
                className={`alert ${relatedFeedback.ok ? 'alert-success' : 'alert-error'}`}
                role="status"
                style={{
                  marginBottom: 16,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {relatedFeedback.ok ? (
                    <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                  ) : (
                    <AlertCircle size={18} style={{ flexShrink: 0 }} />
                  )}
                  <span>{relatedFeedback.text}</span>
                </div>
                {relatedFeedback.showCartLink && (
                  <Link to="/carrito" className="btn btn-sm">
                    <ShoppingCart size={13} />
                    <span>Ver carrito</span>
                  </Link>
                )}
              </div>
            )}

            {loadingRelated ? (
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>
                Buscando productos similares en {selectedBranch.nombre}...
              </p>
            ) : relatedError ? (
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>{relatedError}</p>
            ) : relatedProducts.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>
                No se encontraron otros productos similares en esta categoría o componente activo.
              </p>
            ) : (
              <div className="grid-4">
                {relatedProducts.map((item) => (
                  <div
                    key={item.id}
                    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                  >
                    <ProductCard
                      product={item}
                      onAddToCart={(card) => void handleAddRelatedToCart(card)}
                      adding={addingRelatedId === item.id}
                    />
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0 6px',
                        fontSize: 11,
                        color: 'var(--muted)',
                      }}
                    >
                      <span
                        className={
                          item.criterioRelacion === 'COMPONENTE_ACTIVO'
                            ? 'badge badge-lime'
                            : 'badge badge-neutral'
                        }
                        style={{ fontSize: 10, padding: '2px 8px' }}
                      >
                        {item.criterioRelacion === 'COMPONENTE_ACTIVO'
                          ? 'Mismo componente activo'
                          : 'Misma categoría'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </section>
  );
};