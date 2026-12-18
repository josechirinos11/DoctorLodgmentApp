import { useEffect, useRef } from 'react';

import { alBloquearUsuario } from '../services/moderacion';

// Llama a `fn(usuarioId)` cada vez que se bloquea a alguien desde cualquier pantalla (F7.09), para
// quitar al momento lo suyo de la lista. `fn` puede cambiar en cada render.
export function useAlBloquear(fn: (usuarioId: string) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => alBloquearUsuario((id) => ref.current(id)), []);
}
