/** Colores de las etiquetas de método y estado HTTP, compartidos por la tabla y el detalle. */
export const METHOD_PILL: Record<string, string> = {
  POST: 'is-info',
  PUT: 'is-warn',
  PATCH: 'is-warn',
  DELETE: 'is-danger',
};

export const statusPill = (code: number) => (code >= 500 ? 'is-danger' : code >= 400 ? 'is-warn' : 'is-active');
