-- ============================================================================
-- SCAD-INTESS - Script completo de la base de datos
-- Script: script_bd_completo.sql
-- Motor:  MySQL 8.0+
-- Nota:   Union, en orden, de los scripts 001 a 006 del proyecto. Instala el
--         sistema desde cero: base, tablas, vistas, funciones, triggers,
--         procedimientos y datos iniciales.
--         Usa DELIMITER: ejecutar con el cliente mysql o MySQL Workbench.
--         En Azure requiere log_bin_trust_function_creators = ON.
--         Archivo generado: los cambios se hacen en los scripts numerados.
--
-- Contenido:
--   1. CREATE DATABASE y CREATE TABLE (24) ....... 001_schema.sql
--   2. CREATE VIEW (5) ........................... 002_vistas.sql
--   3. CREATE FUNCTION (5) ....................... 003_funciones.sql
--   4. CREATE TRIGGER (4) ........................ 004_triggers.sql
--   5. CREATE PROCEDURE (7: 2 simples, 2 con
--      cursores, 3 con transacciones) ............ 005_procedimientos.sql
--   6. Datos iniciales (roles, permisos,
--      catalogos, administrador) ................. 006_datos_iniciales.sql
-- Autor:  Alexander Cortez
-- ============================================================================


-- ============================================================================
-- >>>>>>>>>>  001_schema.sql
-- ============================================================================

-- ============================================================================
-- SCAD-INTESS - Esquema de Base de Datos
-- Script: 001_schema.sql
-- Motor:  MySQL 8.0+
-- Nota:   Solo estructura (base, tablas, FKs, indices). 24 tablas.
--         Orden de ejecucion: 001_schema, 002_vistas, 003_funciones,
--         004_triggers, 005_procedimientos, 006_datos_iniciales.
-- Autor:  Alexander Cortez
-- ============================================================================

CREATE DATABASE IF NOT EXISTS scad_intess
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE scad_intess;

-- ============================================================================
-- MODULO: SEGURIDAD Y USUARIOS
-- ============================================================================

CREATE TABLE rol (
  id_rol        TINYINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  nombre        VARCHAR(50)       NOT NULL,
  descripcion   VARCHAR(200)      NULL,
  activo        BOOLEAN           NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id_rol),
  UNIQUE KEY uq_rol_nombre (nombre)
) ENGINE=InnoDB;

CREATE TABLE permiso (
  id_permiso    SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo        VARCHAR(60)       NOT NULL,   -- ej: notas.editar, reportes.generar
  descripcion   VARCHAR(200)      NULL,
  modulo        VARCHAR(50)       NOT NULL,   -- ej: matricula, notas, disciplina
  PRIMARY KEY (id_permiso),
  UNIQUE KEY uq_permiso_codigo (codigo),
  KEY idx_permiso_modulo (modulo)
) ENGINE=InnoDB;

CREATE TABLE rol_permiso (
  id_rol        TINYINT UNSIGNED  NOT NULL,
  id_permiso    SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (id_rol, id_permiso),
  CONSTRAINT fk_rolpermiso_rol
    FOREIGN KEY (id_rol) REFERENCES rol (id_rol)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_rolpermiso_permiso
    FOREIGN KEY (id_permiso) REFERENCES permiso (id_permiso)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE usuario (
  id_usuario        INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  email             VARCHAR(100)    NOT NULL,   -- correo institucional (login)
  password_hash     VARCHAR(255)    NOT NULL,   -- bcrypt
  id_rol            TINYINT UNSIGNED NOT NULL,
  estado            ENUM('Activo','Inactivo','Bloqueado') NOT NULL DEFAULT 'Activo',
  ultimo_acceso     DATETIME        NULL,
  creado_en         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_usuario),
  UNIQUE KEY uq_usuario_email (email),
  KEY idx_usuario_rol (id_rol),
  KEY idx_usuario_estado (estado),
  CONSTRAINT fk_usuario_rol
    FOREIGN KEY (id_rol) REFERENCES rol (id_rol)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;


CREATE TABLE usuario_preferencia (
  id_usuario    INT UNSIGNED  NOT NULL,
  clave         VARCHAR(50)   NOT NULL,   -- ej: tema, idioma, notif_email
  valor         VARCHAR(255)  NOT NULL,
  PRIMARY KEY (id_usuario, clave),
  CONSTRAINT fk_pref_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;


CREATE TABLE sesion (
  id_sesion     CHAR(36)      NOT NULL,   -- UUID
  id_usuario    INT UNSIGNED  NOT NULL,
  ip_origen     VARCHAR(45)   NOT NULL,   -- IPv4/IPv6
  user_agent    VARCHAR(255)  NULL,
  iniciada_en   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira_en     DATETIME      NOT NULL,
  cerrada_en    DATETIME      NULL,
  PRIMARY KEY (id_sesion),
  KEY idx_sesion_usuario (id_usuario),
  KEY idx_sesion_expira (expira_en),
  CONSTRAINT fk_sesion_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================================
-- MODULO: CATALOGOS Y ESTRUCTURA ACADEMICA
-- ============================================================================

CREATE TABLE especialidad (
  id_especialidad TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre          VARCHAR(100)     NOT NULL,  -- Software, Contable, Electronica, General
  activa          BOOLEAN          NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id_especialidad),
  UNIQUE KEY uq_especialidad_nombre (nombre)
) ENGINE=InnoDB;

CREATE TABLE ciclo_escolar (
  id_ciclo      SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  anio          YEAR              NOT NULL,
  fecha_inicio  DATE              NOT NULL,
  fecha_fin     DATE              NOT NULL,
  estado        ENUM('Planificado','Activo','Cerrado') NOT NULL DEFAULT 'Planificado',
  PRIMARY KEY (id_ciclo),
  UNIQUE KEY uq_ciclo_anio (anio),
  KEY idx_ciclo_estado (estado)
) ENGINE=InnoDB;

CREATE TABLE periodo_evaluativo (
  id_periodo    SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_ciclo      SMALLINT UNSIGNED NOT NULL,
  numero        TINYINT UNSIGNED  NOT NULL,  -- 1, 2, 3 (trimestre)
  fecha_inicio  DATE              NOT NULL,
  fecha_cierre  DATE              NOT NULL,
  estado        ENUM('Pendiente','Abierto','Cerrado') NOT NULL DEFAULT 'Pendiente',
  PRIMARY KEY (id_periodo),
  UNIQUE KEY uq_periodo_ciclo_numero (id_ciclo, numero),
  KEY idx_periodo_estado (estado),
  CONSTRAINT fk_periodo_ciclo
    FOREIGN KEY (id_ciclo) REFERENCES ciclo_escolar (id_ciclo)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- MODULO: PERSONAS
-- ============================================================================

CREATE TABLE docente (
  dui_docente       CHAR(10)      NOT NULL,   -- formato 00000000-0
  id_usuario        INT UNSIGNED  NOT NULL,   -- 1:1 con usuario
  primer_nombre     VARCHAR(50)   NOT NULL,
  segundo_nombre    VARCHAR(50)   NULL,
  primer_apellido   VARCHAR(50)   NOT NULL,
  segundo_apellido  VARCHAR(50)   NULL,
  id_especialidad   TINYINT UNSIGNED NULL,
  telefono          VARCHAR(15)   NULL,
  estado            ENUM('Activo','Inactivo','Licencia') NOT NULL DEFAULT 'Activo',
  fecha_ingreso     DATE          NOT NULL,
  PRIMARY KEY (dui_docente),
  UNIQUE KEY uq_docente_usuario (id_usuario),
  KEY idx_docente_apellido (primer_apellido, primer_nombre),
  KEY idx_docente_estado (estado),
  KEY idx_docente_especialidad (id_especialidad),
  CONSTRAINT fk_docente_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_docente_especialidad
    FOREIGN KEY (id_especialidad) REFERENCES especialidad (id_especialidad)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE estudiante (
  nie               INT UNSIGNED  NOT NULL,   -- Numero de Identificacion Escolar (MINED)
  id_usuario        INT UNSIGNED  NULL,       -- cuenta del portal del estudiante (1:1, opcional)
  primer_nombre     VARCHAR(50)   NOT NULL,
  segundo_nombre    VARCHAR(50)   NULL,
  primer_apellido   VARCHAR(50)   NOT NULL,
  segundo_apellido  VARCHAR(50)   NULL,
  fecha_nacimiento  DATE          NOT NULL,
  genero            ENUM('M','F') NOT NULL,
  direccion         VARCHAR(200)  NULL,
  foto_url          VARCHAR(255)  NULL,
  estado            ENUM('Activo','Inactivo','Retirado','Egresado') NOT NULL DEFAULT 'Activo',
  creado_en         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (nie),
  UNIQUE KEY uq_estudiante_usuario (id_usuario),
  KEY idx_estudiante_apellido (primer_apellido, primer_nombre),
  KEY idx_estudiante_estado (estado),
  CONSTRAINT fk_estudiante_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE tutor (
  dui_tutor         CHAR(10)      NOT NULL,   -- formato 00000000-0
  primer_nombre     VARCHAR(50)   NOT NULL,
  segundo_nombre    VARCHAR(50)   NULL,
  primer_apellido   VARCHAR(50)   NOT NULL,
  segundo_apellido  VARCHAR(50)   NULL,
  telefono_principal VARCHAR(15)  NOT NULL,
  telefono_alterno  VARCHAR(15)   NULL,
  email             VARCHAR(100)  NULL,
  ocupacion         VARCHAR(100)  NULL,
  PRIMARY KEY (dui_tutor),
  KEY idx_tutor_apellido (primer_apellido, primer_nombre)
) ENGINE=InnoDB;

CREATE TABLE estudiante_tutor (
  nie                 INT UNSIGNED  NOT NULL,
  dui_tutor           CHAR(10)      NOT NULL,
  parentesco          ENUM('Padre','Madre','Abuelo','Abuela','Tio','Tia','Hermano','Hermana','Encargado') NOT NULL,
  contacto_principal  BOOLEAN       NOT NULL DEFAULT FALSE,
  PRIMARY KEY (nie, dui_tutor),
  KEY idx_esttutor_tutor (dui_tutor),
  CONSTRAINT fk_esttutor_estudiante
    FOREIGN KEY (nie) REFERENCES estudiante (nie)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_esttutor_tutor
    FOREIGN KEY (dui_tutor) REFERENCES tutor (dui_tutor)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- MODULO: ESTRUCTURA ACADEMICA (dependiente de personas/catalogos)
-- ============================================================================

CREATE TABLE materia (
  cod_materia       VARCHAR(8)        NOT NULL,   -- ej: SW-003, MAT-001
  nombre            VARCHAR(100)      NOT NULL,
  unidades_valorativas TINYINT UNSIGNED NOT NULL DEFAULT 1,
  id_especialidad   TINYINT UNSIGNED  NOT NULL,
  grado             TINYINT UNSIGNED  NOT NULL,   -- 1, 2, 3
  activa            BOOLEAN           NOT NULL DEFAULT TRUE,
  PRIMARY KEY (cod_materia),
  KEY idx_materia_especialidad_grado (id_especialidad, grado),
  KEY idx_materia_nombre (nombre),
  CONSTRAINT fk_materia_especialidad
    FOREIGN KEY (id_especialidad) REFERENCES especialidad (id_especialidad)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE seccion (
  id_seccion        INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  nombre            VARCHAR(10)       NOT NULL,   -- ej: A, B, C
  grado             TINYINT UNSIGNED  NOT NULL,   -- 1, 2, 3
  id_especialidad   TINYINT UNSIGNED  NOT NULL,
  id_ciclo          SMALLINT UNSIGNED NOT NULL,
  dui_docente_guia  CHAR(10)          NULL,
  capacidad_max     TINYINT UNSIGNED  NOT NULL DEFAULT 40,
  PRIMARY KEY (id_seccion),
  UNIQUE KEY uq_seccion (id_ciclo, grado, id_especialidad, nombre),
  KEY idx_seccion_docente_guia (dui_docente_guia),
  CONSTRAINT fk_seccion_especialidad
    FOREIGN KEY (id_especialidad) REFERENCES especialidad (id_especialidad)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_seccion_ciclo
    FOREIGN KEY (id_ciclo) REFERENCES ciclo_escolar (id_ciclo)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_seccion_docente_guia
    FOREIGN KEY (dui_docente_guia) REFERENCES docente (dui_docente)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE carga_academica (
  id_carga      INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  dui_docente   CHAR(10)          NOT NULL,
  cod_materia   VARCHAR(8)        NOT NULL,
  id_seccion    INT UNSIGNED      NOT NULL,
  id_ciclo      SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (id_carga),
  UNIQUE KEY uq_carga (dui_docente, cod_materia, id_seccion, id_ciclo),
  KEY idx_carga_docente_ciclo (dui_docente, id_ciclo),
  KEY idx_carga_seccion (id_seccion),
  KEY idx_carga_materia (cod_materia),
  CONSTRAINT fk_carga_docente
    FOREIGN KEY (dui_docente) REFERENCES docente (dui_docente)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_carga_materia
    FOREIGN KEY (cod_materia) REFERENCES materia (cod_materia)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_carga_seccion
    FOREIGN KEY (id_seccion) REFERENCES seccion (id_seccion)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_carga_ciclo
    FOREIGN KEY (id_ciclo) REFERENCES ciclo_escolar (id_ciclo)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- MODULO: OPERACION ACADEMICA
-- ============================================================================

CREATE TABLE matricula (
  id_matricula    INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  nie             INT UNSIGNED      NOT NULL,
  id_seccion      INT UNSIGNED      NOT NULL,
  id_ciclo        SMALLINT UNSIGNED NOT NULL,
  fecha_matricula DATE              NOT NULL,
  estado          ENUM('Vigente','Retirado','Trasladado') NOT NULL DEFAULT 'Vigente',
  observaciones   VARCHAR(500)      NULL,
  registrada_por  INT UNSIGNED      NOT NULL,   -- usuario que proceso
  PRIMARY KEY (id_matricula),
  UNIQUE KEY uq_matricula_estudiante_ciclo (nie, id_ciclo),
  KEY idx_matricula_seccion (id_seccion),
  KEY idx_matricula_ciclo_estado (id_ciclo, estado),
  CONSTRAINT fk_matricula_estudiante
    FOREIGN KEY (nie) REFERENCES estudiante (nie)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_matricula_seccion
    FOREIGN KEY (id_seccion) REFERENCES seccion (id_seccion)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_matricula_ciclo
    FOREIGN KEY (id_ciclo) REFERENCES ciclo_escolar (id_ciclo)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_matricula_usuario
    FOREIGN KEY (registrada_por) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE nota (
  id_nota           BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  nie               INT UNSIGNED      NOT NULL,
  cod_materia       VARCHAR(8)        NOT NULL,
  id_periodo        SMALLINT UNSIGNED NOT NULL,
  nota_act1         DECIMAL(4,2)      NULL,      -- 0.00-10.00 (valida app)
  nota_act2         DECIMAL(4,2)      NULL,
  nota_examen       DECIMAL(4,2)      NULL,
  promedio          DECIMAL(4,2)      NULL,      -- calculado, no editable
  riesgo_academico  BOOLEAN           NOT NULL DEFAULT FALSE,  -- promedio < 6.00
  dui_docente       CHAR(10)          NOT NULL,  -- quien registro
  bloqueada         BOOLEAN           NOT NULL DEFAULT FALSE,  -- 72h post-cierre
  registrada_en     DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizada_en    DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP
                                      ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_nota),
  UNIQUE KEY uq_nota (nie, cod_materia, id_periodo),
  KEY idx_nota_materia_periodo (cod_materia, id_periodo),
  KEY idx_nota_riesgo (id_periodo, riesgo_academico),
  KEY idx_nota_docente (dui_docente),
  CONSTRAINT fk_nota_estudiante
    FOREIGN KEY (nie) REFERENCES estudiante (nie)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_nota_materia
    FOREIGN KEY (cod_materia) REFERENCES materia (cod_materia)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_nota_periodo
    FOREIGN KEY (id_periodo) REFERENCES periodo_evaluativo (id_periodo)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_nota_docente
    FOREIGN KEY (dui_docente) REFERENCES docente (dui_docente)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE asistencia (
  id_asistencia BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nie           INT UNSIGNED    NOT NULL,
  cod_materia   VARCHAR(8)      NOT NULL,
  fecha         DATE            NOT NULL,
  estado        ENUM('Presente','Ausente','Tardanza','Justificado') NOT NULL,
  observacion   VARCHAR(200)    NULL,
  dui_docente   CHAR(10)        NOT NULL,
  PRIMARY KEY (id_asistencia),
  UNIQUE KEY uq_asistencia (nie, cod_materia, fecha),
  KEY idx_asistencia_fecha (fecha),
  KEY idx_asistencia_materia_fecha (cod_materia, fecha),
  KEY idx_asistencia_estado (estado),
  CONSTRAINT fk_asistencia_estudiante
    FOREIGN KEY (nie) REFERENCES estudiante (nie)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_asistencia_materia
    FOREIGN KEY (cod_materia) REFERENCES materia (cod_materia)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_asistencia_docente
    FOREIGN KEY (dui_docente) REFERENCES docente (dui_docente)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- MODULO: DISCIPLINARIO
-- ============================================================================

CREATE TABLE incidencia (
  id_incidencia     BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  nie               INT UNSIGNED      NOT NULL,
  id_periodo        SMALLINT UNSIGNED NOT NULL,  -- para escalamiento por trimestre
  fecha_incidencia  DATE              NOT NULL,
  hora_incidencia   TIME              NULL,
  tipo_falta        ENUM('Leve','Grave','Muy Grave') NOT NULL,
  escalada_auto     BOOLEAN           NOT NULL DEFAULT FALSE,  -- 3ra leve -> Grave
  descripcion       TEXT              NOT NULL,
  resolucion        TEXT              NULL,      -- correctivos/acuerdos/compromisos
  -- Quien registra y quien resuelve se guardan como usuario: Coordinacion,
  -- Direccion y Admin no tienen perfil docente. El DUI es opcional y solo
  -- esta presente cuando ese usuario tiene perfil docente.
  dui_reportante    CHAR(10)          NULL,
  registrada_por    INT UNSIGNED      NULL,      -- usuario que registro
  dui_resolutor     CHAR(10)          NULL,
  resuelta_por      INT UNSIGNED      NULL,      -- usuario que atendio/resolvio
  estado           ENUM('Abierta','En_Proceso','Resuelta','Apelada') NOT NULL DEFAULT 'Abierta',
  registrada_en     DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_incidencia),
  KEY idx_incidencia_estudiante_periodo (nie, id_periodo, tipo_falta),
  KEY idx_incidencia_fecha (fecha_incidencia),
  KEY idx_incidencia_estado (estado),
  KEY idx_incidencia_reportante (dui_reportante),
  KEY idx_incidencia_resolutor (dui_resolutor),
  CONSTRAINT fk_incidencia_estudiante
    FOREIGN KEY (nie) REFERENCES estudiante (nie)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_incidencia_periodo
    FOREIGN KEY (id_periodo) REFERENCES periodo_evaluativo (id_periodo)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_incidencia_reportante
    FOREIGN KEY (dui_reportante) REFERENCES docente (dui_docente)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_incidencia_resolutor
    FOREIGN KEY (dui_resolutor) REFERENCES docente (dui_docente)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_incidencia_registrada_por
    FOREIGN KEY (registrada_por) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_incidencia_resuelta_por
    FOREIGN KEY (resuelta_por) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE evidencia_incidencia (
  id_evidencia    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_incidencia   BIGINT UNSIGNED NOT NULL,
  archivo_ruta    VARCHAR(255)    NOT NULL,  -- ruta interna en /uploads
  archivo_nombre  VARCHAR(150)    NOT NULL,  -- nombre original
  mime_type       VARCHAR(80)     NOT NULL,  -- application/pdf, image/jpeg...
  subida_por      INT UNSIGNED    NOT NULL,  -- usuario
  subida_en       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_evidencia),
  KEY idx_evidencia_incidencia (id_incidencia),
  CONSTRAINT fk_evidencia_incidencia
    FOREIGN KEY (id_incidencia) REFERENCES incidencia (id_incidencia)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_evidencia_usuario
    FOREIGN KEY (subida_por) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE citacion (
  id_citacion     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_incidencia   BIGINT UNSIGNED NOT NULL,
  dui_tutor       CHAR(10)        NOT NULL,
  fecha_emision   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_citacion  DATETIME        NOT NULL,  -- fecha/hora de la reunion
  estado          ENUM('Emitida','Entregada','Atendida','No_Asistio') NOT NULL DEFAULT 'Emitida',
  observaciones   VARCHAR(500)    NULL,
  PRIMARY KEY (id_citacion),
  KEY idx_citacion_incidencia (id_incidencia),
  KEY idx_citacion_tutor (dui_tutor),
  KEY idx_citacion_estado (estado),
  CONSTRAINT fk_citacion_incidencia
    FOREIGN KEY (id_incidencia) REFERENCES incidencia (id_incidencia)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_citacion_tutor
    FOREIGN KEY (dui_tutor) REFERENCES tutor (dui_tutor)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- MODULO: SISTEMA
-- ============================================================================

CREATE TABLE notificacion (
  id_notificacion BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_usuario      INT UNSIGNED    NOT NULL,  -- destinatario
  tipo            ENUM('Riesgo_Academico','Reincidencia','Citacion','Cierre_Periodo','Sistema') NOT NULL,
  titulo          VARCHAR(150)    NOT NULL,
  mensaje         VARCHAR(500)    NOT NULL,
  referencia_tipo VARCHAR(50)     NULL,      -- ej: incidencia, nota
  referencia_id   VARCHAR(50)     NULL,      -- id del registro relacionado
  leida           BOOLEAN         NOT NULL DEFAULT FALSE,
  creada_en       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_notificacion),
  KEY idx_notif_usuario_leida (id_usuario, leida, creada_en),
  KEY idx_notif_tipo (tipo),
  CONSTRAINT fk_notif_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE log_auditoria (
  id_log            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_usuario        INT UNSIGNED    NOT NULL,
  tabla_afectada    VARCHAR(50)     NOT NULL,
  id_registro       VARCHAR(50)     NOT NULL,
  tipo_accion       ENUM('INSERT','UPDATE','DELETE','LOGIN','LOGOUT') NOT NULL,
  datos_anteriores  JSON            NULL,
  datos_nuevos      JSON            NULL,
  ip_origen         VARCHAR(45)     NOT NULL,
  fecha_hora        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_log),
  KEY idx_log_usuario_fecha (id_usuario, fecha_hora),
  KEY idx_log_tabla_registro (tabla_afectada, id_registro),
  KEY idx_log_accion (tipo_accion),
  KEY idx_log_fecha (fecha_hora),
  CONSTRAINT fk_log_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- FIN DEL ESQUEMA - 24 tablas
-- ============================================================================

-- ============================================================================
-- >>>>>>>>>>  002_vistas.sql
-- ============================================================================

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


-- ============================================================================
-- >>>>>>>>>>  003_funciones.sql
-- ============================================================================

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


-- ============================================================================
-- >>>>>>>>>>  004_triggers.sql
-- ============================================================================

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


-- ============================================================================
-- >>>>>>>>>>  005_procedimientos.sql
-- ============================================================================

-- ============================================================================
-- SCAD-INTESS - Procedimientos almacenados
-- Script: 005_procedimientos.sql
-- Motor:  MySQL 8.0+  (TiDB no admite procedimientos almacenados)
-- Nota:   Requiere 003_funciones.sql y 004_triggers.sql. Usa DELIMITER.
--         Se puede volver a ejecutar.
--
--         Tipo y pantalla de la aplicacion que lo ejecuta:
--
--         Simples
--           sp_boleta_estudiante          Boleta de notas y "Mis notas"
--           sp_registrar_nota             Notas (registro normal)
--         Con cursores
--           sp_notificar_riesgo           Periodos evaluativos, al cerrar uno
--           sp_reporte_secciones          Panel principal (cupos por seccion)
--         Con transacciones
--           sp_matricular_estudiante      Expediente del estudiante: Matricular
--           sp_retirar_matricula          Expediente del estudiante: Retirar
--           sp_guardar_notas_autorizadas  Notas (autorizacion especial); usa
--                                         ademas un cursor
--
--         Los procedimientos con transaccion informan el resultado en dos
--         parametros de salida: p_mensaje ('COMMIT -> ...' o 'ROLLBACK ->
--         motivo') y p_codigo (NULL si todo salio bien, o una clave corta que
--         la aplicacion traduce al idioma del usuario).
-- Autor:  Alexander Cortez
-- ============================================================================

USE scad_intess;

-- ============================================================================
-- PROCEDIMIENTOS SIMPLES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- sp_boleta_estudiante
-- Boleta de un estudiante en un periodo: todas las materias de la carga de su
-- seccion con sus notas y su situacion. Una materia sin nota registrada sale
-- como PENDIENTE.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_boleta_estudiante;
DELIMITER $$
CREATE PROCEDURE sp_boleta_estudiante(
    IN p_nie     INT UNSIGNED,
    IN p_periodo SMALLINT UNSIGNED
)
BEGIN
    SELECT fn_nombre_estudiante(p_nie) AS estudiante,
           ma.cod_materia,
           ma.nombre AS materia,
           n.nota_act1,
           n.nota_act2,
           n.nota_examen,
           n.promedio,
           COALESCE(n.riesgo_academico, 0) AS riesgo_academico,
           CASE
             WHEN n.promedio IS NULL THEN 'PENDIENTE'
             WHEN n.riesgo_academico = 1 THEN 'EN RIESGO'
             ELSE 'APROBADO'
           END AS situacion
      FROM periodo_evaluativo p
      INNER JOIN matricula m ON m.nie = p_nie AND m.id_ciclo = p.id_ciclo
      INNER JOIN (
            SELECT DISTINCT id_seccion, id_ciclo, cod_materia FROM carga_academica
           ) ca ON ca.id_seccion = m.id_seccion AND ca.id_ciclo = m.id_ciclo
      INNER JOIN materia ma ON ma.cod_materia = ca.cod_materia
      LEFT JOIN nota n ON n.nie = p_nie AND n.cod_materia = ca.cod_materia AND n.id_periodo = p.id_periodo
     WHERE p.id_periodo = p_periodo
     ORDER BY ma.nombre;
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- sp_registrar_nota
-- Registra o corrige la nota de un estudiante en una materia, si el periodo
-- lo admite (fn_periodo_admite_notas: Abierto, o cerrado hace menos de 72 h).
-- El promedio y el riesgo los calculan los triggers de la tabla nota.
-- Devuelve el id de la nota en p_id_nota, o NULL si no se guardo; el motivo
-- queda en p_mensaje.
--
-- No abre transaccion: participa en la de quien lo llama, para que las notas
-- de un mismo formulario se guarden o se descarten juntas.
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
    OUT p_id_nota BIGINT UNSIGNED,
    OUT p_mensaje VARCHAR(200)
)
BEGIN
    DECLARE v_promedio DECIMAL(4,2) DEFAULT NULL;

    SET p_id_nota = NULL;

    IF fn_periodo_admite_notas(p_periodo) = 0 THEN
        SET p_mensaje = 'El período no admite el registro de notas';
    ELSE
        INSERT INTO nota (nie, cod_materia, id_periodo, nota_act1, nota_act2, nota_examen, dui_docente)
        VALUES (p_nie, p_materia, p_periodo, p_act1, p_act2, p_examen, p_dui)
        ON DUPLICATE KEY UPDATE nota_act1 = p_act1, nota_act2 = p_act2, nota_examen = p_examen;

        SELECT id_nota, promedio INTO p_id_nota, v_promedio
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
-- Recorre con un cursor las secciones de un ciclo (o todas, si p_id_ciclo es
-- NULL), calcula sus cupos con fn_cupos_disponibles y arma un reporte
-- clasificado en una tabla temporal.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_reporte_secciones;
DELIMITER $$
CREATE PROCEDURE sp_reporte_secciones(IN p_id_ciclo SMALLINT UNSIGNED)
BEGIN
    DECLARE v_fin          INT DEFAULT 0;
    DECLARE v_id           INT UNSIGNED;
    DECLARE v_seccion      VARCHAR(20);
    DECLARE v_especialidad VARCHAR(100);
    DECLARE v_anio         INT;
    DECLARE v_cap          INT;
    DECLARE v_libres       INT;

    DECLARE cur_secc CURSOR FOR
        SELECT s.id_seccion, CONCAT(s.grado, '° ', s.nombre), e.nombre, c.anio, s.capacidad_max
          FROM seccion s
          INNER JOIN especialidad e ON e.id_especialidad = s.id_especialidad
          INNER JOIN ciclo_escolar c ON c.id_ciclo = s.id_ciclo
         WHERE p_id_ciclo IS NULL OR s.id_ciclo = p_id_ciclo
         ORDER BY c.anio, s.grado, e.nombre, s.nombre;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_fin = 1;

    DROP TEMPORARY TABLE IF EXISTS tmp_reporte;
    CREATE TEMPORARY TABLE tmp_reporte (
        id_seccion   INT,
        anio         INT,
        seccion      VARCHAR(20),
        especialidad VARCHAR(100),
        capacidad    INT,
        matriculados INT,
        cupos_libres INT,
        estado       VARCHAR(20)
    );

    OPEN cur_secc;

    leer: LOOP
        FETCH cur_secc INTO v_id, v_seccion, v_especialidad, v_anio, v_cap;
        IF v_fin = 1 THEN
            LEAVE leer;
        END IF;

        SET v_libres = fn_cupos_disponibles(v_id);

        INSERT INTO tmp_reporte VALUES (
            v_id, v_anio, v_seccion, v_especialidad, v_cap, v_cap - v_libres, v_libres,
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
-- Matricula a un estudiante en una seccion. En una sola transaccion valida la
-- seccion, el ciclo y el expediente, inserta la matricula (el trigger
-- trg_matricula_bi rechaza una seccion sin cupos), reactiva el expediente si
-- estaba Inactivo o Retirado y deja el registro en la bitacora. Si algo
-- falla no queda nada a medias.
--
-- p_codigo: seccionNoExiste, seccionNoPerteneceAlCiclo, cicloCerrado,
--           estudianteNoExiste, estudianteEgresado, yaMatriculado,
--           capacidadMaxima, matricularError.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_matricular_estudiante;
DELIMITER $$
CREATE PROCEDURE sp_matricular_estudiante(
    IN  p_nie           INT UNSIGNED,
    IN  p_seccion       INT UNSIGNED,
    IN  p_ciclo         SMALLINT UNSIGNED,
    IN  p_fecha         DATE,
    IN  p_observaciones VARCHAR(500),
    IN  p_usuario       INT UNSIGNED,
    IN  p_ip            VARCHAR(45),
    OUT p_id_matricula  INT UNSIGNED,
    OUT p_codigo        VARCHAR(40),
    OUT p_mensaje       VARCHAR(255)
)
BEGIN
    DECLARE v_codigo        VARCHAR(40) DEFAULT NULL;
    DECLARE v_errno         INT DEFAULT 0;
    DECLARE v_ciclo_seccion SMALLINT UNSIGNED DEFAULT NULL;
    DECLARE v_ciclo_estado  VARCHAR(20) DEFAULT NULL;
    DECLARE v_estado        VARCHAR(20) DEFAULT NULL;
    DECLARE v_fecha         DATE;
    DECLARE v_obs           VARCHAR(500);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 p_mensaje = MESSAGE_TEXT, v_errno = MYSQL_ERRNO;
        ROLLBACK;
        SET p_id_matricula = NULL;
        -- 1062: indice unico (nie, id_ciclo). 1644: SIGNAL del trigger de cupos.
        SET p_codigo = COALESCE(v_codigo, CASE v_errno
                                            WHEN 1062 THEN 'yaMatriculado'
                                            WHEN 1644 THEN 'capacidadMaxima'
                                            ELSE 'matricularError'
                                          END);
        SET p_mensaje = CONCAT('ROLLBACK -> ', p_mensaje);
    END;

    SET v_fecha = COALESCE(p_fecha, CURDATE());
    SET v_obs = NULLIF(TRIM(COALESCE(p_observaciones, '')), '');

    START TRANSACTION;

        -- FOR UPDATE: dos matriculas simultaneas en la misma seccion se hacen en fila
        SELECT s.id_ciclo, c.estado INTO v_ciclo_seccion, v_ciclo_estado
          FROM seccion s
          INNER JOIN ciclo_escolar c ON c.id_ciclo = s.id_ciclo
         WHERE s.id_seccion = p_seccion
           FOR UPDATE;

        IF v_ciclo_seccion IS NULL THEN
            SET v_codigo = 'seccionNoExiste';
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La sección no existe';
        END IF;
        IF v_ciclo_seccion <> p_ciclo THEN
            SET v_codigo = 'seccionNoPerteneceAlCiclo';
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La sección no pertenece al ciclo indicado';
        END IF;
        IF v_ciclo_estado = 'Cerrado' THEN
            SET v_codigo = 'cicloCerrado';
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El ciclo escolar está cerrado';
        END IF;

        SELECT estado INTO v_estado FROM estudiante WHERE nie = p_nie FOR UPDATE;

        IF v_estado IS NULL THEN
            SET v_codigo = 'estudianteNoExiste';
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El estudiante no existe';
        END IF;
        IF v_estado = 'Egresado' THEN
            SET v_codigo = 'estudianteEgresado';
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Un estudiante egresado no puede matricularse';
        END IF;

        INSERT INTO matricula (nie, id_seccion, id_ciclo, fecha_matricula, estado, observaciones, registrada_por)
        VALUES (p_nie, p_seccion, p_ciclo, v_fecha, 'Vigente', v_obs, p_usuario);
        SET p_id_matricula = LAST_INSERT_ID();

        -- quien vuelve a matricularse deja de estar Inactivo o Retirado
        IF v_estado <> 'Activo' THEN
            UPDATE estudiante SET estado = 'Activo' WHERE nie = p_nie;
            INSERT INTO log_auditoria
                (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_anteriores, datos_nuevos, ip_origen)
            VALUES (p_usuario, 'estudiante', p_nie, 'UPDATE',
                    JSON_OBJECT('estado', v_estado),
                    JSON_OBJECT('estado', 'Activo', 'motivo', 'matricula'),
                    p_ip);
        END IF;

        INSERT INTO log_auditoria (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_nuevos, ip_origen)
        VALUES (p_usuario, 'matricula', p_id_matricula, 'INSERT',
                JSON_OBJECT('nie', p_nie, 'id_seccion', p_seccion, 'id_ciclo', p_ciclo,
                            'fecha_matricula', DATE_FORMAT(v_fecha, '%Y-%m-%d'), 'estado', 'Vigente',
                            'observaciones', v_obs, 'origen', 'sp_matricular_estudiante'),
                p_ip);

    COMMIT;

    SET p_codigo = NULL;
    SET p_mensaje = CONCAT('COMMIT -> Matrícula ', p_id_matricula, ' registrada');
END$$
DELIMITER ;

-- ----------------------------------------------------------------------------
-- sp_retirar_matricula
-- Da de baja una matricula Vigente (Retirado: abandona los estudios;
-- Trasladado: se va a otra institucion). En una sola transaccion cambia el
-- estado de la matricula y agrega la observacion, pasa el expediente a
-- Retirado si el estudiante no conserva otra matricula Vigente en un ciclo
-- abierto, y deja ambos cambios en la bitacora. Devuelve en p_nie el
-- estudiante afectado.
--
-- p_codigo: matriculaNoExiste, matriculaNoVigente, retirarError.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_retirar_matricula;
DELIMITER $$
CREATE PROCEDURE sp_retirar_matricula(
    IN  p_id_matricula  INT UNSIGNED,
    IN  p_motivo        VARCHAR(20),
    IN  p_observaciones VARCHAR(500),
    IN  p_usuario       INT UNSIGNED,
    IN  p_ip            VARCHAR(45),
    OUT p_nie           INT UNSIGNED,
    OUT p_codigo        VARCHAR(40),
    OUT p_mensaje       VARCHAR(255)
)
BEGIN
    DECLARE v_codigo     VARCHAR(40) DEFAULT NULL;
    DECLARE v_estado     VARCHAR(20) DEFAULT NULL;
    DECLARE v_obs_previa VARCHAR(500) DEFAULT NULL;
    DECLARE v_seccion    INT UNSIGNED DEFAULT NULL;
    DECLARE v_exp_estado VARCHAR(20) DEFAULT NULL;
    DECLARE v_otras      INT DEFAULT 0;
    DECLARE v_obs        VARCHAR(500);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 p_mensaje = MESSAGE_TEXT;
        ROLLBACK;
        SET p_codigo = COALESCE(v_codigo, 'retirarError');
        SET p_mensaje = CONCAT('ROLLBACK -> ', p_mensaje);
    END;

    SET p_nie = NULL;
    SET v_obs = NULLIF(TRIM(COALESCE(p_observaciones, '')), '');

    START TRANSACTION;

        SELECT nie, estado, observaciones, id_seccion
          INTO p_nie, v_estado, v_obs_previa, v_seccion
          FROM matricula
         WHERE id_matricula = p_id_matricula
           FOR UPDATE;

        IF p_nie IS NULL THEN
            SET v_codigo = 'matriculaNoExiste';
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La matrícula no existe';
        END IF;
        IF v_estado <> 'Vigente' THEN
            SET v_codigo = 'matriculaNoVigente';
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La matrícula ya no está vigente';
        END IF;
        IF p_motivo IS NULL OR p_motivo NOT IN ('Retirado', 'Trasladado') THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El motivo debe ser Retirado o Trasladado';
        END IF;

        UPDATE matricula
           SET estado = p_motivo, observaciones = CONCAT_WS('\n', observaciones, v_obs)
         WHERE id_matricula = p_id_matricula;

        INSERT INTO log_auditoria
            (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_anteriores, datos_nuevos, ip_origen)
        VALUES (p_usuario, 'matricula', p_id_matricula, 'UPDATE',
                JSON_OBJECT('nie', p_nie, 'id_seccion', v_seccion, 'estado', v_estado, 'observaciones', v_obs_previa),
                JSON_OBJECT('estado', p_motivo, 'observaciones', v_obs, 'origen', 'sp_retirar_matricula'),
                p_ip);

        -- Solo cuentan los ciclos abiertos: las matriculas de ciclos cerrados siguen Vigente
        SELECT COUNT(*) INTO v_otras
          FROM matricula m
          INNER JOIN ciclo_escolar c ON c.id_ciclo = m.id_ciclo
         WHERE m.nie = p_nie AND m.estado = 'Vigente' AND c.estado <> 'Cerrado';

        IF v_otras = 0 THEN
            SELECT estado INTO v_exp_estado FROM estudiante WHERE nie = p_nie FOR UPDATE;
            UPDATE estudiante SET estado = 'Retirado' WHERE nie = p_nie;
            INSERT INTO log_auditoria
                (id_usuario, tabla_afectada, id_registro, tipo_accion, datos_anteriores, datos_nuevos, ip_origen)
            VALUES (p_usuario, 'estudiante', p_nie, 'UPDATE',
                    JSON_OBJECT('estado', v_exp_estado),
                    JSON_OBJECT('estado', 'Retirado', 'motivo', CONCAT('matricula ', p_id_matricula, ' ', p_motivo)),
                    p_ip);
        END IF;

    COMMIT;

    SET p_codigo = NULL;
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


-- ============================================================================
-- >>>>>>>>>>  006_datos_iniciales.sql
-- ============================================================================

-- ============================================================================
-- SCAD-INTESS - Datos iniciales
-- Script: 006_datos_iniciales.sql
-- Motor:  MySQL 8.0+ / TiDB
-- Nota:   Lo minimo para que el sistema arranque: roles, permisos,
--         especialidades, el ciclo escolar con sus periodos y el usuario
--         administrador. Los datos de prueba van aparte, en datos_prueba.sql.
-- Requiere: 001_schema.sql ejecutado previamente.
-- Autor:  Alexander Cortez
-- ============================================================================

USE scad_intess;

-- ============================================================================
-- ROLES
-- ============================================================================

INSERT INTO rol (id_rol, nombre, descripcion) VALUES
  (1, 'Admin',       'Administrador del sistema: gestion total, usuarios y auditoria'),
  (2, 'Director',    'Direccion General: aprobaciones, reportes globales, resolucion disciplinaria'),
  (3, 'Coordinador', 'Coordinacion de Disciplina y Orientacion: gestion disciplinaria completa'),
  (4, 'Secretaria',  'Secretaria Academica: matriculas, expedientes, generacion de reportes'),
  (5, 'Docente',     'Cuerpo docente: notas y asistencia de su carga academica, reporte de incidencias'),
  -- Sin filas en rol_permiso: los permisos abren datos de todos los
  -- estudiantes; su portal filtra por el NIE vinculado a su usuario
  (6, 'Estudiante',  'Portal del estudiante: consulta de su propio expediente, notas y asistencia');

-- ============================================================================
-- PERMISOS (codigo = modulo.accion)
-- ============================================================================

INSERT INTO permiso (codigo, descripcion, modulo) VALUES
  -- Usuarios y seguridad
  ('usuarios.ver',            'Ver listado y detalle de usuarios',                  'usuarios'),
  ('usuarios.crear',          'Crear usuarios y asignar roles',                     'usuarios'),
  ('usuarios.editar',         'Editar usuarios, cambiar estado y rol',              'usuarios'),
  ('usuarios.desactivar',     'Desactivar o bloquear usuarios',                     'usuarios'),

  -- Matricula y expedientes
  ('matricula.ver',           'Consultar expedientes y matriculas',                 'matricula'),
  ('matricula.crear',         'Procesar nuevas matriculas',                         'matricula'),
  ('matricula.editar',        'Actualizar datos de expediente y matricula',         'matricula'),
  ('matricula.retirar',       'Registrar retiros y traslados',                      'matricula'),

  -- Notas
  ('notas.ver',               'Consultar calificaciones',                           'notas'),
  ('notas.registrar',         'Ingresar y editar notas de su carga academica',      'notas'),
  ('notas.editar_bloqueada',  'Modificar notas bloqueadas (autorizacion especial)', 'notas'),

  -- Asistencia
  ('asistencia.ver',          'Consultar registros de asistencia',                  'asistencia'),
  ('asistencia.registrar',    'Tomar asistencia de su carga academica',             'asistencia'),

  -- Disciplina
  ('disciplina.ver',          'Consultar historial disciplinario',                  'disciplina'),
  ('disciplina.reportar',     'Registrar incidencias',                              'disciplina'),
  ('disciplina.resolver',     'Resolver incidencias graves y aplicar sanciones',    'disciplina'),
  ('disciplina.citar',        'Emitir y gestionar citaciones a tutores',            'disciplina'),

  -- Reportes
  ('reportes.boleta',         'Generar boleta de calificaciones (REP-01)',          'reportes'),
  ('reportes.conductual',     'Generar certificado conductual (REP-02)',            'reportes'),
  ('reportes.constancia',     'Generar constancia de matricula (REP-03)',           'reportes'),
  ('reportes.consolidado',    'Generar reporte gerencial consolidado',              'reportes'),

  -- Configuracion academica
  ('config.catalogos',        'Gestionar especialidades, materias y secciones',     'configuracion'),
  ('config.ciclos',           'Gestionar ciclos escolares y periodos evaluativos',  'configuracion'),
  ('config.carga',            'Asignar carga academica a docentes',                 'configuracion'),

  -- Auditoria
  ('auditoria.ver',           'Consultar bitacora de auditoria',                    'auditoria');

-- ============================================================================
-- ROL_PERMISO
-- ============================================================================

-- Admin: todos los permisos
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT 1, id_permiso FROM permiso;

-- Director: todo excepto gestion de usuarios (crear/editar/desactivar) y config de catalogos
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT 2, id_permiso FROM permiso
WHERE codigo IN (
  'usuarios.ver',
  'matricula.ver',
  'notas.ver', 'notas.editar_bloqueada',
  'asistencia.ver',
  'disciplina.ver', 'disciplina.reportar', 'disciplina.resolver', 'disciplina.citar',
  'reportes.boleta', 'reportes.conductual', 'reportes.constancia', 'reportes.consolidado',
  'config.ciclos', 'config.carga',
  'auditoria.ver'
);

-- Coordinador (Disciplina y Orientacion)
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT 3, id_permiso FROM permiso
WHERE codigo IN (
  'matricula.ver',
  'notas.ver',
  'asistencia.ver',
  'disciplina.ver', 'disciplina.reportar', 'disciplina.resolver', 'disciplina.citar',
  'reportes.conductual'
);

-- Secretaria Academica
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT 4, id_permiso FROM permiso
WHERE codigo IN (
  'matricula.ver', 'matricula.crear', 'matricula.editar', 'matricula.retirar',
  'notas.ver',
  'asistencia.ver',
  'reportes.boleta', 'reportes.constancia',
  'config.catalogos', 'config.carga'
);

-- Docente
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT 5, id_permiso FROM permiso
WHERE codigo IN (
  'notas.ver', 'notas.registrar',
  'asistencia.ver', 'asistencia.registrar',
  'disciplina.reportar'
);

-- ============================================================================
-- ESPECIALIDADES
-- ============================================================================

INSERT INTO especialidad (nombre) VALUES
  ('Bachillerato General'),
  ('Desarrollo de Software'),
  ('Administrativo Contable'),
  ('Electronica');

-- ============================================================================
-- CICLO ESCOLAR Y PERIODOS EVALUATIVOS
-- ============================================================================

INSERT INTO ciclo_escolar (anio, fecha_inicio, fecha_fin, estado) VALUES
  (2026, '2026-01-19', '2026-11-06', 'Activo');

INSERT INTO periodo_evaluativo (id_ciclo, numero, fecha_inicio, fecha_cierre, estado) VALUES
  (1, 1, '2026-01-19', '2026-04-24', 'Cerrado'),
  (1, 2, '2026-04-27', '2026-07-31', 'Abierto'),
  (1, 3, '2026-08-03', '2026-11-06', 'Pendiente');

-- ============================================================================
-- USUARIO ADMINISTRADOR INICIAL
-- ============================================================================
-- Password temporal: Admin2026!

INSERT INTO usuario (email, password_hash, id_rol, estado) VALUES
  ('admin@intess.edu.sv', '$2b$10$/mPXcJyZz3Grl84vJEcrAOs8OsNuiJ6PQzplrafvNBQMpnkDhUJK2', 1, 'Activo');
