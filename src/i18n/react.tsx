// Ayudas de idiomas para JSX (F9.11, como src/i18n/react.jsx de la web).
import React, { Fragment } from 'react';
import { t } from './index';

// Como t(), pero las {llaves} pueden ser elementos de React (negritas, enlaces…) dentro de la frase.
// Se pinta dentro de un <Text>:
//   <Text>{tx('Lee los {terminos} antes de seguir.', { terminos: <Text style={s.enlace}>{t('términos de uso')}</Text> })}</Text>
// Así cada idioma pone cada parte donde le corresponde en la frase.
export function tx(texto: string, vars: Record<string, React.ReactNode> = {}): React.ReactNode[] {
  const partes = t(texto).split(/(\{\w+\})/); // i18n-ignorar (la clave literal la comprueba quien llama a tx)
  return partes.map((parte, i) => {
    const m = /^\{(\w+)\}$/.exec(parte);
    if (!m || !(m[1] in vars)) return parte;
    return <Fragment key={i}>{vars[m[1]]}</Fragment>;
  });
}
