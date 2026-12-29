import api from '@/services/api';

export interface RouteSheetSummary {
  id: number;
  compensation?: { payment_status: DriverCompensation['payment_status']; payment_dispute_reason?: string | null; dispute_observation?: string | null; payment_receipt_url?: string | null } | null;
  initial_mileage: number | null;
  final_mileage: number | null;
  trip_status: string;
  vehicle: {
    id: number;
    plate: string;
    brand: string;
    model: string;
  };
  driver: {
    id: number;
    user: {
      id: number;
      first_name: string;
      last_name: string;
    };
  };
  request: {
    id: number;
    origin: string;
    destination: string;
    travel_reason: string;
    departure_date: string;
    departure_time?: string | null;
    return_time?: string | null;
    return_date: string;
    projected_cost: string;
    requester: {
      id: number;
      first_name: string;
      last_name: string;
    };
  };
}

export interface CompensationCalculation {
  route_sheet_id: number;
  applied_rate_id: number;
  nights_outside: number;
  commission_days: number;
  allowances_amount: number;
  lodging_rate: number;
  food_rate: number;
  lodging_amount: number;
  food_amount: number;
  overtime_50_hours: number;
  overtime_50_rate: number;
  overtime_50_amount: number;
  overtime_100_hours: number;
  overtime_100_rate: number;
  overtime_100_amount: number;
  total_payout: number;
  departure_real: string;
  arrival_real: string;
}

export interface DriverCompensation {
  id: number;
  route_sheet_id: number;
  applied_rate_id: number;
  allowances_amount: number;
  overtime_50_amount: number;
  overtime_100_amount: number;
  /** El backend los serializa como decimal (string); se formatean al mostrar. */
  lodging_rate_applied?: string | number | null;
  food_rate_applied?: string | number | null;
  overtime_50_rate_applied?: string | number | null;
  overtime_100_rate_applied?: string | number | null;
  total_payout: number;
  payment_receipt_url: string | null;
  payment_dispute_reason?: string | null;
  dispute_observation?: string | null;
  payment_status:
    | 'pendiente_comprobante'
    | 'confirmado_conductor'
    | 'en_disputa'
    | 'verificado_movilidad';
  route_sheet: RouteSheetSummary;
}

export interface TripEvaluationResult {
  message: string;
  evaluation: {
    id: number;
    route_sheet_id: number;
    passenger_id: number;
    driver_rating: number;
    vehicle_rating: number;
    comments: string | null;
  };
}

export interface CompensationResult {
  message: string;
  compensation: DriverCompensation;
}

export interface CompensationApprovalResult extends CompensationResult {
  route_sheet: RouteSheetSummary;
}

export const submitEvaluation = async (data: {
  hoja_ruta_id: number;
  pasajero_id: number;
  calificacion_conductor: number;
  calificacion_vehiculo: number;
  comments?: string;
}): Promise<TripEvaluationResult> => {
  const response = await api.post<TripEvaluationResult>('/evaluaciones', data);
  return response.data;
};

export const fetchPendingEvaluations = async (
  options?: { silent?: boolean }
): Promise<RouteSheetSummary[]> => {
  const response = await api.get('/mis-evaluaciones-pendientes', {
    silentForbidden: options?.silent === true,
  });
  return response.data;
};

export const fetchPendingLiquidations = async (): Promise<
  DriverCompensation[]
> => {
  const response = await api.get('/compensaciones/pendientes');
  return response.data;
};

export const fetchTeacherPendingLiquidations = async (): Promise<
  RouteSheetSummary[]
> => {
  const response = await api.get('/mis-comisiones-pendientes-liquidar');
  return response.data;
};

export const calculateCompensation = async (
  routeSheetId: number
): Promise<CompensationCalculation> => {
  const response = await api.get(`/compensaciones/${routeSheetId}/calcular`);
  return response.data;
};

export const submitLiquidation = async (
  routeSheetId: number,
  data: { comprobante_pago_url: string }
): Promise<CompensationResult> => {
  const response = await api.post<CompensationResult>(
    `/compensaciones/${routeSheetId}/liquidar`,
    data
  );
  return response.data;
};

export const uploadCompensationReceipt = async (file: File): Promise<{ path: string }> => {
  const form = new FormData();
  form.append('comprobante', file);
  // Content-Type undefined: el cliente trae application/json por defecto y el navegador debe poner multipart con su boundary.
  const response = await api.post<{ path: string }>('/compensaciones/comprobantes', form, {
    headers: { 'Content-Type': undefined },
  });
  return response.data;
};

export const downloadCompensationReceipt = async (routeSheetId: number): Promise<Blob> => {
  const response = await api.get<Blob>(`/compensaciones/${routeSheetId}/comprobante`, {
    responseType: 'blob',
  });
  return response.data;
};

export const approveLiquidation = async (
  routeSheetId: number
): Promise<CompensationApprovalResult> => {
  const response = await api.post<CompensationApprovalResult>(
    `/compensaciones/${routeSheetId}/aprobar`
  );
  return response.data;
};

export const closeStuckRouteSheet = async (
  routeSheetId: number,
  motivo: string
): Promise<unknown> => {
  const response = await api.post(
    `/hojas-ruta/${routeSheetId}/cerrar-administrativo`,
    { motivo }
  );
  return response.data;
};
