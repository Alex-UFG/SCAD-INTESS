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
mysql -u root -p < 002_seed.sql
mysql -u root -p < 003_disciplina_registrada_por.sql
mysql -u root -p < 004_rol_estudiante.sql
```

Esto crea la base `scad_intess` con 24 tablas y los datos estructurales: 6 roles, 25 permisos, 4 especialidades, el ciclo escolar con sus trimestres y el usuario administrador inicial.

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
├── 001_schema.sql   # 24 tablas, FKs e índices
├── 002_seed.sql     # roles, permisos, catálogos, admin inicial
├── 003_disciplina_registrada_por.sql  # incidencia: usuario que registra/resuelve
├── 004_rol_estudiante.sql             # rol Estudiante y vínculo estudiante-usuario
└── run.bat          # ejecuta todo en orden (Windows)
```

Reglas:

- Los scripts ya mergeados son **inmutables**: un cambio de esquema se agrega como nuevo script (`003_alter_x.sql`), nunca editando los anteriores.
- Para recrear la base desde cero: `DROP DATABASE scad_intess;` y volver a correr los scripts en orden.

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
- **Auditoría** — bitácora inmutable de toda acción (usuario, datos antes/después, IP)
