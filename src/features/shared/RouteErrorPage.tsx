import { Link, isRouteErrorResponse, useRouteError } from 'react-router-dom';

export default function RouteErrorPage() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return <main className="mx-auto max-w-xl p-8" aria-labelledby="screen-error-title">
    <h1 id="screen-error-title">{missing ? 'No encontramos esta página' : 'No se pudo mostrar esta pantalla'}</h1>
    <p role="alert" className="my-4">{missing ? 'Compruebe la dirección o vuelva al inicio.' : 'Los datos guardados siguen en el sistema. Antes de repetir una operación, consulte su estado. Los cambios sin guardar pueden necesitar ingresarse nuevamente.'}</p>
    <div className="flex flex-wrap gap-4">
      <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Volver a cargar</button>
      <Link to="/app" className="btn btn-outline">Ir al inicio</Link>
    </div>
  </main>;
}
