'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { debeIrAlPortal, RUTA_PORTAL } from '@/lib/estudiante-guard';

/**Lleva al rol Estudiante a su portal si abre una ruta del personal */
export function PortalEstudianteGuard({ rol }: { rol: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const redirigir = debeIrAlPortal(rol, pathname);

  useEffect(() => {
    if (redirigir) router.replace(RUTA_PORTAL);
  }, [redirigir, router]);

  return null;
}
