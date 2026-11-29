import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { RowDataPacket } from "mysql2";
import { db } from "@/lib/db";
import { crearFixtures, limpiarFixtures, CICLO_SEED, NIE_BASE, PERIODO_ABIERTO_SEED, PERIODO_CERRADO_SEED, COD_MATERIA, DUI_DOCENTE, type Fixtures } from "@/test/db-fixtures";
import { mockSession, sesionDe, type Sesion } from "@/test/mock-session";

const estado = vi.hoisted(() => ({ sesion: null as Sesion | null }));
vi.mock("@/lib/session", () => mockSession(estado));

const { getConsolidado } = await import("@/app/actions/reportes");

let fx: Fixtures;
let fechaPeriodo: string;
let diaSiguiente: string;
const NIES = [1, 2, 3].map((i) => NIE_BASE + i);
const LENTO = 30_000;

describe.skipIf(!process.env.DB_HOST)("reporte gerencial consolidado", () => {
  beforeAll(async () => {
    fx = await crearFixtures();
    const [[p]] = await db.query<RowDataPacket[]>(
      "SELECT DATE_FORMAT(fecha_inicio, '%Y-%m-%d') AS inicio, DATE_FORMAT(DATE_ADD(fecha_inicio, INTERVAL 1 DAY), '%Y-%m-%d') AS siguiente FROM periodo_evaluativo WHERE id_periodo = ?",
      [PERIODO_ABIERTO_SEED]
    );
    fechaPeriodo = p.inicio;
    diaSiguiente = p.siguiente;

    // Seccion ZT: dos Vigentes y un Retirado; la ZU queda sin matricula
    for (const [i, nie] of NIES.entries()) {
      await db.execute(
        "INSERT INTO matricula (nie, id_seccion, id_ciclo, fecha_matricula, estado, registrada_por) VALUES (?, ?, ?, '2026-01-19', ?, 1)",
        [nie, fx.idSeccion, CICLO_SEED, i === 2 ? "Retirado" : "Vigente"]
      );
    }
    // Promedios 9.00 y 4.70 (en riesgo); la nota del Retirado no cuenta
    await db.query(
      "INSERT INTO nota (nie, cod_materia, id_periodo, nota_act1, nota_act2, nota_examen, promedio, riesgo_academico, dui_docente) VALUES ?",
      [[
        [NIES[0], COD_MATERIA, PERIODO_ABIERTO_SEED, 10, 8, 9, 9, false, DUI_DOCENTE],
        [NIES[1], COD_MATERIA, PERIODO_ABIERTO_SEED, 5, 5, 4, 4.7, true, DUI_DOCENTE],
        [NIES[2], COD_MATERIA, PERIODO_ABIERTO_SEED, 1, 1, 1, 1, true, DUI_DOCENTE],
      ]]
    );
    // 3 de 4 registros cuentan como asistencia (Presente, Tardanza, Justificado)
    await db.query("INSERT INTO asistencia (nie, cod_materia, fecha, estado, dui_docente) VALUES ?", [[
      [NIES[0], COD_MATERIA, fechaPeriodo, "Presente", DUI_DOCENTE],
      [NIES[1], COD_MATERIA, fechaPeriodo, "Ausente", DUI_DOCENTE],
      [NIES[0], COD_MATERIA, diaSiguiente, "Tardanza", DUI_DOCENTE],
      [NIES[1], COD_MATERIA, diaSiguiente, "Justificado", DUI_DOCENTE],
    ]]);
    await db.query(
      "INSERT INTO incidencia (nie, id_periodo, fecha_incidencia, tipo_falta, descripcion, dui_reportante, estado) VALUES ?",
      [[
        [NIES[0], PERIODO_ABIERTO_SEED, fechaPeriodo, "Leve", "Prueba consolidado", DUI_DOCENTE, "Abierta"],
        [NIES[0], PERIODO_ABIERTO_SEED, fechaPeriodo, "Leve", "Prueba consolidado", DUI_DOCENTE, "Resuelta"],
        [NIES[1], PERIODO_ABIERTO_SEED, fechaPeriodo, "Muy Grave", "Prueba consolidado", DUI_DOCENTE, "Apelada"],
      ]]
    );
  }, LENTO);
  afterAll(async () => {
    await limpiarFixtures();
    await db.end();
  }, LENTO);

  it("consolida matricula, notas, asistencia e incidencias de la seccion en el periodo", async () => {
    estado.sesion = sesionDe(2);
    const reporte = await getConsolidado(CICLO_SEED, PERIODO_ABIERTO_SEED);
    expect(reporte).toMatchObject({ numeroPeriodo: 2, fechaInicio: fechaPeriodo });
    expect(reporte?.secciones.find((s) => s.id_seccion === fx.idSeccion)).toEqual({
      id_seccion: fx.idSeccion, grado: 1, seccion: "ZT", especialidad: expect.any(String),
      matriculados: 2, retirados: 1, trasladados: 0,
      promedio: 6.85, enRiesgo: 1, asistencia: 75,
      leves: 2, graves: 0, muyGraves: 1,
    });
    expect(reporte?.secciones.find((s) => s.id_seccion === fx.idSeccionB)).toMatchObject({
      matriculados: 0, promedio: null, enRiesgo: 0, asistencia: null, leves: 0, graves: 0, muyGraves: 0,
    });
  }, LENTO);

  it("los totales suman las secciones y cuentan las incidencias sin resolver", async () => {
    estado.sesion = sesionDe(1);
    const reporte = await getConsolidado(CICLO_SEED, PERIODO_ABIERTO_SEED);
    const suma = (k: "matriculados" | "retirados" | "enRiesgo" | "leves" | "muyGraves") => reporte!.secciones.reduce((n, s) => n + s[k], 0);
    expect(reporte?.totales).toMatchObject({
      matriculados: suma("matriculados"), retirados: suma("retirados"), enRiesgo: suma("enRiesgo"), leves: suma("leves"), muyGraves: suma("muyGraves"),
    });
    expect(reporte!.totales.incidenciasPendientes).toBeGreaterThanOrEqual(2);
  }, LENTO);

  it("otro periodo del ciclo no arrastra las notas ni las incidencias de este", async () => {
    estado.sesion = sesionDe(2);
    const reporte = await getConsolidado(CICLO_SEED, PERIODO_CERRADO_SEED);
    expect(reporte?.secciones.find((s) => s.id_seccion === fx.idSeccion)).toMatchObject({
      matriculados: 2, promedio: null, enRiesgo: 0, leves: 0, muyGraves: 0,
    });
  }, LENTO);

  it("exige reportes.consolidado y que el periodo sea del ciclo", async () => {
    for (const rol of [3, 4, 5]) {
      estado.sesion = sesionDe(rol);
      expect(await getConsolidado(CICLO_SEED, PERIODO_ABIERTO_SEED)).toBeNull();
    }
    estado.sesion = null;
    expect(await getConsolidado(CICLO_SEED, PERIODO_ABIERTO_SEED)).toBeNull();
    estado.sesion = sesionDe(2);
    expect(await getConsolidado(CICLO_SEED + 9999, PERIODO_ABIERTO_SEED)).toBeNull();
  }, LENTO);
});
