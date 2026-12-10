import React from 'react';
import Proximamente from '../../../components/Proximamente';

// Pestaña Buscar: búsqueda de alojamientos con lista y mapa (F2.09).
const SearchScreen = () => (
  <Proximamente
    titulo="Buscar"
    icono="search-outline"
    encabezado="Encuentra alojamiento cerca de tu hospital"
    descripcion="Podrás buscar alojamientos por ciudad o cerca de ti, filtrarlos y verlos en una lista o en el mapa."
  />
);

export default SearchScreen;
