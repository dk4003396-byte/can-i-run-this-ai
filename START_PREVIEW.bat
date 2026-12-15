@echo off
cd /d "%~dp0"
echo Building latest pages from config.json and data/models.json...
node scripts\build_site.js
echo Opening local preview in your browser...
start http://localhost:8090
node scripts\preview_server.js
pause
