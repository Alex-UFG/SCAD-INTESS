-- ============================================================================
-- SCAD-INTESS - Procedimientos almacenados
-- Script: 005_procedimientos.sql
-- Motor:  MySQL 8.0+  (TiDB no admite procedimientos almacenados)
-- Nota:   Requiere 003_funciones.sql y 004_triggers.sql. Usa DELIMITER.
--         Se puede volver a ejecutar.
--
--         Simples:            sp_boleta_estudiante, sp_registrar_nota
--         Con cursores:       sp_notificar_riesgo, sp_reporte_secciones
--         Con transacciones:  sp_matricular_estudiante, sp_retirar_matricula,
--                             sp_guardar_notas_autorizadas (transaccion y cursor)
-- Autor:  Alexander Cortez
-- ============================================================================

USE scad_intess;

-- ============================================================================
-- PROCEDIMIENTOS SIMPLES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- sp_boleta_estudiante
-- Boleta de un estudiante en un periodo: sus notas por materia y su situacion.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_boleta_estudiante;
DELIMITER $$
CREATE PROCEDURE sp_boleta_estudiante(
    IN p_nie     INT UNSIGNED,
    IN p_periodo SMALLINT UNSIGNED
)
BEGIN
    SELECT fn_nombre_estudiante(n.nie) AS estudiante,
           m.nombre AS materia,
           n.nota_act1,
           n.nota_act2,
           n.nota_examen,
           n.promedio,
           CASE
             WHEN n.promedio IS NULL THEN 'PENDIENTE'
             WHEN n.riesgo_academico = 1 THEN 'EN RIESGO'
             ELSE 'APROBADO'
           END AS situacion
      FROM nota n
      INNER JOIN materia m ON m.cod_materia = n.cod_materia
     WHERE n.nie = p_nie AND n.id_periodo = p_periodo
     ORDER BY m.nombre;
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- sp_registrar_nota
-- Registra o corrige la nota de un estudiante en una materia, solo si el
-- periodo esta Abierto. El promedio y el riesgo los calculan los triggers.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_registrar_nota;
DELIMITER $$
CREATE PROCEDURE sp_registrar_nota(
    IN  p_nie     INT UNSIGNED,
    IN  p_materia VARCHAR(8),
    IN  p_periodo SMALLINT UNSIGNED,
    IN  p_act1    DECIMAL(4,2),
    IN  p_act2    DECIMAL(4,2),
    IN  p_examen  DECIMAL(4,2),
    IN  p_dui     CHAR(10),
    OUT p_mensaje VARCHAR(200)
)
BEGIN
    DECLARE v_estado VARCHAR(20) DEFAULT NULL;
    DECLARE v_promedio DECIMAL(4,2) DEFAULT NULL;

    SELECT estado INTO v_estado FROM periodo_evaluativo WHERE id_periodo = p_periodo;

    IF v_estado IS NULL THEN
        SET p_mensaje = 'El período no existe';
    ELSEIF v_estado <> 'Abierto' THEN
        SET p_mensaje = CONCAT('El período está ', v_estado, '; no se aceptan notas');
    ELSE
        INSERT INTO nota (nie, cod_materia, id_periodo, nota_act1, nota_act2, nota_examen, dui_docente)
        VALUES (p_nie, p_materia, p_periodo, p_act1, p_act2, p_examen, p_dui)
        ON DUPLICATE KEY UPDATE nota_act1 = p_act1, nota_act2 = p_act2,
                                nota_examen = p_examen, dui_docente = p_dui;

        SELECT promedio INTO v_promedio
          FROM nota
         WHERE nie = p_nie AND cod_materia = p_materia AND id_periodo = p_periodo;

        SET p_mensaje = CONCAT('Nota guardada. Promedio: ', COALESCE(v_promedio, 'pendiente'));
    END IF;
END$$
DELIMITER ;

-- ============================================================================
-- PROCEDIMIENTOS CON CURSORES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- sp_notificar_riesgo
-- Recorre con un cursor las notas en riesgo de un periodo y crea una
-- notificacion para el docente de cada una. No repite las ya emitidas.
-- Devuelve en p_total cuantas notificaciones creo.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_notificar_riesgo;
DELIMITER $$
CREATE PROCEDURE sp_notificar_riesgo(
    IN  p_periodo SMALLINT UNSIGNED,
    OUT p_total   INT
)
BEGIN
    DECLARE v_fin      INT DEFAULT 0;
    DECLARE v_id_nota  BIGINT UNSIGNED;
    DECLARE v_nie      INT UNSIGNED;
    DECLARE v_materia  VARCHAR(100);
    DECLARE v_promedio DECIMAL(4,2);
    DECLARE v_usuario  INT UNSIGNED;
    DECLARE v_existe   INT DEFAULT 0;

    DECLARE cur_riesgo CURSOR FOR
        SELECT n.id_nota, n.nie, m.nombre, n.promedio, d.id_usuario
          FROM nota n
          INNER JOIN materia m ON m.cod_materia = n.cod_materia
          INNER JOIN docente d ON d.dui_docente = n.dui_docente
         WHERE n.id_periodo = p_periodo AND n.riesgo_academico = 1;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_fin = 1;

    SET p_total = 0;
    OPEN cur_riesgo;

    leer: LOOP
        FETCH cur_riesgo INTO v_id_nota, v_nie, v_materia, v_promedio, v_usuario;
        IF v_fin = 1 THEN
            LEAVE leer;
        END IF;

        SELECT COUNT(*) INTO v_existe
          FROM notificacion
         WHERE id_usuario = v_usuario AND tipo = 'Riesgo_Academico'
           AND referencia_tipo = 'nota' AND referencia_id = v_id_nota;

        IF v_existe = 0 THEN
            INSERT INTO notificacion (id_usuario, tipo, titulo, mensaje, referencia_tipo, referencia_id)
            VALUES (v_usuario, 'Riesgo_Academico',
                    CONCAT('Riesgo académico: ', fn_nombre_estudiante(v_nie)),
                    CONCAT('El estudiante ', fn_nombre_estudiante(v_nie), ' tiene promedio ',
                           v_promedio, ' en ', v_materia, '.'),
                    'nota', v_id_nota);
            SET p_total = p_total + 1;
        END IF;
    END LOOP;

    CLOSE cur_riesgo;
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- sp_reporte_secciones
-- Recorre con un cursor todas las secciones, calcula sus cupos con
-- fn_cupos_disponibles y arma un reporte clasificado en una tabla temporal.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_reporte_secciones;
DELIMITER $$
CREATE PROCEDURE sp_reporte_secciones()
BEGIN
    DECLARE v_fin     INT DEFAULT 0;
    DECLARE v_id      INT UNSIGNED;
    DECLARE v_seccion VARCHAR(20);
    DECLARE v_anio    INT;
    DECLARE v_cap     INT;
    DECLARE v_libres  INT;

    DECLARE cur_secc CURSOR FOR
        SELECT s.id_seccion, CONCAT(s.grado, '° ', s.nombre), c.anio, s.capacidad_max
          FROM seccion s
          INNER JOIN ciclo_escolar c ON c.id_ciclo = s.id_ciclo
         ORDER BY c.anio, s.grado, s.nombre;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_fin = 1;

    DROP TEMPORARY TABLE IF EXISTS tmp_reporte;
    CREATE TEMPORARY TABLE tmp_reporte (
        id_seccion   INT,
        anio         INT,
        seccion      VARCHAR(20),
        capacidad    INT,
        cupos_libres INT,
        estado       VARCHAR(20)
    );

    OPEN cur_secc;

    leer: LOOP
        FETCH cur_secc INTO v_id, v_seccion, v_anio, v_cap;
        IF v_fin = 1 THEN
            LEAVE leer;
        END IF;

        SET v_libres = fn_cupos_disponibles(v_id);

        INSERT INTO tmp_reporte VALUES (
            v_id, v_anio, v_seccion, v_cap, v_libres,
            CASE
              WHEN v_libres <= 0 THEN 'LLENA'
              WHEN v_libres <= 5 THEN 'CASI LLENA'
              ELSE 'DISPONIBLE'
            END);
    END LOOP;

    CLOSE cur_secc;

    SELECT * FROM tmp_reporte;
    DROP TEMPORARY TABLE IF EXISTS tmp_reporte;
END$$
DELIMITER ;

-- ============================================================================
-- PROCEDIMIENTOS CON TRANSACCIONES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- sp_matricular_estudiante
-- Matricula a un estudiante y deja el registro en la bitacora dentro de una
-- misma transaccion: si algo falla (cupo lleno, ya matriculado en el ciclo,
-- estudiante inexistente) no queda nada a medias. Informa el resultado en
-- p_mensaje: 'COMMIT -> ...' o 'ROLLBACK -> motivo'.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_matricular_estudiante;
DELIMITER $$
CREATE PROCEDURE sp_matricular_estudiante(
    IN  p_nie     INT UNSIGNED,
    IN  p_seccion INT UNSIGNED,
    IN  p_ciclo   SMALLINT UNSIGNED,
    IN  p_usuario INT UNSIGNED,
    OUT p_mensaje VARCHAR(255)
)
BEGIN
    DECLARE v_id_matricula INT UNSIGNED;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 p_mensaje = MESSAGE_TEXT;
        ROLLBACK;
        SET p_mensaje = CONCAT('ROLLBACK -> ', p_mensaje);
    END;

    START TRANSACTION;

        INSERT INTO matricula (nie, id_seccion, id_ciclo, fecha_matricula, estado, registrada_por)
        VALUES (p_nie, p_seccion, p_ciclo, CURDATE(), 'Vigente', p_usuario);
        SET v_id_matricula = LAST_INSERT_ID();

        -- quien vuelve a matricularse deja de estar Inactivo o Retirado
        UPDATE estudiante SET estado = 'Activo'
         WHERE nie = p_nie AND estado IN ('Inactivo', 'Retirado');

        INSERT INTO log_auditoria (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_nuevos, ip_origen)
        VALUES (p_usuario, 'matricula', v_id_matricula, 'INSERT',
                JSON_OBJECT('nie', p_nie, 'id_seccion', p_seccion, 'id_ciclo', p_ciclo,
                            'estado', 'Vigente', 'origen', 'sp_matricular_estudiante'),
                'base-de-datos');

    COMMIT;

    SET p_mensaje = CONCAT('COMMIT -> Matrícula ', v_id_matricula, ' registrada');
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- sp_retirar_matricula
-- Da de baja una matricula Vigente (retiro o traslado a otra institucion).
-- En una sola transaccion: cambia el estado de la matricula, pasa el
-- expediente a Retirado si el estudiante no conserva otra matricula Vigente
-- y deja el registro en la bitacora.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_retirar_matricula;
DELIMITER $$
CREATE PROCEDURE sp_retirar_matricula(
    IN  p_id_matricula INT UNSIGNED,
    IN  p_motivo       VARCHAR(20),
    IN  p_observacion  VARCHAR(500),
    IN  p_usuario      INT UNSIGNED,
    OUT p_mensaje      VARCHAR(255)
)
BEGIN
    DECLARE v_nie    INT UNSIGNED DEFAULT NULL;
    DECLARE v_estado VARCHAR(20) DEFAULT NULL;
    DECLARE v_otras  INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 p_mensaje = MESSAGE_TEXT;
        ROLLBACK;
        SET p_mensaje = CONCAT('ROLLBACK -> ', p_mensaje);
    END;

    START TRANSACTION;

        SELECT nie, estado INTO v_nie, v_estado
          FROM matricula
         WHERE id_matricula = p_id_matricula
           FOR UPDATE;

        IF v_nie IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La matrícula no existe';
        END IF;
        IF v_estado <> 'Vigente' THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La matrícula ya no está vigente';
        END IF;
        IF p_motivo IS NULL OR p_motivo NOT IN ('Retirado', 'Trasladado') THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El motivo debe ser Retirado o Trasladado';
        END IF;

        UPDATE matricula
           SET estado = p_motivo, observaciones = p_observacion
         WHERE id_matricula = p_id_matricula;

        SELECT COUNT(*) INTO v_otras
          FROM matricula
         WHERE nie = v_nie AND estado = 'Vigente';

        IF v_otras = 0 THEN
            UPDATE estudiante SET estado = 'Retirado' WHERE nie = v_nie;
        END IF;

        INSERT INTO log_auditoria
            (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_anteriores, datos_nuevos, ip_origen)
        VALUES (p_usuario, 'matricula', p_id_matricula, 'UPDATE',
                JSON_OBJECT('estado', 'Vigente'),
                JSON_OBJECT('estado', p_motivo, 'observaciones', p_observacion,
                            'expediente_retirado', v_otras = 0, 'origen', 'sp_retirar_matricula'),
                'base-de-datos');

    COMMIT;

    SET p_mensaje = CONCAT('COMMIT -> Matrícula ', p_id_matricula, ' marcada como ', p_motivo);
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- sp_guardar_notas_autorizadas
-- Unica via para crear o corregir notas de un periodo Cerrado, aunque esten
-- bloqueadas (autorizacion especial). Recibe en p_notas todas las notas de
-- una materia como arreglo JSON:
--     [{"nie": 20260001, "act1": 8.5, "act2": 7, "examen": null}, ...]
-- Las recorre con un cursor y las guarda en UNA transaccion junto con su
-- registro en la bitacora: si una sola falla, no se guarda ninguna.
-- Levanta el bloqueo del trigger trg_nota_bu solo mientras trabaja y deja las
-- notas bloqueadas. Informa en p_mensaje: 'COMMIT -> ...' o 'ROLLBACK -> motivo'.
--
-- Quien llama debe haber comprobado antes el permiso notas.editar_bloqueada.
-- Abre su propia transaccion: no debe llamarse con otra abierta.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_guardar_notas_autorizadas;
DELIMITER $$
CREATE PROCEDURE sp_guardar_notas_autorizadas(
    IN  p_materia VARCHAR(8),
    IN  p_periodo SMALLINT UNSIGNED,
    IN  p_dui     CHAR(10),
    IN  p_usuario INT UNSIGNED,
    IN  p_ip      VARCHAR(45),
    IN  p_notas   JSON,
    OUT p_mensaje VARCHAR(255)
)
BEGIN
    DECLARE v_fin        INT DEFAULT 0;
    DECLARE v_total      INT DEFAULT 0;
    DECLARE v_estado     VARCHAR(20) DEFAULT NULL;
    DECLARE v_ciclo      SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE v_matriculas INT DEFAULT 0;
    DECLARE v_nie        INT UNSIGNED;
    DECLARE v_act1       DECIMAL(4,2);
    DECLARE v_act2       DECIMAL(4,2);
    DECLARE v_examen     DECIMAL(4,2);
    DECLARE v_id         BIGINT UNSIGNED;
    DECLARE v_anterior   JSON;
    DECLARE v_error      VARCHAR(128);

    DECLARE cur_notas CURSOR FOR
        SELECT j.nie, j.act1, j.act2, j.examen
          FROM JSON_TABLE(p_notas, '$[*]' COLUMNS (
                 nie    INT UNSIGNED PATH '$.nie',
                 act1   DECIMAL(4,2) PATH '$.act1',
                 act2   DECIMAL(4,2) PATH '$.act2',
                 examen DECIMAL(4,2) PATH '$.examen'
               )) AS j;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_fin = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 p_mensaje = MESSAGE_TEXT;
        ROLLBACK;
        -- si algo falla, el permiso no debe quedar activo en la sesion
        SET @scad_autorizacion_especial = NULL;
        SET p_mensaje = CONCAT('ROLLBACK -> ', p_mensaje);
    END;

    START TRANSACTION;

        SELECT estado, id_ciclo INTO v_estado, v_ciclo
          FROM periodo_evaluativo
         WHERE id_periodo = p_periodo
           FOR UPDATE;
        SET v_fin = 0;

        IF v_estado IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El período no existe';
        END IF;
        IF v_estado <> 'Cerrado' THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'La autorización especial solo aplica a períodos cerrados';
        END IF;

        SET @scad_autorizacion_especial = 1;
        OPEN cur_notas;

        leer: LOOP
            FETCH cur_notas INTO v_nie, v_act1, v_act2, v_examen;
            IF v_fin = 1 THEN
                LEAVE leer;
            END IF;

            IF v_nie IS NULL THEN
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cada nota debe indicar el NIE del estudiante';
            END IF;
            IF v_act1 NOT BETWEEN 0 AND 10 OR v_act2 NOT BETWEEN 0 AND 10 OR v_examen NOT BETWEEN 0 AND 10 THEN
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Las notas deben estar entre 0 y 10';
            END IF;

            SELECT COUNT(*) INTO v_matriculas
              FROM matricula
             WHERE nie = v_nie AND id_ciclo = v_ciclo AND estado = 'Vigente';
            IF v_matriculas = 0 THEN
                SET v_error = CONCAT('El estudiante ', v_nie, ' no tiene matrícula vigente en el ciclo');
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_error;
            END IF;

            -- valores previos para la bitacora; si la nota no existe quedan en NULL
            SET v_id = NULL, v_anterior = NULL;
            SELECT id_nota,
                   JSON_OBJECT('nota_act1', nota_act1, 'nota_act2', nota_act2, 'nota_examen', nota_examen,
                               'promedio', promedio, 'riesgo_academico', riesgo_academico, 'bloqueada', bloqueada)
              INTO v_id, v_anterior
              FROM nota
             WHERE nie = v_nie AND cod_materia = p_materia AND id_periodo = p_periodo;
            -- esa busqueda puede no encontrar fila: no es el fin del cursor
            SET v_fin = 0;

            INSERT INTO nota (nie, cod_materia, id_periodo, nota_act1, nota_act2, nota_examen, dui_docente, bloqueada)
            VALUES (v_nie, p_materia, p_periodo, v_act1, v_act2, v_examen, p_dui, 1)
            ON DUPLICATE KEY UPDATE nota_act1 = v_act1, nota_act2 = v_act2,
                                    nota_examen = v_examen, bloqueada = 1;
            IF v_id IS NULL THEN
                SET v_id = LAST_INSERT_ID();
            END IF;

            INSERT INTO log_auditoria
                (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_anteriores, datos_nuevos, ip_origen)
            SELECT p_usuario, 'nota', n.id_nota, IF(v_anterior IS NULL, 'INSERT', 'UPDATE'), v_anterior,
                   JSON_OBJECT('nie', n.nie, 'cod_materia', n.cod_materia, 'id_periodo', n.id_periodo,
                               'nota_act1', n.nota_act1, 'nota_act2', n.nota_act2, 'nota_examen', n.nota_examen,
                               'promedio', n.promedio, 'riesgo_academico', n.riesgo_academico, 'bloqueada', n.bloqueada,
                               'autorizacion_especial', TRUE, 'origen', 'sp_guardar_notas_autorizadas'),
                   p_ip
              FROM nota n
             WHERE n.id_nota = v_id;

            SET v_total = v_total + 1;
        END LOOP;

        CLOSE cur_notas;
        SET @scad_autorizacion_especial = NULL;

        IF v_total = 0 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No se recibió ninguna nota';
        END IF;

    COMMIT;

    SET p_mensaje = CONCAT('COMMIT -> ', v_total, ' nota(s) guardada(s) con autorización especial');
END$$
DELIMITER ;
