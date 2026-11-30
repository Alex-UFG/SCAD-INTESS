'use client';

import { useLayoutEffect } from 'react';
import { cargaEnCurso } from '@/lib/navegacion';

export function MarcaCarga() {
  useLayoutEffect(() => {
    cargaEnCurso.entrar();
    return () => cargaEnCurso.salir();
  }, []);
  return null;
}
