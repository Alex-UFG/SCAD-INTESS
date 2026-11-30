-- ============================================================================
-- SCAD-INTESS - Triggers
-- Script: 004_triggers.sql
-- Motor:  MySQL 8.0+  (TiDB no admite triggers)
-- Nota:   Reglas que la base hace cumplir sin importar quien escriba: la
--         aplicacion, un procedimiento o alguien desde un cliente SQL.
--         Requiere 003_funciones.sql. Usa DELIMITER. Se puede volver a ejecutar.
--
--         Variables de sesion que leen los triggers:
--           @scad_app = 1                     la fija la aplicacion web en cada
--                                             conexion (src/lib/db.ts)
--           @scad_autorizacion_especial = 1   la fija y la limpia solo el
--                                             procedimiento
--                                             sp_guardar_notas_autorizadas
--           @id_usuario_app                   opcional: usuario responsable de
--                                             un cambio hecho fuera de la app
-- Autor:  Alexander Cortez
-- ============================================================================

USE scad_intess;

-- ----------------------------------------------------------------------------
-- trg_nota_bi  (BEFORE INSERT ON nota)
-- Calcula el promedio y el riesgo academico de toda nota nueva. Asi el dato
-- es correcto aunque quien inserta no lo envie o lo envie mal.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_nota_bi;
DELIMITER $$
CREATE TRIGGER trg_nota_bi BEFORE INSERT ON nota
FOR EACH ROW
BEGIN
    SET NEW.promedio = fn_calcular_promedio(NEW.nota_act1, NEW.nota_act2, NEW.nota_examen);
    SET NEW.riesgo_academico = IF(NEW.promedio IS NOT NULL AND NEW.promedio < 6, 1, 0);
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- trg_nota_bu  (BEFORE UPDATE ON nota)
-- Impide cambiar las calificaciones de una nota bloqueada, salvo con
-- autorizacion especial, y recalcula promedio y riesgo en cada cambio.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_nota_bu;
DELIMITER $$
CREATE TRIGGER trg_nota_bu BEFORE UPDATE ON nota
FOR EACH ROW
BEGIN
    IF OLD.bloqueada = 1
       AND COALESCE(@scad_autorizacion_especial, 0) <> 1
       AND NOT (NEW.nota_act1 <=> OLD.nota_act1
            AND NEW.nota_act2 <=> OLD.nota_act2
            AND NEW.nota_examen <=> OLD.nota_examen) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'La nota está bloqueada y no se puede modificar sin autorización especial';
    END IF;
    SET NEW.promedio = fn_calcular_promedio(NEW.nota_act1, NEW.nota_act2, NEW.nota_examen);
    SET NEW.riesgo_academico = IF(NEW.promedio IS NOT NULL AND NEW.promedio < 6, 1, 0);
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- trg_matricula_bi  (BEFORE INSERT ON matricula)
-- Rechaza una matricula Vigente en una seccion sin cupos disponibles.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_matricula_bi;
DELIMITER $$
CREATE TRIGGER trg_matricula_bi BEFORE INSERT ON matricula
FOR EACH ROW
BEGIN
    IF NEW.estado = 'Vigente' AND fn_cupos_disponibles(NEW.id_seccion) <= 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'La sección no tiene cupos disponibles';
    END IF;
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- trg_estudiante_au  (AFTER UPDATE ON estudiante)
-- Deja en la bitacora los cambios de estado o direccion de un expediente
-- hechos FUERA de la aplicacion (cliente SQL, scripts). Los cambios hechos
-- desde la aplicacion ya los audita ella con el usuario de la sesion, por eso
-- se omiten cuando @scad_app esta definida.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_estudiante_au;
DELIMITER $$
CREATE TRIGGER trg_estudiante_au AFTER UPDATE ON estudiante
FOR EACH ROW
BEGIN
    IF @scad_app IS NULL
       AND NOT (OLD.estado <=> NEW.estado AND OLD.direccion <=> NEW.direccion) THEN
        INSERT INTO log_auditoria
            (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_anteriores, datos_nuevos, ip_origen)
        VALUES
            (COALESCE(@id_usuario_app, (SELECT MIN(id_usuario) FROM usuario WHERE id_rol = 1)),
             'estudiante', OLD.nie, 'UPDATE',
             JSON_OBJECT('estado', OLD.estado, 'direccion', OLD.direccion),
             JSON_OBJECT('estado', NEW.estado, 'direccion', NEW.direccion, 'origen', 'trigger'),
             'base-de-datos');
    END IF;
END$$
DELIMITER ;
