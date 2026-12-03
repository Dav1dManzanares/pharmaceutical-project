import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Info,
  Search,
  Trophy,
} from 'lucide-react';
import { getApiErrorMessage } from '../../api/http';
import {
  downloadTopProductsReport,
  getTopProductsReport,
  type ReportBranchOptionDTO,
  type TopProductsReportDTO,
} from '../../api/reports.api';

const toLocalDateInput = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDefaultDates = () => {
  const today = new Date();
  const thirtyDaysAgo = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000);
  return {
    from: toLocalDateInput(thirtyDaysAgo),
    to: toLocalDateInput(today),
  };
};

const formatDateTime = (iso: string): string => {
  return new Date(iso).toLocaleString('es-SV', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

export const ReportsPage = () => {
  const defaults = useMemo(() => getDefaultDates(), []);
  const [branchId, setBranchId] = useState('');
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);

  const [branches, setBranches] = useState<ReportBranchOptionDTO[]>([]);
  const [report, setReport] = useState<TopProductsReportDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'xlsx' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fetchReport = useCallback(
    async (query: { branchId: string; from: string; to: string }) => {
      setLoading(true);
      setError(null);
      setSuccess(null);
      try {
        const data = await getTopProductsReport({
          branchId: query.branchId || undefined,
          from: query.from,
          to: query.to,
        });
        setReport(data);
        if (data.branches.length > 0) {
          setBranches(data.branches);
        }
      } catch (err) {
        setReport(null);
        setError(getApiErrorMessage(err, 'No se pudo generar el reporte de productos consultados.'));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchReport({
      branchId: '',
      from: defaults.from,
      to: defaults.to,
    });
  }, [fetchReport, defaults.from, defaults.to]);

  const maxConsultas = useMemo(() => {
    if (!report || report.items.length === 0) return 1;
    return Math.max(...report.items.map((item) => item.totalConsultas), 1);
  }, [report]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void fetchReport({
      branchId,
      from: fromDate,
      to: toDate,
    });
  };

  const handlePresetDays = (days: number) => {
    const today = new Date();
    const start = new Date(today.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    const nextFrom = toLocalDateInput(start);
    const nextTo = toLocalDateInput(today);
    setFromDate(nextFrom);
    setToDate(nextTo);
    void fetchReport({ branchId, from: nextFrom, to: nextTo });
  };

  const handleExport = async (format: 'pdf' | 'xlsx') => {
    if (!report || report.items.length === 0) return;
    setExportingFormat(format);
    setError(null);
    setSuccess(null);
    try {
      const fileName = await downloadTopProductsReport({
        branchId: report.filters.branchId ?? undefined,
        from: report.filters.from,
        to: report.filters.to,
        format,
      });
      setSuccess(`Archivo descargado correctamente: ${fileName}`);
    } catch (err) {
      const fallback = 'No se pudo exportar el reporte.';
      setError(err instanceof Error && err.message ? err.message : getApiErrorMessage(err, fallback));
    } finally {
      setExportingFormat(null);
    }
  };

  const canExport = Boolean(report && report.items.length > 0 && !loading);

  return (
    <div>
      <div className="panel-topbar">
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Reporte Top 10 más consultados</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
            Consulta los medicamentos con mayor demanda informativa por sucursal y período para
            ajustar compras al proveedor.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => void handleExport('pdf')}
            disabled={!canExport || exportingFormat !== null}
          >
            <FileText size={15} />
            <span>{exportingFormat === 'pdf' ? 'Generando PDF...' : 'Exportar PDF'}</span>
          </button>
          <button
            type="button"
            className="btn btn-lime"
            onClick={() => void handleExport('xlsx')}
            disabled={!canExport || exportingFormat !== null}
          >
            <FileSpreadsheet size={15} />
            <span>{exportingFormat === 'xlsx' ? 'Generando Excel...' : 'Exportar Excel'}</span>
          </button>
        </div>
      </div>

      {/* Filtros del reporte */}
      <section className="card" style={{ marginBottom: 22 }}>
        <form onSubmit={handleSubmit} className="form-grid">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 14,
              alignItems: 'end',
            }}
          >
            <div className="form-field">
              <label htmlFor="report-branch">Sucursal</label>
              <select
                id="report-branch"
                className="input-control"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
              >
                <option value="">Todas las sucursales</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.nombre} ({branch.municipio})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="report-from">Fecha de inicio *</label>
              <input
                id="report-from"
                type="date"
                className="input-control"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="report-to">Fecha de fin *</label>
              <input
                id="report-to"
                type="date"
                className="input-control"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                required
              />
            </div>

            <div>
              <button type="submit" className="btn btn-block" disabled={loading}>
                <Search size={15} />
                <span>{loading ? 'Consultando...' : 'Generar reporte'}</span>
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              paddingTop: 4,
            }}
          >
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>Accesos rápidos:</span>
            <button
              type="button"
              className="btn btn-soft"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => handlePresetDays(1)}
              disabled={loading}
            >
              Hoy
            </button>
            <button
              type="button"
              className="btn btn-soft"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => handlePresetDays(7)}
              disabled={loading}
            >
              Últimos 7 días
            </button>
            <button
              type="button"
              className="btn btn-soft"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => handlePresetDays(30)}
              disabled={loading}
            >
              Últimos 30 días
            </button>
          </div>
        </form>
      </section>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{success}</span>
        </div>
      )}

      {/* KPIs del reporte */}
      {report && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 14,
            marginBottom: 22,
          }}
        >
          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Sucursal analizada</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--head)', marginTop: 6 }}>
              {report.filters.branchName}
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                color: 'var(--muted)',
                marginTop: 4,
              }}
            >
              <Calendar size={12} />
              <span>
                {report.filters.from} al {report.filters.to}
              </span>
            </div>
          </div>

          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Total consultas (Top 10)</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--forest)', marginTop: 4 }}>
              {report.totalConsultasTop10}
            </div>
          </div>

          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Más consultado (#1)</div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                color: 'var(--head)',
                marginTop: 6,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Trophy size={16} color="var(--forest)" />
              <span>{report.items[0]?.productoNombre ?? 'Sin datos'}</span>
            </div>
            {report.items[0] && (
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                {report.items[0].totalConsultas} consultas ({report.items[0].porcentaje.toFixed(1)}%)
              </div>
            )}
          </div>

          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Generado el</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--head)', marginTop: 8 }}>
              {formatDateTime(report.generatedAt)}
            </div>
          </div>
        </div>
      )}

      {/* Estado de carga / vacío / resultados */}
      {loading ? (
        <section className="card" style={{ textAlign: 'center', padding: '38px 16px', color: 'var(--muted)' }}>
          Generando reporte Top 10...
        </section>
      ) : report && report.items.length === 0 ? (
        <section className="card">
          <div className="alert alert-warning" style={{ marginBottom: 0 }}>
            <Info size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>{report.message ?? 'No hay consultas en ese período.'}</strong>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Prueba ampliando el rango de fechas o seleccionando &ldquo;Todas las
                sucursales&rdquo;. Las consultas se registran cada vez que un cliente abre el
                detalle de un producto.
              </div>
            </div>
          </div>
        </section>
      ) : report ? (
        <div style={{ display: 'grid', gap: 22 }}>
          {/* Gráfico de barras horizontales Top 10 */}
          <section className="card">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 18,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="icon-circle icon-circle-lime">
                  <BarChart3 size={18} />
                </span>
                <div>
                  <h2 style={{ fontSize: 19 }}>Gráfico Top 10 de consultas</h2>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                    Comparativa visual de los productos con mayor número de visualizaciones en el
                    período.
                  </p>
                </div>
              </div>
              <span className="badge badge-lime">
                Top {report.items.length} producto{report.items.length === 1 ? '' : 's'}
              </span>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              {report.items.map((item) => {
                const barWidth = Math.max(8, Math.round((item.totalConsultas / maxConsultas) * 100));
                const isLeader = item.posicion === 1;

                return (
                  <div key={item.productoId} style={{ display: 'grid', gap: 6 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: 12,
                        fontSize: 13,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span
                          className={isLeader ? 'badge badge-lime' : 'badge badge-neutral'}
                          style={{ minWidth: 32, justifyContent: 'center' }}
                        >
                          #{item.posicion}
                        </span>
                        <span
                          style={{
                            fontWeight: 700,
                            color: 'var(--head)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.productoNombre}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                          ({item.categoriaNombre})
                        </span>
                      </div>

                      <div style={{ whiteSpace: 'nowrap', fontWeight: 700, color: 'var(--forest)' }}>
                        {item.totalConsultas}{' '}
                        <span style={{ fontWeight: 500, fontSize: 12, color: 'var(--muted)' }}>
                          ({item.porcentaje.toFixed(1)}%)
                        </span>
                      </div>
                    </div>

                    <div
                      style={{
                        width: '100%',
                        height: 12,
                        borderRadius: 'var(--radius-pill)',
                        background: 'var(--surf)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${barWidth}%`,
                          height: '100%',
                          borderRadius: 'var(--radius-pill)',
                          background: isLeader ? 'var(--forest)' : 'var(--lime)',
                          transition: 'width 0.25s ease',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tabla detallada Top 10 */}
          <section className="card">
            <h2 style={{ fontSize: 19, marginBottom: 14 }}>Detalle del Top 10</h2>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr
                    style={{
                      borderBottom: '1.5px solid var(--line)',
                      textAlign: 'left',
                      color: 'var(--muted)',
                      fontSize: 12,
                    }}
                  >
                    <th style={{ padding: '10px 8px', width: 64 }}>Pos.</th>
                    <th style={{ padding: '10px 8px' }}>Producto</th>
                    <th style={{ padding: '10px 8px' }}>Categoría</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Consultas</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Participación</th>
                  </tr>
                </thead>
                <tbody>
                  {report.items.map((item) => (
                    <tr key={item.productoId} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td style={{ padding: '12px 8px' }}>
                        <span
                          className={
                            item.posicion <= 3 ? 'badge badge-lime' : 'badge badge-neutral'
                          }
                        >
                          #{item.posicion}
                        </span>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--head)' }}>
                          {item.productoNombre}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {item.presentacion}
                        </div>
                      </td>
                      <td style={{ padding: '12px 8px' }}>{item.categoriaNombre}</td>
                      <td
                        style={{
                          padding: '12px 8px',
                          textAlign: 'right',
                          fontWeight: 800,
                          color: 'var(--forest)',
                        }}
                      >
                        {item.totalConsultas}
                      </td>
                      <td
                        style={{
                          padding: '12px 8px',
                          textAlign: 'right',
                          color: 'var(--muted)',
                          fontWeight: 600,
                        }}
                      >
                        {item.porcentaje.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
};
