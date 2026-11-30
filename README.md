# SCAD-INTESS

Sistema de Control Académico y Disciplinario para el Instituto Nacional Tecnológico de San Salvador (INTESS). Plataforma web para la gestión de matrículas, calificaciones, asistencia, registro disciplinario y reportes oficiales de una institución de educación media con ~950 estudiantes.

Proyecto de cátedra — Universidad Francisco Gavidia, Equipo N°

## Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js (App Router) + TypeScript |
| Base de datos | MySQL 8.0+ |
| Acceso a datos | mysql2 (SQL directo, sin ORM ni migraciones) |
| Autenticación | Auth.js (NextAuth) + bcrypt, RBAC contra tablas `rol`/`permiso` |
| Validación | Zod (cliente y servidor); react-hook-form en los formularios de expediente |
| UI | Tailwind CSS + kit propio en `src/components/ui` |
| PDFs | @react-pdf/renderer |

## Requisitos previos

- Node.js 20+
- MySQL corriendo localmente (XAMPP funciona: solo se usa su MySQL, no Apache)
- Git

## Setup (primera vez)

**1. Clonar e instalar dependencias**

```bash
git clone https://github.com/Alex-UFG/SCAD-INTESS.git
cd SCAD-INTESS
npm install
```

**2. Crear la base de datos**

Con MySQL corriendo, ejecutar los scripts en orden desde la carpeta `database/`:

```bash
cd database
mysql -u root -p < 001_schema.sql
mysql -u root -p < 002_vistas.sql
mysql -u root -p < 003_funciones.sql
mysql -u root -p < 004_triggers.sql
mysql -u root -p < 005_procedimientos.sql
mysql -u root -p < 006_datos_iniciales.sql
```

En Windows, `run.bat` los ejecuta en ese orden. Como alternativa, `script_bd_completo.sql` reúne los seis en un solo archivo.

Esto crea la base `scad_intess` con 24 tablas, 5 vistas, 4 funciones, 4 triggers, 7 procedimientos y los datos iniciales: 6 roles, 25 permisos, 4 especialidades, el ciclo escolar con sus trimestres y el usuario administrador.

Notas según el servidor:

- Los scripts `003`, `004` y `005` usan `DELIMITER`: hay que ejecutarlos con el cliente `mysql` o con MySQL Workbench, no con un editor web.
- En Azure Database for MySQL, activar antes el parámetro `log_bin_trust_function_creators` (Server parameters → `ON`); sin él, las funciones y los triggers fallan con el error 1419.
- TiDB no admite funciones, triggers ni procedimientos almacenados: ahí solo se pueden ejecutar `001`, `002` y `006`. La aplicación funciona, pero el promedio de las notas lo calcula solo el código y la pantalla "Objetos de la base" muestra únicamente las vistas.

**3. Variables de entorno**

Crear un archivo `.env.local` en la raíz con:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=scad_intess
DB_SSL=false             # true para TiDB Cloud
AUTH_SECRET=        # generar con: npx auth secret
AUTH_URL=http://localhost:3000
BLOB_READ_WRITE_TOKEN=   # Vercel Blob; necesario para subir fotos de estudiantes y evidencias de incidencias
```

`.env.local` no se versiona. Nunca commitear credenciales.

**4. Levantar el servidor de desarrollo**

```bash
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000).

**5. Verificar la conexión a la base de datos**

Iniciar sesión con las credenciales iniciales de la sección siguiente. Si el panel carga con sus indicadores, la conexión funciona.

## Credenciales iniciales

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin@intess.edu.sv` | `Admin2026!` | Admin |

Cambiar la contraseña en el primer inicio de sesión.

## Base de datos: convención de scripts

**No se usan migraciones del framework.** El esquema vive en scripts SQL numerados dentro de `database/`, que se ejecutan en orden:

```
database/
├── 001_schema.sql            # CREATE DATABASE y las 24 tablas con sus FKs e índices
├── 002_vistas.sql            # 5 vistas con cálculos y agregados
├── 003_funciones.sql         # 4 funciones almacenadas (solo MySQL)
├── 004_triggers.sql          # 4 triggers (solo MySQL)
├── 005_procedimientos.sql    # 7 procedimientos: 2 simples, 2 con cursores, 3 con transacciones (solo MySQL)
├── 006_datos_iniciales.sql   # roles, permisos, catálogos y administrador inicial
├── script_bd_completo.sql    # los seis scripts anteriores en un solo archivo
├── datos_prueba.sql          # opcional: materias, docentes, cargas, notas, asistencia e incidencias de prueba
└── run.bat                   # ejecuta los scripts numerados en orden (Windows)
```

Qué contiene cada script de objetos:

| Script | Objetos |
|---|---|
| `002_vistas.sql` | `vw_ocupacion_secciones`, `vw_rendimiento_estudiante`, `vw_resumen_asistencia`, `vw_carga_docente`, `vw_estudiantes_matriculados` |
| `003_funciones.sql` | `fn_calcular_promedio`, `fn_cupos_disponibles`, `fn_nombre_estudiante`, `fn_porcentaje_asistencia` |
| `004_triggers.sql` | `trg_nota_bi`, `trg_nota_bu`, `trg_matricula_bi`, `trg_estudiante_au` |
| `005_procedimientos.sql` | Simples: `sp_boleta_estudiante`, `sp_registrar_nota`. Con cursores: `sp_notificar_riesgo`, `sp_reporte_secciones`. Con transacciones: `sp_matricular_estudiante`, `sp_retirar_matricula`, `sp_guardar_notas_autorizadas` (transacción y cursor) |

`datos_prueba.sql` no forma parte del esquema: es solo para desarrollo y demos. Completa lo que falte a partir del ciclo Activo y sus matrículas, y se puede ejecutar varias veces sin duplicar datos.

Reglas:

- `001_schema.sql` describe la estructura completa y vigente. Para recrear la base desde cero: `DROP DATABASE scad_intess;` y volver a correr los scripts en orden.
- Un cambio de estructura sobre una base que ya tiene datos se aplica con un `ALTER TABLE` y, en el mismo commit, se refleja en `001_schema.sql`.
- Los scripts `002` a `005` se pueden volver a ejecutar sobre una base existente (`CREATE OR REPLACE` / `DROP ... IF EXISTS`): así se actualiza un objeto.
- Al cambiar cualquier script numerado hay que regenerar `script_bd_completo.sql`.

## Estructura del proyecto

```
├── database/          # Scripts SQL versionados (schema + seeds)
├── src/
│   ├── app/           # Rutas, layouts y API (App Router)
│   ├── components/    # Componentes UI compartidos (ui/: botones, alertas, tablas, modales)
│   ├── hooks/         # useFormAction: envío de formularios a server actions
│   ├── lib/           # db.ts (pool mysql2), auth, validaciones Zod
│   └── types/         # Interfaces TypeScript por tabla
└── messages/          # Textos es/en (next-intl)
```

## Módulos

- **Matrícula** — expedientes estudiantiles, tutores legales, asignación de sección
- **Control de Notas** — captura por trimestre (Act1 35% + Act2 35% + Examen 30%), detección de riesgo académico (< 6.00), bloqueo 72h tras cierre de periodo
- **Registro Disciplinario** — incidencias Leve/Grave/Muy Grave, escalamiento automático (3 leves → Grave), citaciones a tutores, evidencias
- **Reportes** — boleta de calificaciones (REP-01), certificado conductual (REP-02), constancia de matrícula (REP-03), consolidado gerencial
- **Portal del estudiante** — el rol Estudiante consulta solo su expediente, notas y asistencia. No tiene permisos: los datos se filtran por el NIE vinculado a su usuario. La cuenta se crea desde el expediente del estudiante (requiere `usuarios.crear`)
- **Objetos de la base** — vistas, funciones, procedimientos y triggers (scripts 002 a 005). Los triggers de `nota` calculan promedio y riesgo y protegen las notas bloqueadas (solo `sp_guardar_notas_autorizadas` puede corregirlas); el de `matricula` impide exceder el cupo. La pantalla "Objetos de la base" (solo Admin) consulta las vistas y ejecuta funciones y procedimientos. Requieren MySQL: en TiDB solo funcionan las vistas
- **Auditoría** — bitácora inmutable de toda acción (usuario, datos antes/después, IP)
