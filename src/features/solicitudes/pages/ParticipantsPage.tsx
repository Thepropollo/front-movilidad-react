import { useEffect, useMemo, useRef, useState } from 'react';
import { UserCheck, UserX, Clock, Users } from 'lucide-react';
import Button from '@/components/Button';
import ConfirmModal from '@/components/ConfirmModal';
import { formatDateReadable, formatDateTimeReadable } from '@/lib/datetime';
import { INVITATION_STATUS_LABEL, REQUEST_STATUS_LABEL, labelOf } from '@/lib/labels';
import { distinctFilterOptions } from '@/lib/selectFilters';
import { modulesApi } from '../../shared/api';
import { HeroMetricCard, StatCard } from '@/components/Cards';
import SearchableSelect from '@/components/SearchableSelect';
import Skeleton from '@/components/Skeleton';

interface SolicitudOption {
  id: number;
  status?: string;
  destination: string;
  origin?: string;
  departure_date?: string;
}

interface ParticipantSummary {
  total: number;
  aceptados: number;
  rechazados: number;
  pendientes: number;
}

interface ParticipantRow {
  id: number;
  user_id: number;
  first_name?: string | null;
  last_name?: string | null;
  invitation_status: string;
  responded_at?: string | null;
}

interface StudentResult {
  id: number;
  first_name: string;
  last_name: string;
  faculty_institution: string;
}

interface StudentPagination {
  current_page: number;
  per_page: number;
  path?: string;
  from: number | null;
  to: number | null;
  next_page_url: string | null;
  prev_page_url: string | null;
  data: StudentResult[];
}

export default function ParticipantsPage() {
  const mounted = useRef(false);
  const participantsVersion = useRef(0);
  const selectedRef = useRef<number | ''>('');
  const searchVersion = useRef(0);
  const inviteBusy = useRef(false);
  const [inviting, setInviting] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [solicitudes, setSolicitudes] = useState<SolicitudOption[]>([]);
  const [selected, setSelected] = useState<number | ''>('');
  const [pendingInvite, setPendingInvite] = useState<{ id: number; name: string } | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [destinationFilter, setDestinationFilter] = useState('');
  const statusOptions = useMemo(
    () =>
      distinctFilterOptions(solicitudes, (s) => s.status, (v) =>
        labelOf(REQUEST_STATUS_LABEL, v)
      ),
    [solicitudes]
  );
  const destinationOptions = useMemo(
    () => distinctFilterOptions(solicitudes, (s) => s.destination),
    [solicitudes]
  );
  const [summary, setSummary] = useState<ParticipantSummary | null>(null);
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [participantsPage, setParticipantsPage] = useState(1);
  const participantsPerPage = 10;
  const [query, setQuery] = useState('');
  const [students, setStudents] = useState<StudentResult[]>([]);
  const [studentsPagination, setStudentsPagination] =
    useState<StudentPagination | null>(null);
  const [studentsPerPage, setStudentsPerPage] = useState(10);
  const [completedSearch, setCompletedSearch] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    let current = true;
    modulesApi.allSolicitudes().then(r => { if (current) setSolicitudes(r.data.data); })
      .catch(() => { if (current) setListError(true); })
      .finally(() => { if (current) setListLoading(false); });
    return () => { current = false; mounted.current = false; selectedRef.current = ''; };
  }, [reloadKey]);

  const load = async (id: number) => {
    const version = ++participantsVersion.current;
    try {
      const { data } = await modulesApi.participants(id);
      if (!mounted.current || version !== participantsVersion.current || selectedRef.current !== id) return;
      setParticipants(data.participants || []);
      setSummary(data.summary);
      setParticipantsPage(1);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      if (mounted.current && version === participantsVersion.current && selectedRef.current === id) setError(err.response?.data?.message || 'No se pudieron cargar los participantes.');
    }
  };

  const search = async (page = 1) => {
    const version = ++searchVersion.current;
    if (query.trim().length < 2) {
      setStudents([]);
      setStudentsPagination(null);
      return;
    }

    setCompletedSearch(null);
    setStudents([]);
    setStudentsPagination(null);
    setSearching(true);
    setError(null);
    try {
      const { data } = await modulesApi.searchStudents(
        query,
        page,
        studentsPerPage
      );
      if (!mounted.current || version !== searchVersion.current) return;
      setCompletedSearch(query);
      if (Array.isArray(data)) {
        setStudents(data);
        setStudentsPagination(null);
      } else {
        setStudents(data.data || []);
        setStudentsPagination(data);
      }
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      if (mounted.current && version === searchVersion.current) setError(err.response?.data?.message || 'No se pudo buscar estudiantes.');
    } finally {
      if (mounted.current && version === searchVersion.current) setSearching(false);
    }
  };

  const invite = async (userId: number) => {
    if (!selected || inviteBusy.current) return;
    inviteBusy.current = true;
    setInviting(true);
    const requestId = Number(selected);
    setMsg(null);
    setError(null);
    try {
      const { data } = await modulesApi.addParticipant(requestId, {
        user_id: userId,
      });
      setMsg(data.message);
      await load(requestId);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err.response?.data?.message || 'No se pudo invitar.');
    } finally {
      inviteBusy.current = false;
      setInviting(false);
      setPendingInvite(null);
    }
  };

  const invitationClosed = ['en_ruta', 'finalizada', 'rechazada', 'cancelada'].includes(solicitudes.find(row => row.id === selected)?.status || '');

  const participantsTotalPages = Math.max(
    1,
    Math.ceil(participants.length / participantsPerPage)
  );
  const participantsStart = (participantsPage - 1) * participantsPerPage;
  const visibleParticipants = participants.slice(
    participantsStart,
    participantsStart + participantsPerPage
  );

  return (
    <section className="module-page flex flex-col gap-6 max-w-7xl mx-auto p-4 md:p-6">
      <div className="page-header-group">
        <HeroMetricCard
        as="h1"
          title="Gestión de Participantes del Viaje"
          description="Convoque estudiantes, valide cupos y revise confirmaciones de asistencia para comisiones académicas institucionales."
          metricValue={summary ? `${summary.total}` : `${solicitudes.length}`}
          metricLabel={summary ? 'ESTUDIANTES CONVOCADOS' : 'SOLICITUDES DISPONIBLES'}
        />
        <div className="page-select-row page-header-select">
          <label className="form-label" htmlFor="sol">
            Solicitud
          </label>
          <SearchableSelect
            id="sol"
            className="page-select"
            value={selected}
            disabled={inviting || listLoading || listError}
            placeholder="Seleccione…"
            searchPlaceholder="Buscar por destino, origen o número…"
            clearable
            filters={[
              { key: 'estado', label: 'Estado', options: statusOptions, value: statusFilter, onChange: setStatusFilter },
              { key: 'destino', label: 'Destino', options: destinationOptions, value: destinationFilter, onChange: setDestinationFilter },
            ]}
            options={solicitudes.map((s) => ({
              value: s.id,
              label: `#${s.id} · ${s.destination}`,
              hint:
                [s.origin, s.departure_date && formatDateReadable(s.departure_date)]
                  .filter(Boolean)
                  .join(' · ') || undefined,
              filterValues: { estado: s.status, destino: s.destination },
            }))}
            onChange={(next) => {
              if (inviteBusy.current) return;
              participantsVersion.current++;
              selectedRef.current = next;
              searchVersion.current++;
              setSearching(false);
              setPendingInvite(null);
              setMsg(null);
              setSelected(next);
              setStudents([]);
              setStudentsPagination(null);
              setQuery('');
              setCompletedSearch(null);
              setSummary(null);
              setParticipants([]);
              setError(null);
              if (next) void load(next);
            }}
          />
        </div>
      </div>
      {listLoading && <Skeleton label="Cargando solicitudes…" cards={0} rows={2} />}
      {listError && <div className="alert alert-danger" role="alert">No se pudieron cargar las solicitudes. <Button type="button" fullWidth={false} onClick={() => { setListError(false); setListLoading(true); setReloadKey(key => key + 1); }}>Reintentar</Button></div>}
      {!listLoading && !listError && solicitudes.length === 0 && <p role="status">No tiene solicitudes disponibles para gestionar participantes.</p>}
      {msg && <div className="alert alert-info" role="status">{msg}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {!selected && (
        <div className="module-panel participants-empty">
          <div className="guide-empty">
            <Users className="guide-empty-icon" size={48} aria-hidden="true" />
            <p className="guide-empty-title">Seleccione una solicitud para ver sus participantes</p>
          </div>
        </div>
      )}
      {selected && !summary && !error && (
        <Skeleton label="Cargando participantes…" cards={3} rows={0} className="mb-6" />
      )}
      {selected && invitationClosed && <p className="alert alert-info" role="status">Esta solicitud ya salió, fue rechazada o está cerrada. Puede consultar los participantes, pero no agregar nuevas invitaciones.</p>}
      {summary && (
        <div className="mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCard
              label="Aceptados"
              value={summary.aceptados}
              hint="Confirmaron cupo"
              icon={<UserCheck size={16} />}
              tone="ok"
            />
            <StatCard
              label="Rechazados"
              value={summary.rechazados}
              hint="Declinaron viaje"
              icon={<UserX size={16} />}
              tone="danger"
            />
            <StatCard
              label="Pendientes"
              value={summary.pendientes}
              hint="En espera de respuesta"
              icon={<Clock size={16} />}
              tone="warn"
            />
          </div>
        </div>
      )}
      {selected && summary && (
        <div className="participants-layout" style={{ marginBottom: 16 }}>
            <div className="module-panel">
              <div className="filters-row">
                <label>
                  Buscar estudiante
                  <input
                    id="participant-search"
                    className="form-input"
                    placeholder="Nombres o apellidos del estudiante"
                    value={query}
                    onChange={(e) => { searchVersion.current++; setSearching(false); setStudents([]); setStudentsPagination(null); setCompletedSearch(null); setQuery(e.target.value); }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) void search(1);
                    }}
                  />
                </label>
              <label>
                Por página
                <select
                  className="form-select"
                  value={studentsPerPage}
                  onChange={(e) => setStudentsPerPage(Number(e.target.value))}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </label>
              <Button
                type="button"
                isLoading={searching}
                fullWidth={false}
                onClick={() => void search(1)}
              >
                Buscar
              </Button>
            </div>

            <div className="participants-table-wrap">
              <table className="ops-table">
                <thead>
                  <tr>
                    <th>Estudiante</th>
                    <th>Facultad o institución</th>
                    <th style={{ width: 120 }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td>
                        {s.first_name} {s.last_name}
                      </td>
                      <td>{s.faculty_institution || "Sin registrar"}</td>
                      <td>
                        <Button
                          type="button"
                          fullWidth={false}
                          disabled={inviting || searching || invitationClosed || participants.some(participant => participant.user_id === s.id)}
                          onClick={() =>
                            setPendingInvite({ id: s.id, name: `${s.first_name} ${s.last_name}` })
                          }
                        >
                          {participants.some(participant => participant.user_id === s.id) ? "Ya invitado" : "Invitar"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {students.length === 0 && (
                    <tr>
                      <td colSpan={3} className="ops-muted">
                        {searching ? 'Buscando estudiantes…' : query.trim().length < 2
                          ? 'Escriba al menos 2 caracteres para buscar.'
                          : completedSearch === query ? 'Sin resultados para la búsqueda actual.' : 'Pulse Buscar o Enter para consultar estudiantes.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {studentsPagination && (
              <div className="participants-pagination">
                {studentsPagination.data.length > 0 && (
                  <p className="ops-muted">
                    Mostrando {studentsPagination.from ?? 0}–
                    {studentsPagination.to ?? 0} ({studentsPagination.per_page} por
                    página)
                  </p>
                )}
                <div className="participants-pagination-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    fullWidth={false}
                    disabled={!studentsPagination.prev_page_url || searching}
                    onClick={() => void search(studentsPagination.current_page - 1)}
                  >
                    Anterior
                  </Button>
                  <span className="ops-muted">
                    Página {studentsPagination.current_page}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    fullWidth={false}
                    disabled={!studentsPagination.next_page_url || searching}
                    onClick={() => void search(studentsPagination.current_page + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="module-panel">
            <div className="participants-header">
              <h2>Invitados de la solicitud</h2>
              <p className="ops-muted">
                Mostrando {visibleParticipants.length} de {participants.length}
              </p>
            </div>

            <div className="participants-table-wrap">
              <table className="ops-table">
                <thead>
                  <tr>
                    <th>Estudiante</th>
                    <th>Estado</th>
                    <th>Respondió</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleParticipants.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {[p.first_name, p.last_name].filter(Boolean).join(" ") || "Estudiante no disponible"}
                      </td>
                      <td>
                        <span
                          className={`sgv-pill-capsule ${
                            p.invitation_status === 'aceptado'
                              ? 'is-active'
                              : p.invitation_status === 'rechazado'
                              ? 'is-suspended'
                              : 'is-invited'
                          }`}
                        >
                          {labelOf(INVITATION_STATUS_LABEL, p.invitation_status)}
                        </span>
                      </td>
                      <td>{formatDateTimeReadable(p.responded_at)}</td>
                    </tr>
                  ))}
                  {visibleParticipants.length === 0 && (
                    <tr>
                      <td colSpan={3} className="ops-muted">
                        No hay participantes en esta solicitud.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {participants.length > participantsPerPage && (
              <div className="participants-pagination">
                <p className="ops-muted">
                  Página {participantsPage} de {participantsTotalPages}
                </p>
                <div className="participants-pagination-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    fullWidth={false}
                    disabled={participantsPage === 1}
                    onClick={() =>
                      setParticipantsPage((page) => Math.max(1, page - 1))
                    }
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    fullWidth={false}
                    disabled={participantsPage === participantsTotalPages}
                    onClick={() =>
                      setParticipantsPage((page) =>
                        Math.min(participantsTotalPages, page + 1)
                      )
                    }
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmModal
        isOpen={pendingInvite !== null}
        title="Invitar participante"
        message={`¿Invitar a ${pendingInvite?.name ?? 'este estudiante'} a la solicitud #${selected} · ${solicitudes.find(row => row.id === selected)?.destination || ''}?`}
        confirmLabel="Invitar"
        isLoading={inviting}
        onConfirm={() => {
          const target = pendingInvite;
          if (target) void invite(target.id);
        }}
        onCancel={() => setPendingInvite(null)}
      />
    </section>
  );
}
