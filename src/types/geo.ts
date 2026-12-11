// Buscador de lugares de la API (GET /geo/search, F2.02).

export type Lugar = {
  name: string;
  displayName: string;
  country: string;
  countryCode: string;
  lat: number;
  lng: number;
  type: string;
  // [oeste, sur, este, norte], o null si el proveedor no lo da.
  bbox: [number, number, number, number] | null;
};

export type ResultadoLugares = { resultados: Lugar[] };
