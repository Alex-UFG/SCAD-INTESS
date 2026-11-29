import { getTranslations } from 'next-intl/server';
import { getEstudiantePorNie } from '@/app/actions/estudiantes';
import { EstudianteForm } from '@/components/estudiantes/estudiante-form';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { requirePermiso } from '@/lib/permisos';

export const dynamic = 'force-dynamic';

export default async function EditarEstudiantePage({ params }: { params: Promise<{ nie: string }> }) {
  if (!(await requirePermiso('matricula.editar'))) redirect('/dashboard');
  const resolvedParams = await params;
  if (!/^\d+$/.test(resolvedParams.nie)) return notFound();
  const nie = parseInt(resolvedParams.nie);

  const [t, tCommon, estudiante] = await Promise.all([
    getTranslations('estudiantes'),
    getTranslations('common'),
    getEstudiantePorNie(nie),
  ]);
  if (!estudiante) return notFound();

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-6">
        <Link href={`/dashboard/estudiantes/${nie}`} className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
          ← {tCommon('volver')}
        </Link>
        <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{t('editarTitle')}</h1>
      </div>

      <EstudianteForm
        nie={nie}
        defaultValues={{
          nie: estudiante.nie,
          primer_nombre: estudiante.primer_nombre,
          segundo_nombre: estudiante.segundo_nombre ?? '',
          primer_apellido: estudiante.primer_apellido,
          segundo_apellido: estudiante.segundo_apellido ?? '',
          fecha_nacimiento: new Date(estudiante.fecha_nacimiento).toISOString().slice(0, 10),
          genero: estudiante.genero,
          direccion: estudiante.direccion ?? '',
        }}
      />
    </div>
  );
}
