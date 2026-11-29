import { useTranslations } from 'next-intl';
import { EstadoEstudiante } from '@/types/persona';
import { Badge, TONO_ESTUDIANTE } from '@/components/ui/badge';

export function EstadoEstudianteBadge({ estado }: { estado: EstadoEstudiante }) {
  const t = useTranslations('estudiantes');
  return <Badge tono={TONO_ESTUDIANTE[estado]}>{t(`estados.${estado}`)}</Badge>;
}
