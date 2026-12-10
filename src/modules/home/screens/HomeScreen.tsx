import React from 'react';
import Proximamente from '../../../components/Proximamente';
import { useAuth } from '../../../context/AuthContext';

// Pestaña Inicio: aquí irá el feed de publicaciones (F5.10).
const HomeScreen = () => {
  const { user } = useAuth();
  const nombre = user?.name?.trim();

  return (
    <Proximamente
      titulo="Inicio"
      icono="newspaper-outline"
      saludo={nombre ? `Hola, ${nombre}` : 'Hola'}
      encabezado="Tu feed de novedades médicas"
      descripcion="Aquí verás las publicaciones de los médicos que sigues y de tus grupos por especialidad, y podrás compartir las tuyas."
    />
  );
};

export default HomeScreen;
