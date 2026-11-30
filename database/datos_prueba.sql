-- ============================================================================
-- SCAD-INTESS - Datos de prueba
-- Script: datos_prueba.sql
-- Motor:  MySQL 8.0+ / TiDB
-- Nota:   NO es parte del esquema ni lo ejecuta run.bat: es solo para
--         desarrollo y demos. Parte de lo que ya existe (ciclo Activo, sus
--         secciones y matriculas Vigentes) y completa lo que falta: materias,
--         docentes, carga academica, notas, asistencia e incidencias.
--         Se puede ejecutar varias veces: no duplica ni pisa datos existentes.
--         Los valores salen de CRC32, asi que son los mismos en cada corrida.
-- Requiere: scripts 001 a 006 ejecutados y al menos un ciclo Activo con matriculas.
-- Autor:  Alexander Cortez
-- ============================================================================

USE scad_intess;

-- Las tablas usan utf8mb4_unicode_ci, pero no todos los clientes conectan con
-- esa colacion (el editor web de TiDB usa utf8mb4_general_ci) y comparar un
-- texto del script con una columna falla con "Illegal mix of collations".
-- Se fija aqui y, por si el cliente no conserva la sesion, cada comparacion
-- de ese tipo lleva ademas su COLLATE explicito.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ============================================================================
-- 0. LO QUE YA EXISTE (antes)
-- ============================================================================

SELECT 'materia' AS tabla, COUNT(*) AS filas FROM materia
UNION ALL SELECT 'docente', COUNT(*) FROM docente
UNION ALL SELECT 'seccion', COUNT(*) FROM seccion
UNION ALL SELECT 'carga_academica', COUNT(*) FROM carga_academica
UNION ALL SELECT 'matricula', COUNT(*) FROM matricula
UNION ALL SELECT 'nota', COUNT(*) FROM nota
UNION ALL SELECT 'asistencia', COUNT(*) FROM asistencia
UNION ALL SELECT 'incidencia', COUNT(*) FROM incidencia;

SET @ciclo := (SELECT id_ciclo FROM ciclo_escolar WHERE estado = 'Activo' ORDER BY anio DESC LIMIT 1);
SET @admin := (SELECT MIN(id_usuario) FROM usuario WHERE id_rol = 1);

-- ============================================================================
-- 1. MATERIAS
--    Para cada especialidad y grado que tenga secciones en el ciclo Activo.
--    Codigo = PREFIJO-{grado}{especialidad}{n}; cada materia pertenece a una
--    sola especialidad, por eso las basicas se repiten con codigo distinto.
-- ============================================================================

-- Basicas, comunes a todas las especialidades
INSERT IGNORE INTO materia (cod_materia, nombre, unidades_valorativas, id_especialidad, grado)
SELECT CONCAT(b.pref, '-', sg.grado, sg.id_especialidad, '1'), b.nombre, b.uv, sg.id_especialidad, sg.grado
  FROM (SELECT DISTINCT id_especialidad, grado FROM seccion WHERE id_ciclo = @ciclo) sg
  CROSS JOIN (
              SELECT 'LEN' AS pref, 'Lenguaje y Literatura' AS nombre, 4 AS uv
    UNION ALL SELECT 'MAT', 'Matemática', 4
    UNION ALL SELECT 'CIE', 'Ciencias Naturales', 3
    UNION ALL SELECT 'SOC', 'Estudios Sociales y Cívica', 3
    UNION ALL SELECT 'ING', 'Idioma Extranjero: Inglés', 2
  ) b
 WHERE NOT EXISTS (
   SELECT 1 FROM materia m
    WHERE m.id_especialidad = sg.id_especialidad AND m.grado = sg.grado AND m.nombre = b.nombre COLLATE utf8mb4_unicode_ci
 );

-- Tecnicas, propias de cada especialidad
INSERT IGNORE INTO materia (cod_materia, nombre, unidades_valorativas, id_especialidad, grado)
SELECT CONCAT(t.pref, '-', sg.grado, sg.id_especialidad, '2'), t.nombre, t.uv, sg.id_especialidad, sg.grado
  FROM (SELECT DISTINCT id_especialidad, grado FROM seccion WHERE id_ciclo = @ciclo) sg
  INNER JOIN especialidad e ON e.id_especialidad = sg.id_especialidad
  INNER JOIN (
              SELECT 'Bachillerato General' AS esp, 'INF' AS pref, 'Informática' AS nombre, 3 AS uv
    UNION ALL SELECT 'Bachillerato General', 'OPV', 'Orientación para la Vida', 2
    UNION ALL SELECT 'Desarrollo de Software', 'LOG', 'Lógica de Programación', 4
    UNION ALL SELECT 'Desarrollo de Software', 'BDD', 'Bases de Datos', 4
    UNION ALL SELECT 'Administrativo Contable', 'CON', 'Contabilidad', 4
    UNION ALL SELECT 'Administrativo Contable', 'LEG', 'Legislación Mercantil', 3
    UNION ALL SELECT 'Electronica', 'CIR', 'Circuitos Eléctricos', 4
    UNION ALL SELECT 'Electronica', 'DIB', 'Dibujo Técnico', 3
  ) t ON t.esp COLLATE utf8mb4_unicode_ci = e.nombre
 WHERE NOT EXISTS (
   SELECT 1 FROM materia m
    WHERE m.id_especialidad = sg.id_especialidad AND m.grado = sg.grado AND m.nombre = t.nombre COLLATE utf8mb4_unicode_ci
 );

-- ============================================================================
-- 2. DOCENTES DE PRUEBA
--    Cada docente exige un usuario. El password_hash es de un secreto
--    aleatorio descartado: nadie puede iniciar sesion con estas cuentas hasta
--    que un Admin use "Restablecer contrasena" en Usuarios.
-- ============================================================================

INSERT IGNORE INTO usuario (email, password_hash, id_rol, estado)
SELECT CONCAT('docente.prueba', x.n, '@intess.edu.sv'),
       '$2b$10$3FclVJcHzbYzpLO3Gjkfg.XZjF3duvJ7Ev4xvhyFs0xisPchUNkCq', 5, 'Activo'
  FROM (
              SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
    UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10
    UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14
  ) x;

INSERT IGNORE INTO docente
  (dui_docente, id_usuario, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido, id_especialidad, telefono, estado, fecha_ingreso)
SELECT CONCAT('9', LPAD(d.n, 7, '0'), '-', MOD(d.n, 10)), u.id_usuario, d.n1, d.n2, d.a1, d.a2, e.id_especialidad,
       CONCAT('7000-', LPAD(d.n, 4, '0')), 'Activo', '2024-01-15'
  FROM (
              SELECT 1 AS n, 'María' AS n1, 'Elena' AS n2, 'Hernández' AS a1, 'López' AS a2, 'Bachillerato General' AS esp
    UNION ALL SELECT 2, 'José', 'Roberto', 'Martínez', 'Flores', 'Bachillerato General'
    UNION ALL SELECT 3, 'Ana', 'Gabriela', 'Ramírez', 'Cruz', 'Desarrollo de Software'
    UNION ALL SELECT 4, 'Carlos', 'Ernesto', 'Portillo', 'Mejía', 'Desarrollo de Software'
    UNION ALL SELECT 5, 'Sandra', 'Beatriz', 'Guzmán', 'Rivas', 'Administrativo Contable'
    UNION ALL SELECT 6, 'Luis', 'Alberto', 'Orellana', 'Campos', 'Electronica'
    UNION ALL SELECT 7, 'Patricia', 'Carolina', 'Menjívar', 'Sosa', 'Bachillerato General'
    UNION ALL SELECT 8, 'Ricardo', 'Antonio', 'Ayala', 'Bonilla', 'Bachillerato General'
    UNION ALL SELECT 9, 'Claudia', 'Marcela', 'Vásquez', 'Henríquez', 'Desarrollo de Software'
    UNION ALL SELECT 10, 'Óscar', 'Armando', 'Chávez', 'Pineda', 'Desarrollo de Software'
    UNION ALL SELECT 11, 'Karla', 'Vanessa', 'Escobar', 'Trejo', 'Administrativo Contable'
    UNION ALL SELECT 12, 'Mauricio', 'Enrique', 'Zelaya', 'Cortez', 'Administrativo Contable'
    UNION ALL SELECT 13, 'Roxana', 'Elizabeth', 'Alvarado', 'Reyes', 'Electronica'
    UNION ALL SELECT 14, 'Héctor', 'Manuel', 'Funes', 'Aguilar', 'Electronica'
  ) d
  INNER JOIN usuario u ON u.email = CONCAT('docente.prueba', d.n, '@intess.edu.sv') COLLATE utf8mb4_unicode_ci
  LEFT JOIN especialidad e ON e.nombre = d.esp COLLATE utf8mb4_unicode_ci;

-- Nombre visible del usuario (el que muestra la cabecera y la tabla de Usuarios)
INSERT IGNORE INTO usuario_preferencia (id_usuario, clave, valor)
SELECT d.id_usuario, 'nombre', CONCAT_WS(' ', d.primer_nombre, d.primer_apellido)
  FROM docente d
  INNER JOIN usuario u ON u.id_usuario = d.id_usuario
 WHERE u.email LIKE 'docente.prueba%@intess.edu.sv';

-- Usuarios con rol Docente que aun no completaron su perfil: se les crea uno
-- para que reciban carga y puedan probar notas y asistencia. Salta la pantalla
-- "Completar perfil"; el DUI es ficticio (8 + id de usuario).
INSERT IGNORE INTO docente
  (dui_docente, id_usuario, primer_nombre, primer_apellido, telefono, estado, fecha_ingreso)
SELECT CONCAT('8', LPAD(u.id_usuario, 7, '0'), '-0'), u.id_usuario,
       COALESCE(SUBSTRING_INDEX(p.valor, ' ', 1), 'Docente'),
       COALESCE(SUBSTRING_INDEX(p.valor, ' ', -1), 'Prueba'),
       '7000-0000', 'Activo', '2024-01-15'
  FROM usuario u
  LEFT JOIN usuario_preferencia p ON p.id_usuario = u.id_usuario AND p.clave = 'nombre'
 WHERE u.id_rol = 5 AND u.estado = 'Activo'
   AND NOT EXISTS (SELECT 1 FROM docente d WHERE d.id_usuario = u.id_usuario);

-- ============================================================================
-- 3. DOCENTE GUIA de las secciones que no tienen (reparto en ronda)
-- ============================================================================

UPDATE seccion s
  INNER JOIN (
    SELECT id_seccion, ROW_NUMBER() OVER (ORDER BY id_seccion) AS rn
      FROM seccion WHERE id_ciclo = @ciclo AND dui_docente_guia IS NULL
  ) x ON x.id_seccion = s.id_seccion
  INNER JOIN (
    SELECT dc.dui_docente, ROW_NUMBER() OVER (ORDER BY dc.dui_docente) AS rn, COUNT(*) OVER () AS total
      FROM docente dc INNER JOIN usuario u ON u.id_usuario = dc.id_usuario AND u.id_rol = 5
     WHERE dc.estado = 'Activo'
  ) d ON d.rn = MOD(x.rn - 1, d.total) + 1
   SET s.dui_docente_guia = d.dui_docente;

-- ============================================================================
-- 4. CARGA ACADEMICA
--    Cada materia activa de la especialidad y grado de la seccion que aun no
--    tenga docente recibe uno, en ronda entre los docentes Activos cuyo
--    usuario conserva el rol Docente (un perfil docente de alguien que ya
--    tiene otro rol no recibe carga nueva).
-- ============================================================================

INSERT IGNORE INTO carga_academica (dui_docente, cod_materia, id_seccion, id_ciclo)
SELECT d.dui_docente, p.cod_materia, p.id_seccion, @ciclo
  FROM (
    SELECT s.id_seccion, m.cod_materia, ROW_NUMBER() OVER (ORDER BY s.id_seccion, m.cod_materia) AS rn
      FROM seccion s
      INNER JOIN materia m ON m.id_especialidad = s.id_especialidad AND m.grado = s.grado AND m.activa = TRUE
     WHERE s.id_ciclo = @ciclo
       AND NOT EXISTS (
         SELECT 1 FROM carga_academica ca
          WHERE ca.id_seccion = s.id_seccion AND ca.cod_materia = m.cod_materia AND ca.id_ciclo = @ciclo
       )
  ) p
  INNER JOIN (
    SELECT dc.dui_docente, ROW_NUMBER() OVER (ORDER BY dc.dui_docente) AS rn, COUNT(*) OVER () AS total
      FROM docente dc INNER JOIN usuario u ON u.id_usuario = dc.id_usuario AND u.id_rol = 5
     WHERE dc.estado = 'Activo'
  ) d ON d.rn = MOD(p.rn - 1, d.total) + 1;

-- ============================================================================
-- 5. NOTAS
--    Una por estudiante Vigente, materia de su seccion y periodo Cerrado o
--    Abierto. Cada estudiante tiene un nivel base (5.30 a 9.49) y cada nota
--    varia +-1.50 alrededor, asi hay aprobados y en riesgo (< 6.00).
--    Periodo Cerrado: notas completas y bloqueadas. Periodo Abierto: ~30 % sin
--    examen todavia, por lo que su promedio queda pendiente.
--    Promedio = Act1 35 % + Act2 35 % + Examen 30 % (igual que lib/notas.ts).
-- ============================================================================

INSERT IGNORE INTO nota
  (nie, cod_materia, id_periodo, nota_act1, nota_act2, nota_examen, promedio, riesgo_academico, dui_docente, bloqueada)
SELECT q.nie, q.cod_materia, q.id_periodo, q.a1, q.a2, q.ex,
       CASE WHEN q.ex IS NULL THEN NULL ELSE ROUND(q.a1 * 0.35 + q.a2 * 0.35 + q.ex * 0.30, 2) END,
       CASE WHEN q.ex IS NULL THEN FALSE ELSE ROUND(q.a1 * 0.35 + q.a2 * 0.35 + q.ex * 0.30, 2) < 6 END,
       q.dui_docente, q.cerrado
  FROM (
    SELECT b.nie, b.cod_materia, b.id_periodo, b.dui_docente, b.cerrado,
           LEAST(10, GREATEST(0, ROUND(b.base + (CAST(CRC32(CONCAT(b.nie, b.cod_materia, b.id_periodo, 'a1')) % 301 AS SIGNED) - 150) / 100, 2))) AS a1,
           LEAST(10, GREATEST(0, ROUND(b.base + (CAST(CRC32(CONCAT(b.nie, b.cod_materia, b.id_periodo, 'a2')) % 301 AS SIGNED) - 150) / 100, 2))) AS a2,
           CASE
             WHEN b.cerrado = 0 AND CRC32(CONCAT(b.nie, b.cod_materia, 'px')) % 10 < 3 THEN NULL
             ELSE LEAST(10, GREATEST(0, ROUND(b.base + (CAST(CRC32(CONCAT(b.nie, b.cod_materia, b.id_periodo, 'ex')) % 301 AS SIGNED) - 150) / 100, 2)))
           END AS ex
      FROM (
        SELECT m.nie, ca.cod_materia, p.id_periodo, ca.dui_docente,
               (p.estado = 'Cerrado') AS cerrado,
               5.30 + (CRC32(CONCAT('b', m.nie)) % 420) / 100 AS base
          FROM matricula m
          INNER JOIN (
            SELECT id_seccion, cod_materia, MIN(dui_docente) AS dui_docente
              FROM carga_academica WHERE id_ciclo = @ciclo GROUP BY id_seccion, cod_materia
          ) ca ON ca.id_seccion = m.id_seccion
          INNER JOIN periodo_evaluativo p ON p.id_ciclo = m.id_ciclo AND p.estado IN ('Cerrado', 'Abierto')
         WHERE m.id_ciclo = @ciclo AND m.estado = 'Vigente'
      ) b
  ) q;

-- ============================================================================
-- 6. ASISTENCIA
--    Desde el inicio del primer periodo Cerrado/Abierto hasta el cierre del
--    ultimo (o hoy, lo que ocurra antes). Cada materia tiene clase dos dias
--    fijos por semana, de lunes a viernes.
--    Reparto: 86 % Presente, 6 % Tardanza, 4 % Justificado, 4 % Ausente.
--    Uno de cada 12 estudiantes falta ademas un 30 % de las clases, para que
--    aparezcan casos bajo el umbral del 80 %.
-- ============================================================================

SET @desde := (SELECT MIN(fecha_inicio) FROM periodo_evaluativo WHERE id_ciclo = @ciclo AND estado IN ('Cerrado', 'Abierto'));
SET @hasta := (SELECT LEAST(MAX(fecha_cierre), CURDATE()) FROM periodo_evaluativo WHERE id_ciclo = @ciclo AND estado IN ('Cerrado', 'Abierto'));

INSERT IGNORE INTO asistencia (nie, cod_materia, fecha, estado, observacion, dui_docente)
WITH RECURSIVE dias AS (
  SELECT CAST(@desde AS DATE) AS d
  UNION ALL
  SELECT d + INTERVAL 1 DAY FROM dias WHERE d < CAST(@hasta AS DATE)
)
SELECT r.nie, r.cod_materia, r.d, r.estado,
       CASE WHEN r.estado = 'Justificado' THEN 'Constancia médica' END,
       r.dui_docente
  FROM (
    SELECT x.nie, x.cod_materia, x.d, x.dui_docente,
           CASE
             WHEN x.ausentista = 1 AND x.h < 30 THEN 'Ausente'
             WHEN x.h < 86 THEN 'Presente'
             WHEN x.h < 92 THEN 'Tardanza'
             WHEN x.h < 96 THEN 'Justificado'
             ELSE 'Ausente'
           END AS estado
      FROM (
        SELECT m.nie, ca.cod_materia, dias.d, ca.dui_docente,
               CRC32(CONCAT(m.nie, ca.cod_materia, dias.d)) % 100 AS h,
               (CRC32(CONCAT('f', m.nie)) % 12 = 0) AS ausentista
          FROM matricula m
          INNER JOIN (
            SELECT id_seccion, cod_materia, MIN(dui_docente) AS dui_docente, CRC32(cod_materia) % 5 AS dia1
              FROM carga_academica WHERE id_ciclo = @ciclo GROUP BY id_seccion, cod_materia
          ) ca ON ca.id_seccion = m.id_seccion
          INNER JOIN dias ON WEEKDAY(dias.d) IN (ca.dia1, MOD(ca.dia1 + 2, 5))
         WHERE m.id_ciclo = @ciclo AND m.estado = 'Vigente'
      ) x
  ) r;

-- ============================================================================
-- 7. INCIDENCIAS
--    12 casos en el periodo Abierto, uno por estudiante (no dispara el
--    escalamiento por reincidencia). La descripcion empieza con
--    "[Datos de prueba]": sirve para no duplicarlas y para borrarlas despues.
--    Los CAST de la primera fila fijan el largo de cada columna: TiDB lo toma
--    de esa fila y rechaza los textos mas largos de las siguientes.
-- ============================================================================

INSERT INTO incidencia
  (nie, id_periodo, fecha_incidencia, hora_incidencia, tipo_falta, escalada_auto, descripcion, resolucion, registrada_por, resuelta_por, estado)
SELECT e.nie, p.id_periodo, p.fecha_inicio + INTERVAL c.dias DAY, c.hora, c.tipo, FALSE,
       CONCAT('[Datos de prueba] ', c.descripcion), c.resolucion, @admin,
       CASE WHEN c.estado = 'Resuelta' THEN @admin END, c.estado
  FROM (
    SELECT m.nie, ROW_NUMBER() OVER (ORDER BY CRC32(CONCAT('i', m.nie)), m.nie) AS rn
      FROM matricula m WHERE m.id_ciclo = @ciclo AND m.estado = 'Vigente'
  ) e
  INNER JOIN (
              SELECT 1 AS rn, 3 AS dias, '07:20:00' AS hora, CAST('Leve' AS CHAR(10)) AS tipo, CAST('Abierta' AS CHAR(12)) AS estado,
                     CAST('Llegó tarde a la primera hora de clase sin justificación.' AS CHAR(500)) AS descripcion, CAST(NULL AS CHAR(500)) AS resolucion
    UNION ALL SELECT 2, 8, '09:45:00', 'Leve', 'Resuelta', 'Uso del teléfono celular durante la clase pese a la indicación del docente.', 'Amonestación verbal y compromiso firmado por el estudiante.'
    UNION ALL SELECT 3, 15, '10:30:00', 'Leve', 'Abierta', 'Se presentó sin el uniforme completo.', NULL
    UNION ALL SELECT 4, 22, '11:10:00', 'Leve', 'Resuelta', 'Interrumpió la clase de forma reiterada.', 'Se conversó con el estudiante y se dio aviso a su encargado.'
    UNION ALL SELECT 5, 30, '08:05:00', 'Leve', 'Abierta', 'No entregó la tarea asignada por tercera vez consecutiva.', NULL
    UNION ALL SELECT 6, 37, '13:15:00', 'Leve', 'Abierta', 'Consumió alimentos dentro del laboratorio de cómputo.', NULL
    UNION ALL SELECT 7, 44, '07:40:00', 'Leve', 'Resuelta', 'Salió del aula sin permiso durante la clase.', 'Amonestación escrita con copia al expediente.'
    UNION ALL SELECT 8, 50, '10:00:00', 'Grave', 'Abierta', 'Agredió verbalmente a un compañero durante el recreo.', NULL
    UNION ALL SELECT 9, 58, '12:20:00', 'Grave', 'Resuelta', 'Copió durante el examen del período.', 'Examen anulado y reprogramado. Reunión con el encargado y acta de compromiso.'
    UNION ALL SELECT 10, 65, '09:10:00', 'Grave', 'Abierta', 'Dañó intencionalmente mobiliario del aula.', NULL
    UNION ALL SELECT 11, 72, '14:00:00', 'Grave', 'Abierta', 'Se ausentó de la institución sin autorización durante la jornada.', NULL
    UNION ALL SELECT 12, 80, '11:30:00', 'Muy Grave', 'Abierta', 'Participó en una pelea con agresión física dentro de la institución.', NULL
  ) c ON c.rn = e.rn
  CROSS JOIN (
    SELECT id_periodo, fecha_inicio FROM periodo_evaluativo
     WHERE id_ciclo = @ciclo AND estado = 'Abierto' ORDER BY numero LIMIT 1
  ) p
 WHERE @admin IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM incidencia i WHERE i.descripcion LIKE '[Datos de prueba]%');

-- ============================================================================
-- 8. RESULTADO (despues)
-- ============================================================================

SELECT 'materia' AS tabla, COUNT(*) AS filas FROM materia
UNION ALL SELECT 'docente', COUNT(*) FROM docente
UNION ALL SELECT 'seccion', COUNT(*) FROM seccion
UNION ALL SELECT 'carga_academica', COUNT(*) FROM carga_academica
UNION ALL SELECT 'matricula', COUNT(*) FROM matricula
UNION ALL SELECT 'nota', COUNT(*) FROM nota
UNION ALL SELECT 'asistencia', COUNT(*) FROM asistencia
UNION ALL SELECT 'incidencia', COUNT(*) FROM incidencia;
