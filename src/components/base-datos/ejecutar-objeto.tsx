'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ejecutarObjeto, type ResultadoObjeto } from '@/app/actions/objetos-bd';
import { Alert } from '@/components/ui/alert';
import { buttonClass } from '@/components/ui/button';
import { inputSmClass } from '@/components/ui/form-field';
import { TablaResultado } from '@/components/base-datos/tabla-resultado';

export interface CampoObjeto {
  name: string;
  label: string;
  placeholder?: string;
  /**Si se indica, el campo es un desplegable */
  opciones?: { value: string; label: string }[];
  opcional?: boolean;
}

interface Props {
  /**Nombre del objeto en la base, p. ej. sp_boleta_estudiante */
  objeto: string;
  /**Firma tal como esta declarada en el script */
  firma: string;
  descripcion: string;
  campos: CampoObjeto[];
  textos: { ejecutar: string; ejecutando: string; resultado: string; sinFilas: string; error: string };
}

/**Tarjeta que ejecuta una funcion o procedimiento almacenado y muestra lo que devuelve */
export function EjecutarObjeto({ objeto, firma, descripcion, campos, textos }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [resultado, setResultado] = useState<ResultadoObjeto | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setPending(true);
    try {
      const r = await ejecutarObjeto(objeto, Object.fromEntries([...datos.entries()].map(([k, v]) => [k, String(v)])));
      setResultado(r);
      if (r.ok) router.refresh();
    } catch {
      setResultado({ ok: false });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <p className="break-all font-mono text-sm font-semibold text-intess-dark dark:text-slate-100">{firma}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{descripcion}</p>

      <form onSubmit={onSubmit} className="mt-4 flex flex-wrap items-end gap-3">
        {campos.map((c) => (
          <label key={c.name} className="flex min-w-32 flex-1 flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            {c.label}
            {c.opciones ? (
              <select name={c.name} required={!c.opcional} defaultValue={c.opciones[0]?.value ?? ''} className={inputSmClass}>
                {c.opciones.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            ) : (
              <input name={c.name} required={!c.opcional} placeholder={c.placeholder} autoComplete="off" className={inputSmClass} />
            )}
          </label>
        ))}
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? textos.ejecutando : textos.ejecutar}
        </button>
      </form>

      {resultado && (
        <div className="mt-4 space-y-3">
          {!resultado.ok && <Alert tono="error">{resultado.mensaje ?? textos.error}</Alert>}
          {resultado.ok && resultado.mensaje !== undefined && (
            <Alert tono={resultado.mensaje.startsWith('ROLLBACK') ? 'warning' : 'success'}>
              <span className="font-semibold">{textos.resultado}:</span> <span className="font-mono">{resultado.mensaje}</span>
            </Alert>
          )}
          {resultado.ok && resultado.columnas && (
            <TablaResultado columnas={resultado.columnas} filas={resultado.filas ?? []} vacio={textos.sinFilas} />
          )}
        </div>
      )}
    </div>
  );
}
