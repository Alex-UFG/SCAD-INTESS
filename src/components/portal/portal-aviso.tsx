import { Alert } from '@/components/ui/alert';

/**Pagina del portal sin datos que mostrar (cuenta sin vincular o sin matriculas) */
export function PortalAviso({ title, texto }: { title: string; texto: string }) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-xl font-bold text-intess-dark dark:text-slate-100">{title}</h1>
      <Alert tono="warning" className="mt-6">{texto}</Alert>
    </div>
  );
}
