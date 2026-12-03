import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  getNearestBranchesRequest,
  splitBranchSchedule,
  type NearestBranchDTO,
} from '../../api/catalog.api';
import { getApiErrorMessage } from '../../api/http';
import { useBranch } from '../../context/BranchContext';

export const BranchesPage = () => {
  const navigate = useNavigate();
  const { selectedBranch, setSelectedBranch } = useBranch();

  const [branches, setBranches] = useState<NearestBranchDTO[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [zoneInput, setZoneInput] = useState<string>('');
  const [activeZone, setActiveZone] = useState<string>('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<{
    type: 'info' | 'warning';
    text: string;
  } | null>(null);
  const [sortCriterion, setSortCriterion] = useState<'ubicacion' | 'zona' | 'alfabetico'>(
    'alfabetico',
  );

  const loadBranches = useCallback(
    async (overrides?: {
      lat?: number;
      lng?: number;
      zone?: string;
      clearCoords?: boolean;
    }) => {
      const nextCoords = overrides?.clearCoords
        ? null
        : overrides?.lat !== undefined && overrides?.lng !== undefined
          ? { lat: overrides.lat, lng: overrides.lng }
          : coords;
      const nextZone = overrides?.zone !== undefined ? overrides.zone : activeZone;

      setLoading(true);
      setError(null);
      try {
        const res = await getNearestBranchesRequest({
          lat: nextCoords?.lat,
          lng: nextCoords?.lng,
          zone: nextZone || undefined,
        });
        setBranches(res.sucursales);
        setSortCriterion(res.criterio);
      } catch (err) {
        setError(
          getApiErrorMessage(err, 'No se pudieron cargar las sucursales y horarios de atención.'),
        );
      } finally {
        setLoading(false);
      }
    },
    [activeZone, coords],
  );

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const handleUseMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setLocationNotice({
        type: 'warning',
        text: 'Tu navegador no soporta geolocalización. Puedes ingresar tu zona o municipio manualmente.',
      });
      return;
    }

    setLocating(true);
    setLocationNotice(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          lat: Math.round(position.coords.latitude * 100000) / 100000,
          lng: Math.round(position.coords.longitude * 100000) / 100000,
        };
        setCoords(next);
        setLocating(false);
        setLocationNotice({
          type: 'info',
          text: `Sucursales ordenadas por cercanía a tu ubicación (${next.lat}, ${next.lng}).`,
        });
      },
      (geoError) => {
        setLocating(false);
        const msg =
          geoError.code === geoError.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado. Puedes escribir tu zona o municipio en el campo manual.'
            : 'No se pudo obtener tu ubicación en este momento. Intenta ingresando tu zona o municipio.';
        setLocationNotice({ type: 'warning', text: msg });
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  const handleZoneSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = zoneInput.trim();
    setActiveZone(cleaned);
    if (cleaned) {
      setLocationNotice({
        type: 'info',
        text: `Priorizando sucursales coincidentes con «${cleaned}».`,
      });
    } else if (!coords) {
      setLocationNotice(null);
    }
  };

  const handleClearLocationFilters = () => {
    setZoneInput('');
    setActiveZone('');
    setCoords(null);
    setLocationNotice(null);
  };

  const hasLocationFilter = Boolean(coords || activeZone);

  const handleSelectAndBrowse = (branch: NearestBranchDTO) => {
    setSelectedBranch(branch);
    navigate('/catalogo');
  };

  return (
    <section>
      <div className="section-header" style={{ marginBottom: 18 }}>
        <div>
          <span className="badge badge-lime">Ubicación y horarios</span>
          <h1 className="section-title" style={{ marginTop: 8 }}>
            Sucursales y horarios
          </h1>
          <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: 13 }}>
            Consulta la dirección exacta, teléfono de contacto y horarios habituales o festivos de
            cada farmacia antes de visitarnos.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-soft"
          onClick={() => void loadBranches()}
          disabled={loading}
        >
          <RefreshCw size={14} />
          <span>{loading ? 'Actualizando...' : 'Actualizar sucursales'}</span>
        </button>
      </div>

      <div className="catalog-toolbar" style={{ marginBottom: 18 }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            width: '100%',
          }}
        >
          <button
            type="button"
            className="btn btn-lime"
            onClick={handleUseMyLocation}
            disabled={locating}
          >
            <LocateFixed size={15} />
            <span>{locating ? 'Obteniendo ubicación...' : 'Usar mi ubicación'}</span>
          </button>

          <form
            onSubmit={handleZoneSubmit}
            style={{
              display: 'flex',
              flex: '1 1 260px',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
              <input
                type="text"
                className="input-control"
                placeholder="Buscar por zona, dirección o municipio (ej. San Miguel, Roosevelt)..."
                aria-label="Zona o municipio"
                value={zoneInput}
                onChange={(e) => setZoneInput(e.target.value)}
                maxLength={100}
              />
            </div>

            <button type="submit" className="btn">
              <Search size={14} />
              <span>Buscar zona</span>
            </button>

            {hasLocationFilter && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleClearLocationFilters}
              >
                <X size={14} />
                <span>Limpiar</span>
              </button>
            )}
          </form>
        </div>
      </div>

      {locationNotice && (
        <div
          className={`alert ${locationNotice.type === 'warning' ? 'alert-warning' : 'alert-success'}`}
          role="status"
          style={{ marginBottom: 14 }}
        >
          {locationNotice.type === 'warning' ? (
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          ) : (
            <Navigation size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          )}
          <span>{locationNotice.text}</span>
        </div>
      )}

      {selectedBranch && (
        <div className="alert alert-success" role="status" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
            <span>
              Sede activa para catálogo y carrito: <strong>{selectedBranch.nombre}</strong>
            </span>
          </div>
          <Link to="/catalogo" className="link-accent">
            Ir al catálogo →
          </Link>
        </div>
      )}

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            Cargando sucursales, direcciones y horarios de atención...
          </p>
        </div>
      ) : error ? (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span>{error}</span>
            <button type="button" className="btn btn-soft" onClick={() => void loadBranches()}>
              Reintentar
            </button>
          </div>
        </div>
      ) : branches.length === 0 ? (
        <div className="placeholder-box">
          <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
            <MapPin size={18} />
          </span>
          <h2>No hay sucursales disponibles</h2>
          <p>
            Actualmente no hay sucursales activas registradas para mostrar. Intenta nuevamente más
            tarde.
          </p>
          <div style={{ marginTop: 18 }}>
            <Link to="/catalogo" className="btn">
              <span>Ir al catálogo</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="branches-grid">
          {branches.map((branch, index) => {
            const isSelected = selectedBranch?.id === branch.id;
            const { regular, special } = splitBranchSchedule(branch.horario);
            const hasCoordinates = branch.latitud !== null && branch.longitud !== null;
            const isNearestHighlight =
              index === 0 && (sortCriterion === 'ubicacion' || (sortCriterion === 'zona' && branch.coincideZona));

            return (
              <article
                key={branch.id}
                className={`card branch-detail-card${isSelected ? ' is-selected' : ''}`}
              >
                <div className="branch-detail-head">
                  <div>
                    <div className="branch-detail-badges">
                      <span className="badge badge-neutral">{branch.municipio}</span>
                      {isNearestHighlight && (
                        <span className="badge badge-teal">
                          {sortCriterion === 'ubicacion' ? 'Más cercana' : 'Coincide con tu zona'}
                        </span>
                      )}
                      {branch.distanciaKm !== null && (
                        <span className="badge badge-yellow">
                          a {branch.distanciaKm.toFixed(2)} km
                        </span>
                      )}
                      {branch.abierta === true && (
                        <span className="badge badge-lime">Abierta ahora</span>
                      )}
                      {branch.abierta === false && (
                        <span className="badge badge-danger">Cerrada</span>
                      )}
                      {branch.abierta === null && (
                        <span className="badge badge-neutral">Horario por confirmar</span>
                      )}
                      {isSelected && <span className="badge badge-teal">Sede seleccionada</span>}
                    </div>

                    <h2 className="branch-detail-title">{branch.nombre}</h2>
                  </div>
                </div>

                <div className="branch-detail-info">
                  <div className="branch-info-row">
                    <span className="icon-circle icon-circle-lime branch-info-icon">
                      <MapPin size={15} />
                    </span>
                    <div>
                      <div className="branch-info-label">Dirección exacta</div>
                      <div className="branch-info-value">
                        {branch.direccion} ({branch.municipio})
                      </div>
                    </div>
                  </div>

                  <div className="branch-info-row">
                    <span className="icon-circle icon-circle-lime branch-info-icon">
                      <Phone size={15} />
                    </span>
                    <div>
                      <div className="branch-info-label">Teléfono</div>
                      <a href={`tel:${branch.telefono}`} className="branch-info-link">
                        {branch.telefono}
                      </a>
                    </div>
                  </div>

                  {hasCoordinates && (
                    <div className="branch-info-row">
                      <span className="icon-circle icon-circle-lime branch-info-icon">
                        <Compass size={15} />
                      </span>
                      <div>
                        <div className="branch-info-label">Ubicación geográfica</div>
                        <a
                          href={`https://www.google.com/maps?q=${branch.latitud},${branch.longitud}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="link-accent branch-map-link"
                        >
                          <span>
                            Ver en mapa ({branch.latitud}, {branch.longitud})
                          </span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                <div className="branch-schedule-box">
                  <div className="branch-schedule-section">
                    <div className="branch-schedule-heading">
                      <Clock size={14} />
                      <span>Horario de atención habitual</span>
                    </div>
                    {regular.length > 0 ? (
                      <ul className="branch-schedule-list">
                        {regular.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="branch-schedule-fallback">
                        {branch.horario || 'Horario no especificado.'}
                      </p>
                    )}
                  </div>

                  {special.length > 0 && (
                    <div className="branch-schedule-special">
                      <div className="branch-schedule-heading">
                        <CalendarClock size={14} />
                        <span>Horarios especiales y días festivos</span>
                      </div>
                      <ul className="branch-schedule-list">
                        {special.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="branch-detail-actions">
                  <button
                    type="button"
                    className={`btn ${isSelected ? 'btn-soft' : 'btn-ghost'}`}
                    onClick={() => setSelectedBranch(branch)}
                    disabled={isSelected}
                  >
                    <CheckCircle2 size={14} />
                    <span>{isSelected ? 'Sede seleccionada' : 'Elegir esta sede'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleSelectAndBrowse(branch)}
                  >
                    <span>Ver catálogo</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
