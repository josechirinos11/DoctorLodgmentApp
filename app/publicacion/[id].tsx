import React from 'react';
import RequiereSesion from '../../src/components/RequiereSesion';
import PostDetailScreen from '../../src/modules/home/screens/PostDetailScreen';

// Una publicación con sus comentarios (F5.11). Parámetro opcional ?comentar=1 (abre el teclado).
// Deep link: doctorlodgment://publicacion/<id>.
export default function PublicacionScreen() {
  return (
    <RequiereSesion>
      <PostDetailScreen />
    </RequiereSesion>
  );
}
