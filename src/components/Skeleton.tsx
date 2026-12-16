interface SkeletonProps {
  /** Texto para lectores de pantalla; no se ve. */
  label: string;
  /** Filas de contenido simuladas. */
  rows?: number;
  /** Tarjetas de métricas simuladas sobre las filas. */
  cards?: number;
  className?: string;
}

export default function Skeleton({ label, rows = 4, cards = 0, className = '' }: SkeletonProps) {
  return (
    <div className={`skeleton-block ${className}`} role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {cards > 0 && (
        <div className="skeleton-cards" aria-hidden>
          {Array.from({ length: cards }, (_, i) => (
            <div key={i} className="skeleton skeleton-card" />
          ))}
        </div>
      )}
      {rows > 0 && (
        <div className="skeleton-rows" aria-hidden>
          <div className="skeleton skeleton-line skeleton-line-title" />
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="skeleton skeleton-line" />
          ))}
        </div>
      )}
    </div>
  );
}
