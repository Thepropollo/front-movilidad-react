import { getAllRequestPages } from '@/lib/requestPages';
import type { PaginationMeta } from '@/components/Pagination';
import api from '@/services/api';

export interface MobilizationRequestSummary {
  id: number;
  destination: string;
  origin: string;
  status: string;
  mobilization_type: string;
  departure_date: string;
  departure_time?: string | null;
  return_time?: string | null;
  travel_reason: string;
  occupant_count?: number;
  fund_declaration_accepted_at?: string | null;
  fund_declaration_amount?: number | string | null;
}

/** Capacidad de pasajeros; seats null = no registrada (no bloquea asignaciones). */
export interface VehicleSummary {
  id: number;
  plate: string;
  brand: string;
  model: string;
  seats: number | null;
}

export interface ConsumptionCategory {
  id: number;
  name: string;
  km_per_gallon: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
}

export type Paged<T, S> = PaginatedResponse<T> & { summary: S };

export type TripSummary = Record<'total' | 'pendientes' | 'aceptados' | 'rechazados' | 'en_ruta', number>;

export interface DriverTripRecord {
  id: number;
  driver_response: 'pendiente' | 'aceptado' | 'rechazado';
  driver_reject_reason?: string | null;
  trip_status: string;
  request?: MobilizationRequestSummary;
  vehicle?: { plate: string; brand: string; model: string };
  driver?: { user?: { first_name: string; last_name: string } };
}

export interface RouteStopRecord {
  id: number;
  sequence: number;
  location: string | null;
  visited_canton: string | null;
  odometer_km: number | null;
  latitude: number | null;
  longitude: number | null;
}

export interface DriverCompensationRecord {
  payment_receipt_url?: string | null;
  dispute_observation?: string | null;
  id: number;
  route_sheet_id: number;
  allowances_amount: number;
  overtime_50_amount: number;
  overtime_100_amount: number;
  total_payout: number;
  payment_status:
    | 'pendiente_comprobante'
    | 'confirmado_conductor'
    | 'en_disputa'
    | 'verificado_movilidad';
  route_sheet?: {
    request?: { destination?: string; departure_date?: string };
  };
}

export interface DriverVehicleResponse {
  vehicle: {
    id: number;
    plate: string;
    brand: string;
    model: string;
    year?: number;
    current_mileage: number;
    next_oil_change_mileage: number;
  } | null;
  route_sheet_id?: number;
  km_to_maintenance?: number;
  maintenance_due?: boolean;
  message?: string;
}

export interface WorkOrderRecord {
  id: number;
  maintenance_type: string;
  work_details: string;
  work_performed?: string | null;
  entry_date: string;
  exit_date: string | null;
  vehicle?: { plate: string; brand: string; model: string };
}

export interface SupplyInventoryRecord {
  id: number;
  supply_name: string;
  current_stock: number;
  measurement_unit: string;
  last_entry_at?: string | null;
}

export type SupplyPage = PaginationMeta & {
  data: SupplyInventoryRecord[];
  summary: { total: number; agotados: number; bajos: number };
};

export interface SupplyEntryLine {
  supply_id?: number;
  supply_name?: string;
  measurement_unit?: string;
  quantity: number;
}

export interface SupplyMovement {
  type: 'ingreso' | 'salida';
  date: string | null;
  quantity: number;
  person: string;
  detail: string;
}

export const modulesApi = {
  // shortcut: pide el tope del backend (100) porque los consumidores aún leen lista completa; upgrade: paginar con Pagination
  allSolicitudes: (params?: Record<string, string>) => getAllRequestPages<MobilizationRequestSummary>(params),
  listSolicitudes: (params?: Record<string, string>) =>
    api.get<PaginatedResponse<MobilizationRequestSummary>>('/solicitudes', {
      params: { per_page: 100, ...params },
    }),
  authorize: (
    id: number,
    body: { action: 'approve' | 'reject'; observation?: string }
  ) => api.patch(`/solicitudes/${id}/autorizar-secretaria`, body),
  flujo: (id: number) => api.get(`/solicitudes/${id}/flujo`),
  participants: (id: number) => api.get(`/solicitudes/${id}/participantes`),
  addParticipant: (
    id: number,
    body: { user_id?: number; email?: string; national_id?: string }
  ) => api.post(`/solicitudes/${id}/participantes`, body),
  searchStudents: (q: string, page = 1, perPage?: number) =>
    api.get('/estudiantes', { params: { q, page, per_page: perPage } }),
  myInvitations: <T>(params: { page: number }) =>
    api.get<Paged<T, Record<'total' | 'pendientes' | 'aceptadas' | 'rechazadas', number>>>('/mis-invitaciones', { params }),
  respondInvitation: (
    id: number,
    body: { action: 'accept' | 'reject'; reason?: string }
  ) => api.patch(`/participantes/${id}/responder`, body),
  agenda: (params?: Record<string, string | number | undefined>) =>
    api.get('/agenda', { params }),
  myTrips: <T = DriverTripRecord>(params: { page?: number; per_page?: number; activos?: 1; por_reasignar?: 1 }) =>
    api.get<Paged<T, TripSummary>>('/mis-viajes', { params }),
  respondTrip: (
    id: number,
    body: { action: 'accept' | 'reject'; reason?: string }
  ) => api.patch(`/hojas-ruta/${id}/responder`, body),
  reassign: (id: number, body: { driver_id: number; vehicle_id?: number }) =>
    api.patch(`/hojas-ruta/${id}/reasignar`, body),
  stops: (id: number) => api.get<RouteStopRecord[]>(`/hojas-ruta/${id}/paradas`),
  addStop: (id: number, body: Record<string, unknown>) =>
    api.post(`/hojas-ruta/${id}/paradas`, body),
  routeMaps: () => api.get('/mapas/viajes'),
  sendPosition: (id: number, lat: number, lng: number, signal?: AbortSignal) =>
    api.post(`/hojas-ruta/${id}/posicion`, { latitude: lat, longitude: lng }, { signal }),
  routeMap: (id: number) => api.get(`/mapas/viajes/${id}`),
  myVehicle: () => api.get<DriverVehicleResponse>('/mi-vehiculo'),
  createNovelty: (body: Record<string, unknown>) =>
    api.post('/novedades', body),
  listNovelties: () => api.get('/novedades'),
  myCompensations: (params: { page: number }) =>
    api.get<Paged<DriverCompensationRecord, Record<'total_payout' | 'pendientes' | 'aceptados' | 'disputa', number>>>(
      '/mis-compensaciones',
      { params }
    ),
  confirmCompensation: (
    id: number,
    body: { action: 'confirm' | 'dispute'; observation?: string }
  ) => api.patch(`/compensaciones/${id}/confirmar`, body),
  drivers: () => api.get('/drivers'),
  vehicles: () => api.get('/vehicles'),
  createDriver: (body: Record<string, unknown>) => api.post('/drivers', body),
  updateDriver: (id: number, body: Record<string, unknown>) =>
    api.patch(`/drivers/${id}`, body),
  createVehicle: (body: Record<string, unknown>) => api.post('/vehicles', body),
  updateVehicle: (id: number, body: Record<string, unknown>) =>
    api.patch(`/vehicles/${id}`, body),
  updateVehicleDocuments: (id: number, body: Record<string, unknown>) =>
    api.patch(`/vehicles/${id}/documentos`, body),
  consumptionCategories: () => api.get<ConsumptionCategory[]>('/categorias-consumo'),
  createConsumptionCategory: (body: Omit<ConsumptionCategory, 'id'>) =>
    api.post('/categorias-consumo', body),
  updateConsumptionCategory: (id: number, body: Omit<ConsumptionCategory, 'id'>) =>
    api.put(`/categorias-consumo/${id}`, body),
  stations: () => api.get('/estaciones-servicio'),
  createStation: (body: Record<string, unknown>) =>
    api.post('/estaciones-servicio', body),
  updateStation: (id: number, body: Record<string, unknown>) =>
    api.patch(`/estaciones-servicio/${id}`, body),
  workOrders: () => api.get<WorkOrderRecord[]>('/ordenes-taller'),
  supplies: (params: { q?: string; stock?: string; category?: string; page?: number; per_page?: number }) =>
    api.get<SupplyPage>('/insumos', { params }),
  createSupplyEntry: (body: { reference?: string; items: SupplyEntryLine[] }) =>
    api.post<{ message: string }>('/insumos/ingresos', body),
  supplyMovements: (id: number, params: { type?: string; from?: string; to?: string; page?: number }) =>
    api.get<PaginationMeta & { data: SupplyMovement[] }>(`/insumos/${id}/movimientos`, { params }),
  rates: () => api.get('/tarifas'),
  createRate: (data: {
    rate_key: string;
    rate_label: string;
    rate_group: 'allowance' | 'fuel' | 'other';
    rate_value: number;
  }) => api.post('/tarifas', data),
  updateRate: (id: number, rate_value: number) =>
    api.put(`/tarifas/${id}`, { rate_value }),
  setRateActive: (id: number, is_active: boolean) =>
    api.patch(`/tarifas/${id}/estado`, { is_active }),
};
