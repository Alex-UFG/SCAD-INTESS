-- ============================================================================
-- SCAD-INTESS - Funciones almacenadas
-- Script: 003_funciones.sql
-- Motor:  MySQL 8.0+  (TiDB no admite funciones almacenadas)
-- Nota:   Reglas de calculo que comparten los triggers, los procedimientos y
--         la aplicacion. Requiere 001_schema.sql. Usa DELIMITER: ejecutar con el
--         cliente mysql o MySQL Workbench. Se puede volver a ejecutar.
--         En servidores con registro binario (Azure) requiere el parametro
--         log_bin_trust_function_creators = ON.
--
--         Quien las usa:
--           fn_calcular_promedio      triggers de la tabla nota
--           fn_cupos_disponibles      trigger de matricula y sp_reporte_secciones
--           fn_nombre_estudiante      Incidencias, boleta y notificaciones de riesgo
--           fn_porcentaje_asistencia  expediente del estudiante y su portal
--           fn_periodo_admite_notas   sp_registrar_nota
-- Autor:  Alexander Cortez
-- ============================================================================

USE scad_intess;

-- ----------------------------------------------------------------------------
-- fn_calcular_promedio
-- Promedio ponderado de una materia: Actividad 1 35 % + Actividad 2 35 % +
-- Examen 30 %. Si falta alguna de las tres notas devuelve NULL (pendiente).
-- La usan los triggers de la tabla nota.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS fn_calcular_promedio;
DELIMITER $$
CREATE FUNCTION fn_calcular_promedio(
    p_act1   DECIMAL(4,2),
    p_act2   DECIMAL(4,2),
    p_examen DECIMAL(4,2)
) RETURNS DECIMAL(4,2)
    NO SQL
    DETERMINISTIC
BEGIN
    IF p_act1 IS NULL OR p_act2 IS NULL OR p_examen IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN ROUND(p_act1 * 0.35 + p_act2 * 0.35 + p_examen * 0.30, 2);
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- fn_cupos_disponibles
-- Cupos libres de una seccion: capacidad maxima menos matriculas Vigentes.
-- Devuelve NULL si la seccion no existe. La usa el trigger de matricula.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS fn_cupos_disponibles;
DELIMITER $$
CREATE FUNCTION fn_cupos_disponibles(p_id_seccion INT UNSIGNED) RETURNS INT
    READS SQL DATA
BEGIN
    DECLARE v_cap INT DEFAULT NULL;
    DECLARE v_ocupados INT DEFAULT 0;
    SELECT capacidad_max INTO v_cap FROM seccion WHERE id_seccion = p_id_seccion;
    IF v_cap IS NULL THEN
        RETURN NULL;
    END IF;
    SELECT COUNT(*) INTO v_ocupados
      FROM matricula
     WHERE id_seccion = p_id_seccion AND estado = 'Vigente';
    RETURN v_cap - v_ocupados;
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- fn_nombre_estudiante
-- Nombre completo de un estudiante a partir de su NIE, omitiendo los nombres
-- o apellidos vacios. Devuelve 'NO EXISTE' si el NIE no esta registrado.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS fn_nombre_estudiante;
DELIMITER $$
CREATE FUNCTION fn_nombre_estudiante(p_nie INT UNSIGNED) RETURNS VARCHAR(220)
    READS SQL DATA
BEGIN
    DECLARE v_nombre VARCHAR(220) DEFAULT NULL;
    SELECT CONCAT_WS(' ', primer_nombre, segundo_nombre, primer_apellido, segundo_apellido)
      INTO v_nombre
      FROM estudiante
     WHERE nie = p_nie;
    RETURN IFNULL(v_nombre, 'NO EXISTE');
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- fn_porcentaje_asistencia
-- Porcentaje de asistencia de un estudiante en un ciclo escolar. Presente,
-- Tardanza y Justificado cuentan como asistencia. NULL si no hay registros.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS fn_porcentaje_asistencia;
DELIMITER $$
CREATE FUNCTION fn_porcentaje_asistencia(
    p_nie      INT UNSIGNED,
    p_id_ciclo SMALLINT UNSIGNED
) RETURNS DECIMAL(5,2)
    READS SQL DATA
BEGIN
    DECLARE v_total INT DEFAULT 0;
    DECLARE v_asistidas INT DEFAULT 0;
    SELECT COUNT(*), COALESCE(SUM(a.estado <> 'Ausente'), 0)
      INTO v_total, v_asistidas
      FROM asistencia a
      INNER JOIN ciclo_escolar c
              ON c.id_ciclo = p_id_ciclo AND a.fecha BETWEEN c.fecha_inicio AND c.fecha_fin
     WHERE a.nie = p_nie;
    IF v_total = 0 THEN
        RETURN NULL;
    END IF;
    RETURN ROUND(v_asistidas / v_total * 100, 2);
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- fn_periodo_admite_notas
-- Indica si un periodo acepta el registro normal de notas: esta Abierto, o
-- se cerro hace menos de 72 horas (plazo de correcciones). Devuelve 1 o 0;
-- 0 tambien si el periodo no existe. La fecha de cierre se toma de la
-- bitacora, del registro que paso el periodo a Cerrado.
-- La usa sp_registrar_nota.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS fn_periodo_admite_notas;
DELIMITER $$
CREATE FUNCTION fn_periodo_admite_notas(p_id_periodo SMALLINT UNSIGNED) RETURNS TINYINT
    READS SQL DATA
BEGIN
    DECLARE v_estado VARCHAR(20) DEFAULT NULL;
    DECLARE v_cierre DATETIME DEFAULT NULL;

    SELECT estado INTO v_estado FROM periodo_evaluativo WHERE id_periodo = p_id_periodo;

    IF v_estado = 'Abierto' THEN
        RETURN 1;
    END IF;
    IF v_estado IS NULL OR v_estado <> 'Cerrado' THEN
        RETURN 0;
    END IF;

    SELECT MAX(fecha_hora) INTO v_cierre
      FROM log_auditoria
     WHERE tabla_afectada = 'periodo_evaluativo' AND tipo_accion = 'UPDATE'
       AND id_registro = CAST(p_id_periodo AS CHAR)
       AND JSON_UNQUOTE(JSON_EXTRACT(datos_nuevos, '$.estado')) = 'Cerrado';

    IF v_cierre IS NOT NULL AND TIMESTAMPDIFF(HOUR, v_cierre, NOW()) < 72 THEN
        RETURN 1;
    END IF;
    RETURN 0;
END$$
DELIMITER ;
