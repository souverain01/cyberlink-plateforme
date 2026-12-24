@echo off
cd /d "%~dp0"

REM Vérifier s'il y a des modifications
git status --porcelain > nul 2>&1
for /f %%i in ('git status --porcelain') do goto has_changes
echo Aucune modification detectee.
pause
exit /b 0

:has_changes
echo === Modifications detectees ===
git status --short
echo.

REM Demander un message de commit
set /p msg="Message du commit (ou appuyez sur Entree pour un message auto) : "
if "%msg%"=="" set msg=Mise a jour du %date% %time%

REM Ajouter, commiter et pousser
git add .
git commit -m "%msg%"
git push origin main

if %errorlevel%==0 (
    echo.
    echo === Push reussi sur GitHub ! ===
) else (
    echo.
    echo === Erreur lors du push ===
)
pause
