-- ============================================================================
-- SCAD-INTESS - Vistas
-- Script: 002_vistas.sql
-- Motor:  MySQL 8.0+
-- Nota:   Vistas con calculos y agregados que consume la aplicacion: evitan
--         repetir las mismas uniones y formulas en cada pantalla.
--         CREATE OR REPLACE: el script se puede volver a ejecutar.
--
--         Quien las usa:
--           vw_ocupacion_secciones       Secciones (cupo de cada seccion)
--           vw_rendimiento_estudiante    Boleta de notas y "Mis notas"
--           vw_resumen_asistencia        Detalle de asistencia y "Mi asistencia"
--           vw_carga_docente             Carga academica, Notas y Pase de lista
--           vw_estudiantes_matriculados  Listado de matriculas
-- Autor:  Alexander Cortez
-- ============================================================================

USE scad_intess;

-- ----------------------------------------------------------------------------
-- vw_ocupacion_secciones
-- Cupo de cada seccion: matriculas vigentes, cupos libres, porcentaje de
-- ocupacion y una clasificacion (LLENA / CASI LLENA / DISPONIBLE).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_ocupacion_secciones AS
SELECT s.id_seccion,
       s.id_ciclo,
       c.anio,
       CONCAT(s.grado, '° ', s.nombre) AS seccion,
       esp.nombre AS especialidad,
       s.capacidad_max,
       COUNT(m.id_matricula) AS matriculados,
       CAST(s.capacidad_max AS SIGNED) - COUNT(m.id_matricula) AS cupos_libres,
       ROUND(COUNT(m.id_matricula) / s.capacidad_max * 100, 2) AS porcentaje_ocupacion,
       CASE
         WHEN CAST(s.capacidad_max AS SIGNED) - COUNT(m.id_matricula) <= 0 THEN 'LLENA'
         WHEN CAST(s.capacidad_max AS SIGNED) - COUNT(m.id_matricula) <= 5 THEN 'CASI LLENA'
         ELSE 'DISPONIBLE'
       END AS estado_cupo
  FROM seccion s
  INNER JOIN especialidad esp ON esp.id_especialidad = s.id_especialidad
  INNER JOIN ciclo_escolar c ON c.id_ciclo = s.id_ciclo
  LEFT JOIN matricula m ON m.id_seccion = s.id_seccion AND m.estado = 'Vigente'
 GROUP BY s.id_seccion, s.id_ciclo, c.anio, s.grado, s.nombre, esp.nombre, s.capacidad_max;

-- ----------------------------------------------------------------------------
-- vw_rendimiento_estudiante
-- Rendimiento de cada estudiante por periodo: materias con nota registrada,
-- cuantas ya tienen promedio, promedio general, materias en riesgo y situacion.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_rendimiento_estudiante AS
SELECT n.nie,
       CONCAT_WS(' ', e.primer_nombre, e.segundo_nombre, e.primer_apellido, e.segundo_apellido) AS estudiante,
       c.anio,
       p.id_periodo,
       p.numero AS periodo,
       COUNT(*) AS materias,
       COUNT(n.promedio) AS materias_calificadas,
       ROUND(AVG(n.promedio), 2) AS promedio_general,
       MIN(n.promedio) AS nota_mas_baja,
       MAX(n.promedio) AS nota_mas_alta,
       COALESCE(SUM(n.riesgo_academico), 0) AS materias_en_riesgo,
       CASE
         WHEN COUNT(n.promedio) = 0 THEN 'SIN NOTAS'
         WHEN SUM(n.riesgo_academico) > 0 THEN 'EN RIESGO'
         ELSE 'APROBADO'
       END AS situacion
  FROM nota n
  INNER JOIN estudiante e ON e.nie = n.nie
  INNER JOIN periodo_evaluativo p ON p.id_periodo = n.id_periodo
  INNER JOIN ciclo_escolar c ON c.id_ciclo = p.id_ciclo
 GROUP BY n.nie, e.primer_nombre, e.segundo_nombre, e.primer_apellido, e.segundo_apellido,
          c.anio, p.id_periodo, p.numero;

-- ----------------------------------------------------------------------------
-- vw_resumen_asistencia
-- Asistencia de cada estudiante matriculado en su ciclo: clases registradas,
-- desglose por estado, porcentaje de asistencia y si esta bajo el minimo (80 %).
-- Tardanzas y ausencias justificadas cuentan como asistencia.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_resumen_asistencia AS
SELECT m.nie,
       CONCAT_WS(' ', e.primer_nombre, e.segundo_nombre, e.primer_apellido, e.segundo_apellido) AS estudiante,
       m.id_ciclo,
       c.anio,
       m.id_seccion,
       CONCAT(s.grado, '° ', s.nombre) AS seccion,
       COUNT(a.id_asistencia) AS clases,
       COALESCE(SUM(a.estado = 'Presente'), 0) AS presentes,
       COALESCE(SUM(a.estado = 'Ausente'), 0) AS ausentes,
       COALESCE(SUM(a.estado = 'Tardanza'), 0) AS tardanzas,
       COALESCE(SUM(a.estado = 'Justificado'), 0) AS justificados,
       ROUND(SUM(a.estado <> 'Ausente') / COUNT(a.id_asistencia) * 100, 2) AS porcentaje_asistencia,
       CASE
         WHEN COUNT(a.id_asistencia) = 0 THEN 'SIN REGISTROS'
         WHEN SUM(a.estado <> 'Ausente') / COUNT(a.id_asistencia) * 100 < 80 THEN 'BAJO EL MINIMO'
         ELSE 'NORMAL'
       END AS situacion
  FROM matricula m
  INNER JOIN estudiante e ON e.nie = m.nie
  INNER JOIN seccion s ON s.id_seccion = m.id_seccion
  INNER JOIN ciclo_escolar c ON c.id_ciclo = m.id_ciclo
  LEFT JOIN asistencia a ON a.nie = m.nie AND a.fecha BETWEEN c.fecha_inicio AND c.fecha_fin
 GROUP BY m.nie, e.primer_nombre, e.segundo_nombre, e.primer_apellido, e.segundo_apellido,
          m.id_ciclo, c.anio, m.id_seccion, s.grado, s.nombre;

-- ----------------------------------------------------------------------------
-- vw_carga_docente
-- Carga academica lista para mostrar: docente, materia, seccion, especialidad
-- y ciclo, con el numero de estudiantes que atiende en cada una.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_carga_docente AS
SELECT ca.id_carga,
       ca.dui_docente,
       d.id_usuario AS id_usuario_docente,
       CONCAT_WS(' ', d.primer_nombre, d.primer_apellido) AS docente,
       d.primer_apellido AS docente_apellido,
       ca.cod_materia,
       mat.nombre AS materia,
       mat.unidades_valorativas,
       ca.id_seccion,
       s.nombre AS seccion,
       s.grado,
       esp.nombre AS especialidad,
       ca.id_ciclo,
       c.anio,
       c.estado AS ciclo_estado,
       (SELECT COUNT(*) FROM matricula m
         WHERE m.id_seccion = ca.id_seccion AND m.estado = 'Vigente') AS estudiantes
  FROM carga_academica ca
  INNER JOIN docente d ON d.dui_docente = ca.dui_docente
  INNER JOIN materia mat ON mat.cod_materia = ca.cod_materia
  INNER JOIN seccion s ON s.id_seccion = ca.id_seccion
  INNER JOIN especialidad esp ON esp.id_especialidad = s.id_especialidad
  INNER JOIN ciclo_escolar c ON c.id_ciclo = ca.id_ciclo;

-- ----------------------------------------------------------------------------
-- vw_estudiantes_matriculados
-- Matriculas con el nombre completo y la edad del estudiante, su seccion,
-- especialidad y ciclo.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_estudiantes_matriculados AS
SELECT m.id_matricula,
       e.nie,
       CONCAT_WS(' ', e.primer_nombre, e.segundo_nombre, e.primer_apellido, e.segundo_apellido) AS estudiante,
       e.primer_nombre,
       e.segundo_nombre,
       e.primer_apellido,
       e.segundo_apellido,
       e.genero,
       TIMESTAMPDIFF(YEAR, e.fecha_nacimiento, CURDATE()) AS edad,
       m.id_seccion,
       s.grado,
       s.nombre AS seccion_nombre,
       esp.nombre AS especialidad_nombre,
       m.id_ciclo,
       c.anio AS ciclo_anio,
       c.estado AS ciclo_estado,
       m.estado,
       m.fecha_matricula
  FROM matricula m
  INNER JOIN estudiante e ON e.nie = m.nie
  INNER JOIN seccion s ON s.id_seccion = m.id_seccion
  INNER JOIN especialidad esp ON esp.id_especialidad = s.id_especialidad
  INNER JOIN ciclo_escolar c ON c.id_ciclo = m.id_ciclo;
