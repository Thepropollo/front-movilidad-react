import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { fetchPendingEvaluations, type RouteSheetSummary } from '../../workshop/api/postTrip';

/** Reminds without interrupting another task or duplicating the evaluation form. */
export default function PendingFeedbackBanner() {
  const { user, roleIds } = useAuth();
  const { pathname } = useLocation();
  const [pending, setPending] = useState<{ userId: number; trip: RouteSheetSummary } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const evaluating = pathname.endsWith('/evaluar');
  const canEvaluate = roleIds.includes('estudiante');
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !canEvaluate || evaluating) return;
    let active = true;
    void fetchPendingEvaluations({ silent: true })
      .then(data => { if (active) setPending(data[0] ? { userId, trip: data[0] } : null); })
      .catch(() => { if (active) setPending(null); });
    return () => { active = false; };
  }, [userId, canEvaluate, evaluating]);

  if (!pending || !canEvaluate || pending.userId !== userId || evaluating) return null;
  const reminderKey = `${userId}:${pending.trip.id}`;
  if (dismissed === reminderKey) return null;
  const destination = roleIds.includes('estudiante') ? '/app/estudiante/evaluar'
    : roleIds.includes('docente') ? '/app/docente/evaluar' : '/app/evaluar';

  return (
    <section aria-label="Evaluación pendiente" className="border-b border-amber-300 bg-amber-50 text-amber-950 p-3 flex flex-wrap items-center justify-between gap-3">
      <p role="status" className="m-0 text-sm">
        Tiene una evaluación pendiente del viaje a <strong>{pending.trip.request.destination}</strong> (hoja de ruta #{pending.trip.id}).
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link className="btn btn-primary" to={destination}>Calificar viaje</Link>
        <button type="button" className="btn btn-secondary" onClick={() => setDismissed(reminderKey)}>Recordármelo después</button>
      </div>
    </section>
  );
}
