import type { RoleId } from './roles';

export type RolePillar = {
  title: string;
  text: string;
  href: string;
};

export type RoleExperience = {
  promise: string;
  pillars: RolePillar[];
  guide: string[];
};

/** Primera vista: una línea con lo que hace cada rol en la plataforma. */
export const ROLE_EXPERIENCE: Record<RoleId, RoleExperience> = {
  secretaria: {
    promise:
      'Autoriza solicitudes, asigna vehículo y conductor, y controla la flota y el taller.',
    pillars: [
      {
        title: 'Autorizar',
        text: 'Bandeja digital. Internas, externas y salidas próximas.',
        href: '/app/secretaria/autorizar',
      },
      {
        title: 'Asignar',
        text: 'Conductor y vehículo según disponibilidad real.',
        href: '/app/secretaria/asignar',
      },
      {
        title: 'Flota y taller',
        text: 'Estado, aceite y mantenimiento preventivo.',
        href: '/app/secretaria/flota/estado',
      },
      {
        title: 'Reportes',
        text: 'Combustible, kilometraje y constancia para decidir.',
        href: '/app/secretaria/reportes',
      },
    ],
    guide: [
      'Atienda primero las salidas de las próximas 48 horas y los viajes externos.',
      'No asigne unidades con aceite vencido o en taller: el sistema las bloquea.',
      'Cierre cada trámite con hoja de ruta y PDF; la trazabilidad queda en el flujo.',
    ],
  },
  responsable_facultad: {
    promise:
      'Registra las solicitudes de vehículo de su facultad y sigue cada trámite hasta el PDF.',
    pillars: [
      {
        title: 'Solicitar',
        text: 'Registro digital: ocupantes, actividad y destino.',
        href: '/app/facultad/solicitar',
      },
      {
        title: 'Trazabilidad',
        text: 'Estado, responsables y fechas de cada salida.',
        href: '/app/facultad/seguimiento',
      },
      {
        title: 'Documentos',
        text: 'Orden y hoja de ruta en PDF institucional.',
        href: '/app/facultad/documentos',
      },
      {
        title: 'Reportes',
        text: 'Constancia de uso de la unidad académica.',
        href: '/app/facultad/reportes',
      },
    ],
    guide: [
      'Registre la salida aquí: ya no hace falta el oficio físico para iniciar el trámite.',
      'Las internas las autoriza Secretaría; las externas pasan por la Gerencia Administrativa.',
      'En seguimiento ve quién actuó y cuándo. El PDF queda como constancia.',
    ],
  },
  docente: {
    promise:
      'Solicita el vehículo para prácticas, visitas o gestiones, invita participantes y descarga la orden en PDF.',
    pillars: [
      {
        title: 'Solicitar',
        text: 'Trámite digital para la práctica, visita o gestión.',
        href: '/app/docente/solicitar',
      },
      {
        title: 'Seguimiento',
        text: 'Quién autorizó, qué falta y en qué fecha sale.',
        href: '/app/docente/flujo',
      },
      {
        title: 'Participantes',
        text: 'Invitaciones y confirmaciones del viaje.',
        href: '/app/docente/participantes',
      },
      {
        title: 'Documentos',
        text: 'Orden de movilización lista para archivo.',
        href: '/app/docente/documentos',
      },
    ],
    guide: [
      'Una solicitud interna no espera a la Gerencia Administrativa; una externa sí.',
      'Invite a estudiantes y docentes: el sistema deja constancia de quién viaja.',
      'Cuando esté autorizada, descargue el PDF. No dependa del papel suelto.',
    ],
  },
  gerencia_administrativa: {
    promise:
      'Autoriza o rechaza los viajes externos y deja constancia de cada decisión.',
    pillars: [
      {
        title: 'Pendientes',
        text: 'Externas que esperan autorización académica.',
        href: '/app/gerencia-administrativa/pendientes',
      },
      {
        title: 'Historial',
        text: 'Trazabilidad de vistos buenos y rechazos.',
        href: '/app/gerencia-administrativa/historial',
      },
      {
        title: 'Documentos',
        text: 'Respaldos PDF del trámite.',
        href: '/app/gerencia-administrativa/documentos',
      },
      {
        title: 'Reportes',
        text: 'Informe del periodo para la dirección.',
        href: '/app/gerencia-administrativa/reportes',
      },
    ],
    guide: [
      'Solo ve movilizaciones externas: las internas las resuelve Secretaría.',
      'Autorice o rechace con observación; queda registrado quién decidió.',
      'El informe mensual concentra lo atendido en el periodo.',
    ],
  },
  conductor: {
    promise:
      'Acepta o rechaza sus viajes, sigue la hoja de ruta y registra combustible y novedades de la unidad.',
    pillars: [
      {
        title: 'Viajes',
        text: 'Aceptar o rechazar la asignación.',
        href: '/app/conductor/viajes',
      },
      {
        title: 'Hoja de ruta',
        text: 'Recorrido y paradas del servicio.',
        href: '/app/conductor/hoja-ruta',
      },
      {
        title: 'Combustible',
        text: 'Tickets de despacho de la unidad.',
        href: '/app/conductor/combustible',
      },
      {
        title: 'Novedades',
        text: 'Fallas o observaciones para taller.',
        href: '/app/conductor/novedades',
      },
    ],
    guide: [
      'Si no puede cubrir el viaje, rechace a tiempo para reasignar.',
      'Registre paradas y kilometraje: alimentan reportes de uso de la flota.',
      'Una novedad a tiempo evita un mantenimiento solo correctivo.',
    ],
  },
  mecanico: {
    promise:
      'Atiende las órdenes de taller, registra inspecciones y lubricantes, y consulta el historial de cada unidad.',
    pillars: [
      {
        title: 'Órdenes',
        text: 'Trabajo preventivo y correctivo abierto.',
        href: '/app/mecanico/ordenes',
      },
      {
        title: 'Inspección',
        text: 'Acta de entrega y recepción de la unidad.',
        href: '/app/mecanico/inspeccion',
      },
      {
        title: 'Lubricantes',
        text: 'Control de aceite antes de que falle el motor.',
        href: '/app/mecanico/lubricantes',
      },
      {
        title: 'Reportes',
        text: 'Historial de la unidad para decidir.',
        href: '/app/mecanico/reportes',
      },
    ],
    guide: [
      'Priorice unidades con aceite vencido: no deben salir asignadas.',
      'Cada OT deja historial de la placa: asignaciones y taller en un solo lugar.',
      'Cierre la orden al terminar; así Secretaría ve la unidad otra vez disponible.',
    ],
  },
  estudiante: {
    promise:
      'Confirma o rechaza su participación en los viajes, sigue su estado y evalúa el servicio al terminar.',
    pillars: [
      {
        title: 'Invitaciones',
        text: 'Aceptar o rechazar la participación.',
        href: '/app/estudiante/invitaciones',
      },
      {
        title: 'Seguimiento',
        text: 'Estado del viaje en el que participa.',
        href: '/app/estudiante/flujo',
      },
      {
        title: 'Documentos',
        text: 'Orden y hoja de ruta en PDF.',
        href: '/app/estudiante/documentos',
      },
      {
        title: 'Evaluar',
        text: 'Califique el servicio al cerrar el viaje.',
        href: '/app/estudiante/evaluar',
      },
    ],
    guide: [
      'Responda la invitación: el docente necesita saber quién sube.',
      'El detalle del viaje sustituye preguntar por WhatsApp u oficio.',
      'Al volver, evalúe: esa nota mejora el servicio de la flota.',
    ],
  },
  administrador: {
    promise:
      'Crea cuentas, asigna o quita roles y bloquea el acceso de los usuarios de la plataforma.',
    pillars: [
      {
        title: 'Usuarios y roles',
        text: 'Crear cuentas, asignar o quitar roles y bloquear acceso.',
        href: '/app/administrador/usuarios',
      },
    ],
    guide: [
      'Asigne solo los roles que la persona necesita para su función.',
      'Bloquee una cuenta antes de quitarle roles si debe perder acceso de inmediato.',
      'Su propia cuenta no puede bloquearse ni perder el rol de administrador.',
    ],
  },
};
