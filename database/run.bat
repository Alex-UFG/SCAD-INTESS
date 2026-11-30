@echo off
set /p MYSQL_USER=Usuario MySQL (default root):
if "%MYSQL_USER%"=="" set MYSQL_USER=root
mysql -u %MYSQL_USER% -p < 001_schema.sql
mysql -u %MYSQL_USER% -p < 002_vistas.sql
mysql -u %MYSQL_USER% -p < 003_funciones.sql
mysql -u %MYSQL_USER% -p < 004_triggers.sql
mysql -u %MYSQL_USER% -p < 005_procedimientos.sql
mysql -u %MYSQL_USER% -p < 006_datos_iniciales.sql
echo Base de datos scad_intess lista.
