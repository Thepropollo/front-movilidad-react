import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '@/services/api';
import Input from '@/components/Input';
import Button from '@/components/Button';
import Pagination, { type PaginationMeta } from '@/components/Pagination';
import Skeleton from '@/components/Skeleton';
import { formatDateReadable } from '@/lib/datetime';
import { REQUEST_STATUS_FILTER_OPTIONS, REQUEST_STATUS_LABEL, TRIP_STATUS_LABEL, DRIVER_RESPONSE_LABEL, labelOf } from '@/lib/labels';
import { requestNextStep } from '@/lib/requestNextStep';

interface MobilizationRow {
  id: number; status: string; mobilization_type: string; origin: string; destination: string;
  departure_date: string; return_date: string; requester_name: string | null; faculty: string | null;
  route_sheet: {
    id: number; trip_status: string; driver_response: string; driver_name: string | null;
    vehicle_plate: string | null; vehicle_description: string; assigned_by: string | null; issued_by: string | null;
  } | null;
}
type Result = PaginationMeta & { data: MobilizationRow[] };
const emptyFilters = { search: '', status: '', assignment: '' };

export default function MobilizationOverviewPage() {
  const location = useLocation();
  const isSecretaria = location.pathname.startsWith('/app/secretaria/');
  const [draft, setDraft] = useState(emptyFilters);
  const [query, setQuery] = useState({ ...emptyFilters, page: 1, revision: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const { revision: _revision, ...params } = query;
    void _revision;
    api.get<Result>('/admin/movilizaciones', { params: { ...params, per_page: 10 } })
      .then(({ data }) => { if (current) { setResult(data); setError(null); } })
      .catch((err) => {
        if (current) setError(err.response?.status === 403
          ? 'Su perfil no tiene habilitado el permiso de auditoría para esta consulta.'
          : 'No se pudieron cargar las solicitudes. Revise su conexión y vuelva a intentarlo.');
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [query]);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setQuery((previous) => ({ ...draft, search: draft.search.trim(), page: 1, revision: previous.revision + 1 }));
  };
  const refresh = () => { setLoading(true); setError(null); setQuery((previous) => ({ ...previous, revision: previous.revision + 1 })); };

  return (
    <section className="module-page flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-bold">Solicitudes y asignaciones</h1>
        <p className="ops-muted">Consulte quién solicitó cada movilización, sus recursos asignados y el siguiente paso.</p>
      </header>
      <form onSubmit={apply} className="module-panel" aria-label="Buscar movilizaciones">
        <div className="grid gap-4 md:grid-cols-3">
          <Input id="mobilization-search" label="Buscar solicitud" type="search" maxLength={150}
            hint="Número, solicitante, conductor, placa, origen o destino."
            value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} />
          <div className="form-group">
            <label className="form-label" htmlFor="mobilization-status">Estado de la solicitud</label>
            <select id="mobilization-status" className="form-select" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
              <option value="">Todos los estados</option>
              {REQUEST_STATUS_FILTER_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="mobilization-assignment">Asignación de recursos</label>
            <select id="mobilization-assignment" className="form-select" value={draft.assignment} onChange={(event) => setDraft({ ...draft, assignment: event.target.value })}>
              <option value="">Todas</option><option value="assigned">Con hoja de ruta</option><option value="unassigned">Sin hoja de ruta</option>
            </select>
          </div>
        </div>
        <div className="flex gap-3 flex-wrap">
          <Button type="submit" fullWidth={false} disabled={loading}>Buscar</Button>
          <Button type="button" variant="secondary" fullWidth={false} disabled={loading} onClick={() => {
            setDraft(emptyFilters); setLoading(true); setError(null);
            setQuery((previous) => ({ ...emptyFilters, page: 1, revision: previous.revision + 1 }));
          }}>Limpiar filtros</Button>
          <Button type="button" variant="secondary" fullWidth={false} disabled={loading} onClick={refresh}>Actualizar</Button>
        </div>
      </form>
      {error && <div className="alert alert-danger" role="alert">{error}<Button type="button" fullWidth={false} variant="secondary" onClick={refresh}>Reintentar</Button></div>}
      <div aria-busy={loading}>
        {loading ? <Skeleton label="Cargando solicitudes y asignaciones…" rows={6} /> : !error && <>
          <p className="ops-muted mb-3" role="status">{result?.total ?? 0} solicitudes encontradas.</p>
          {result?.data.length === 0 && <div className="module-panel">No hay solicitudes con estos filtros. Pruebe otro nombre o quite los filtros.</div>}
          <div className="grid gap-4">
            {result?.data.map((row) => <article key={row.id} className="module-panel" aria-labelledby={`request-${row.id}`}>
              <div className="flex justify-between gap-3 flex-wrap mb-3">
                <h2 id={`request-${row.id}`} className="text-lg font-bold">Solicitud #{row.id} · {row.origin} → {row.destination}</h2>
                <span className="font-semibold">{labelOf(REQUEST_STATUS_LABEL, row.status)}</span>
              </div>
              <dl className="trace-meta-grid">
                <div><dt>Solicitante</dt><dd>{row.requester_name || 'Sin datos del solicitante'}</dd></div>
                <div><dt>Facultad o dependencia</dt><dd>{row.faculty || 'No registrada'}</dd></div>
                <div><dt>Salida</dt><dd>{formatDateReadable(row.departure_date)}</dd></div>
                <div><dt>Retorno</dt><dd>{formatDateReadable(row.return_date)}</dd></div>
                <div><dt>Vehículo</dt><dd>{row.route_sheet?.vehicle_plate || 'Sin asignar'}{row.route_sheet?.vehicle_description && ` · ${row.route_sheet.vehicle_description}`}</dd></div>
                <div><dt>Conductor</dt><dd>{row.route_sheet?.driver_name || 'Sin asignar'}</dd></div>
                <div><dt>Última asignación realizada por</dt><dd>{row.route_sheet ? row.route_sheet.assigned_by || 'Sin responsable registrado' : 'Todavía no se ha asignado'}</dd></div>
                <div><dt>Hoja emitida por</dt><dd>{row.route_sheet?.issued_by || "Sin emitir"}</dd></div>
                <div><dt>Hoja de ruta</dt><dd>{row.route_sheet ? `#${row.route_sheet.id}` : 'Sin emitir'}</dd></div>
                <div><dt>Estado del viaje</dt><dd>{row.route_sheet ? labelOf(TRIP_STATUS_LABEL, row.route_sheet.trip_status) : 'Sin programación'}</dd></div>
                <div><dt>Respuesta del conductor</dt><dd>{row.route_sheet ? labelOf(DRIVER_RESPONSE_LABEL, row.route_sheet.driver_response) : 'Aún no corresponde'}</dd></div>
              </dl>
              <p className="mt-4"><strong>Próximo paso:</strong> {requestNextStep(row)}</p>
              {isSecretaria && <Link className="btn btn-secondary mt-3" to={`/app/secretaria/flujo?id=${row.id}`}>Ver trazabilidad de la solicitud #{row.id}</Link>}
            </article>)}
          </div>
        </>}
      </div>
      {!error && <Pagination meta={result} loading={loading} onPageChange={(page) => {
        setLoading(true); setQuery((previous) => ({ ...previous, page }));
      }} />}
    </section>
  );
}
