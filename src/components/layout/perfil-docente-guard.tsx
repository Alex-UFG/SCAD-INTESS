'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { necesitaCompletarPerfil, RUTA_COMPLETAR_PERFIL } from '@/lib/docente-guard';
import { ROL_DOCENTE } from '@/lib/roles';
import { Alert } from '@/components/ui/alert';

export function PerfilDocenteGuard({ pendiente }: { pendiente: boolean }) {
  const t = useTranslations('docentes.guard');
  const pathname = usePathname();
  const router = useRouter();
  const redirigir = pendiente && necesitaCompletarPerfil(ROL_DOCENTE, false, pathname);

  useEffect(() => {
    if (redirigir) router.replace(RUTA_COMPLETAR_PERFIL);
  }, [redirigir, router]);

  if (!pendiente) return null;
  return (
    <Alert tono="warning" className="rounded-none border-x-0 border-t-0">
      {t('texto')}{' '}
      <Link href={RUTA_COMPLETAR_PERFIL} className="font-semibold underline">{t('enlace')}</Link>
    </Alert>
  );
}
