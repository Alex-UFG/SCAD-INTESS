-- ============================================================================
-- SCAD-INTESS - Portal del estudiante
-- Script: 004_rol_estudiante.sql
-- Motor:  MySQL 8.0+ / TiDB
-- Nota:   Los estudiantes eran solo registros gestionados por el personal.
--         Se agrega el rol Estudiante (6) y el vinculo 1:1 opcional entre
--         `estudiante` y `usuario` para que cada uno consulte sus propios
--         datos. El rol no recibe filas en rol_permiso: los permisos dan
--         acceso a datos de todos los estudiantes; el portal filtra por el
--         NIE vinculado a la sesion.
-- ============================================================================

USE scad_intess;

INSERT INTO rol (id_rol, nombre, descripcion) VALUES
  (6, 'Estudiante', 'Portal del estudiante: consulta de su propio expediente, notas y asistencia');

ALTER TABLE estudiante ADD COLUMN id_usuario INT UNSIGNED NULL AFTER nie;

ALTER TABLE estudiante ADD UNIQUE KEY uq_estudiante_usuario (id_usuario);

ALTER TABLE estudiante
  ADD CONSTRAINT fk_estudiante_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE SET NULL;
