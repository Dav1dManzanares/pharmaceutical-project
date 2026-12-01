import { Clock } from 'lucide-react';

export const ReportsPage = () => {
  return (
    <section className="placeholder-box">
      <span className="icon-circle icon-circle-lime" style={{ margin: '0 auto' }}>
        <Clock size={18} />
      </span>
      <div style={{ marginTop: 12 }}>
        <span className="badge badge-yellow">Próximamente</span>
      </div>
      <h2>Reporte de productos más consultados</h2>
      <p>
        Esta sección se encuentra actualmente en desarrollo y estará disponible próximamente.
      </p>
    </section>
  );
};
