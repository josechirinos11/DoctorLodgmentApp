import React from 'react';
import Proximamente from '../../../components/Proximamente';

// Pestaña Congresos: eventos médicos desde la API (F4.09).
const EventsScreen = () => (
  <Proximamente
    titulo="Congresos"
    icono="calendar-outline"
    encabezado="Congresos y eventos médicos"
    descripcion="Podrás consultar congresos y jornadas por especialidad, confirmar tu asistencia y ver alojamientos cercanos al evento."
  />
);

export default EventsScreen;
