/**
 * Medidas comunes de los controles de la app (F9.13). Mismo criterio que la web (F9.12,
 * variables `--dl-*` de `src/estilos/app.css`), con los mínimos táctiles del móvil
 * (44 pt en iOS, 48 dp en Android).
 *
 * - Todo campo de una línea, selector (fecha, lista, ubicación) y botón normal mide `altoControl`.
 * - Los botones pequeños (en tarjetas, cabeceras de sección, barras de chat), las pestañas y los
 *   conmutadores miden `altoControlSm`.
 * - Botones de solo icono: `botonIcono` (cabeceras, visores, contadores); compactos
 *   `botonIconoSm` sobre fotos o en filas densas, siempre con `hitSlop={AREA_TOQUE_SM}`
 *   para que el área táctil llegue a 44.
 * - Chips seleccionables (filtros, opciones): `altoChip` con `hitSlop={AREA_TOQUE_SM}`.
 *
 * No poner alturas sueltas por pantalla: usar estas medidas. `npm test` lo comprueba con
 * `scripts/auditar-medidas.mjs` (estilos de controles con altos numéricos fijos).
 */
export const Medidas = {
  /** Campos de una línea, selectores y botones normales. */
  altoControl: 48,
  /** Botones pequeños, pestañas, conmutadores y campos de la barra de un chat. */
  altoControlSm: 44,
  /** Campos de varias líneas (descripciones, motivos, mensajes largos). */
  altoMultilinea: 120,
  /** Campo del texto de una publicación (nueva o editada). */
  altoMultilineaGrande: 140,
  /** Botones de solo icono (cabecera, visor de fotos, contadores). */
  botonIcono: 44,
  /** Botones de solo icono compactos (sobre fotos, filas densas). Con `hitSlop={AREA_TOQUE_SM}`. */
  botonIconoSm: 36,
  /** Chips seleccionables. Con `hitSlop={AREA_TOQUE_SM}`. */
  altoChip: 36,
  /** Icono normal dentro de botones y campos. */
  icono: 20,
  /** Icono de botones compactos y chips. */
  iconoSm: 16,
  /** Icono de los botones de cabecera (atrás, cerrar, acciones). */
  iconoCabecera: 24,
  /** Relleno horizontal de los campos. */
  rellenoCampo: 12,
  /** Tamaño de letra de los campos y botones normales. */
  letraControl: 16,
  /** Tamaño de letra de la etiqueta de un campo. */
  letraEtiqueta: 14,
  /** Separación entre la etiqueta y su campo. */
  separacionEtiqueta: 8,
  /** Separación vertical entre campos de un formulario. */
  separacionCampos: 16,
  /** Radio de los campos. */
  radioCampo: 12,
} as const;

/** Área táctil extra de los controles compactos (36 + 4 + 4 = 44). */
export const AREA_TOQUE_SM = { top: 4, bottom: 4, left: 4, right: 4 } as const;

export default Medidas;
