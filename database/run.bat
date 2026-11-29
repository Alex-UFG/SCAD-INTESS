@echo off
set /p MYSQL_USER=Usuario MySQL (default root): 
if "%MYSQL_USER%"=="" set MYSQL_USER=root
mysql -u %MYSQL_USER% -p < 001_schema.sql
mysql -u %MYSQL_USER% -p < 002_seed.sql
mysql -u %MYSQL_USER% -p < 003_disciplina_registrada_por.sql
mysql -u %MYSQL_USER% -p < 004_rol_estudiante.sql
echo Base de datos scad_intess lista.