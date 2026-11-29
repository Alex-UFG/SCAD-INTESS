import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { EstudianteForm } from '@/components/estudiantes/estudiante-form';
import { requirePermiso } from '@/lib/permisos';
import { redirect } from 'next/navigation';

export default async function NuevoEstudiantePage() {
  if (!(await requirePermiso('matricula.crear'))) redirect('/dashboard');
  const t = await getTranslations('estudiantes');
  const tCommon = await getTranslations('common');

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-6">
        <Link href="/dashboard/estudiantes" className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
          ← {tCommon('volver')}
        </Link>
        <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('registrarTitle')}</h1>
      </div>

      <EstudianteForm />
    </div>
  );
}
