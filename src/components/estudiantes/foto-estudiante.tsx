'use client';

import Image from 'next/image';
import { useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { actualizarFotoEstudiante } from '@/app/actions/estudiantes';
import { useToast } from '@/components/ui/toast';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { buttonClass } from '@/components/ui/button';

interface Props {
  nie: number;
  fotoUrl: string | null;
  nombre: string;
  puedeEditar: boolean;
}

/**Foto del expediente con carga/reemplazo/eliminacion (Vercel Blob) */
export function FotoEstudiante({ nie, fotoUrl, nombre, puedeEditar }: Props) {
  const t = useTranslations('estudiantes');
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<string | null>(null);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);

  const enviar = (fd: FormData) => {
    start(async () => {
      const r = await actualizarFotoEstudiante(nie, fd);
      if (r.success) {
        toast.success(t('fotoActualizada'));
        setPreview(null);
        router.refresh();
      } else {
        setPreview(null);
        toast.error(r.message);
      }
    });
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    const fd = new FormData();
    fd.set('foto', file);
    enviar(fd);
  };

  const src = preview ?? fotoUrl;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="h-32 w-32 overflow-hidden rounded-full border-2 border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
        {src ? (
          // Blob URLs no estan en next.config images: se usa <img> via unoptimized
          <Image src={src} alt={nombre} width={128} height={128} unoptimized className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-slate-400">
            {nombre.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>
      <ConfirmModal
        open={confirmarQuitar}
        title={t('fotoQuitar')}
        message={t('confirmarQuitarFoto', { nombre })}
        confirmLabel={t('fotoQuitar')}
        danger
        onConfirm={() => {
          const fd = new FormData();
          fd.set('quitar', '1');
          enviar(fd);
        }}
        onClose={() => setConfirmarQuitar(false)}
      />
      {puedeEditar && (
        <div className="flex gap-3 text-xs">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <button type="button" disabled={pending} onClick={() => input.current?.click()} className="text-xs font-medium text-intess hover:underline disabled:opacity-50 dark:text-intess-accent">
            {pending ? t('fotoSubiendo') : fotoUrl ? t('fotoCambiar') : t('fotoSubir')}
          </button>
          {fotoUrl && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirmarQuitar(true)}
              className={buttonClass.linkDanger}
            >
              {t('fotoQuitar')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
