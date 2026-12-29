import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

export default function OperationHelp() {
  const { pathname } = useLocation();
  const { roleIds } = useAuth();
  if (pathname.endsWith('/en-ruta')) return null;
  const secretary = roleIds.includes('secretaria');
  const account = /usuarios|roles/.test(pathname);
  const money = /liquidar|economico|pagos/.test(pathname);
  const workshop = /taller|inspeccion|checklist|insumos|materiales/.test(pathname);
  const documents = /documentos|reportes|historial/.test(pathname);
  const assignment = /asignar|viajes|hoja-ruta/.test(pathname);
  const evaluation = /evaluacion|invitaciones/.test(pathname);
  const guidance = account
    ? 'Puede corregir los datos de una cuenta con «Editar datos» y revertir un bloqueo reactivándola. Revise el perfil antes de guardar roles; no cree otra cuenta para corregir la existente.'
    : money
      ? 'Antes de confirmar, revise el viaje, el monto y la referencia. El conductor puede presentar una disputa mientras el pago está pendiente. Secretaría puede corregir el comprobante de una liquidación pendiente o en disputa; los registros confirmados o cerrados no se reemplazan desde este formulario.'
      : workshop
        ? 'Revise kilometraje, componentes y cantidades antes de registrar. Una recepción o consumo guardado forma parte del historial: no repita la operación para compensar un error. Solicite al responsable de taller que revise la hoja u orden y el dato que necesita corregir.'
        : documents
          ? 'Consulte la solicitud u orden de origen cuando un documento tenga datos incorrectos. Descargar o ver el archivo no modifica el trámite. Ante un error de generación, conserve los datos ingresados y vuelva a intentar cuando se resuelva el mensaje.'
          : assignment
            ? 'Antes de emitir o aceptar, revise solicitud, conductor, placa y fechas. Secretaría puede reasignar hojas pendientes o rechazadas. Si el viaje ya fue aceptado, iniciado o cerrado, solicite revisión a Secretaría indicando la hoja; no cree otra asignación para sustituirla.'
            : evaluation
              ? 'Revise el viaje antes de responder. La evaluación admite un único envío: puede cambiar estrellas y comentario antes de confirmar. Si ya respondió por error, solicite revisión a Secretaría con el número de hoja; no se ofrece un segundo envío.'
              : 'Revise los datos antes de confirmar. Puede cancelar los diálogos para seguir editando. Si una decisión ya se guardó, consulte el historial e indique a Secretaría el número de solicitud, el dato actual y la corrección requerida; no registre un trámite duplicado.';
  return (
    <details className="operation-help mt-6 rounded-xl border border-slate-200 bg-white p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Ayuda para revisar o corregir una operación</summary>
      <p className="mt-3">{guidance}</p>
      <p className="mt-2">Si aparece un error de conexión después de enviar, actualice y compruebe el resultado antes de repetir la acción.</p>
      {secretary && <div className="mt-3 flex flex-wrap gap-4">
        <Link className="underline" to="/app/secretaria/flujo">Consultar trazabilidad</Link>
        {assignment && <Link className="underline" to="/app/secretaria/reasignar">Revisar reasignaciones</Link>}
        {money && <><Link className="underline" to="/app/secretaria/liquidar">Registrar o corregir comprobante</Link><Link className="underline" to="/app/secretaria/economico">Revisar y cerrar liquidaciones</Link></>}
      </div>}
    </details>
  );
}
