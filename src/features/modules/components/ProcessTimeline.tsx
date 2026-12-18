import type { ProcessPhase, PhaseState } from '@/features/shared/ProcessPhaseLine';

const STATE_TEXT: Record<PhaseState, string> = {
  done: 'HECHO',
  current: 'EN CURSO',
  pending: 'PENDIENTE',
  blocked: 'NO APROBADO',
};

type Props = {
  phases: ProcessPhase[];
};

// Línea de tiempo vertical; el estado va como texto, no solo como color.
export default function ProcessTimeline({ phases }: Props) {
  return (
    <ol className="process-timeline" aria-label="Fases del trámite">
      {phases.map((phase) => (
        <li
          key={phase.key}
          className={`process-timeline-item is-${phase.state}`}
          aria-current={phase.state === 'current' ? 'step' : undefined}
        >
          <span className="process-timeline-dot" aria-hidden="true" />
          <span className="process-timeline-copy">
            <strong>{phase.label}</strong>
            <em>{STATE_TEXT[phase.state] ?? 'SIN ESTADO'}</em>
          </span>
        </li>
      ))}
    </ol>
  );
}
