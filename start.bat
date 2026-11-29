@echo off
title NEON ARENA server
cd /d "%~dp0"
if not exist node_modules (call npm install)
start "" http://localhost:3000
node server.js
pause
