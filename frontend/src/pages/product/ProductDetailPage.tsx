import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, FileWarning, Lock, MapPin, Minus, PackageCheck, Plus, ShieldCheck, ShoppingCart, } from 'lucide-react';
import { addCartItemRequest } from '../../api/cart.api';
import { getApiErrorMessage, http } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { useBranch } from '../../context/BranchContext';
import { CondicionVenta, Rol, type ProductDetailDTO } from '../../types';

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
  const { user } = useAuth();
  const { selectedBranch } = useBranch();

  const [producto, setProducto] = useState<ProductDetailApiResponse | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [cantidad, setCantidad] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [adding, setAdding] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [stockWarning, setStockWarning] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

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
    if (!producto || !selectedBranch) return;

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
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: getApiErrorMessage(err, 'No se pudo agregar el medicamento al carrito.'),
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
          <h1 style={{ fontSize: 24, marginBottom: 4 }}>{producto.nombre}</h1>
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
                {feedback.ok && (
                  <div style={{ marginTop: 8 }}>
                    <Link to="/carrito" className="link-accent">
                      Ir a revisar mi carrito →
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
    </section>
  );
};