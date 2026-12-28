# Versión amigable con el usuario

La asignación muestra la solicitud, conductor, vehículo y viaje asociado a cada
recurso, incluso cuando no se puede seleccionar. Administrador y Secretaría
disponen de una consulta de solicitudes y asignaciones con búsqueda y filtros.

## Cambios

- Formularios con campos obligatorios, validaciones y motivos de rechazo visibles;
  protección frente a envíos repetidos y conservación de datos ante errores.
- Navegación por teclado, retorno de foco, menú móvil, contraste, etiquetas de
  controles y ayudas contextuales.
- Historiales y selectores que recorren las páginas completas de la API.
- Estados de carga, error y reintento diferenciados de las listas vacías.
- Edición de datos del perfil sin cambiar roles, contraseñas ni identificadores
  provisionales accidentalmente.
- Paradas manuales y GPS con controles de datos recientes y mensajes de envío;
  recuperación de la sesión tras una interrupción temporal del servidor.
- Evaluación de viajes sin formularios duplicados; taller y liquidaciones con
  mensajes claros; informes con etiquetas y filtros coherentes.
- Descarga del documento original, espera de conversión PDF y vínculos correctos
  de solicitudes, órdenes y novedades.

## Actualización

Actualizar primero el backend correspondiente y ejecutar su migración pendiente
`2026_12_28_000001_add_dispute_observation_to_compensations`. Configurar
`VITE_API_BASE_URL` para el entorno y ejecutar `npm ci`, `npm test`,
`npm run lint` y `npm run build`. No copiar archivos de entorno de otro equipo.

## Alcance comprobado

20 pruebas automáticas del frontend, ESLint y compilación de producción. Se
realizaron recorridos con cuentas ficticias y revisiones de teclado, foco,
contraste y reflujo en estados seleccionados. El modo de auditoría es opcional.

No es una certificación WCAG ni una declaración de usabilidad perfecta. Quedan
pruebas con lector real (pausado por decisión de la usuaria), navegadores
independientes, teléfono físico, zoom y participantes reales. Las valoraciones
ficticias de recorridos funcionales no representan un piloto ni puntuaciones SUS.
