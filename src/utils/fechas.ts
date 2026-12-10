// Fechas de calendario de la API: se envían como 'AAAA-MM-DD' y vuelven como ISO a
// medianoche UTC ('2026-12-01T00:00:00.000Z'). Sin dependencias: se prueba con `npm test`.

const dosCifras = (n: number) => String(n).padStart(2, '0');

// Día que ve el usuario en su calendario (hora local) → 'AAAA-MM-DD' para la API.
export function aFechaDia(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosCifras(fecha.getMonth() + 1)}-${dosCifras(fecha.getDate())}`;
}

// Fecha de la API (ISO a medianoche UTC) → 'AAAA-MM-DD', sin que la zona horaria cambie el día.
export function deFechaApi(iso: string): string {
  return iso.slice(0, 10);
}
