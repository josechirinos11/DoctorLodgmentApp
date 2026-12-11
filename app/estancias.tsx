import React from 'react';
import MyStaysScreen from '../src/modules/stays/screens/MyStaysScreen';

// «Mis estancias» (F3.09): se abre desde Perfil y tras solicitar una estancia. Parámetros
// `rol` (guest | host) y `aviso`. Deep link: doctorlodgment://estancias?rol=host.
export default function EstanciasScreen() {
  return <MyStaysScreen />;
}
