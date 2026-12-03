//go:build windows

package updater

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

// LaunchSelfReplaceScript spawns a hidden batch script that waits for the current PID
// to exit, replaces currentExe with stagedExe (with rollback on failure), relaunches
// the new executable, and cleans up temporary files.
func LaunchSelfReplaceScript(currentExe, stagedExe string, pid int) error {
	scriptPath := filepath.Join(os.TempDir(), fmt.Sprintf("menote-updater-%d.cmd", pid))
	backupExe := currentExe + ".old"

	script := fmt.Sprintf(`@echo off
setlocal enableextensions
set "TARGET=%s"
set "STAGED=%s"
set "BACKUP=%s"
set "PID=%d"

for /L %%%%i in (1,1,30) do (
  tasklist /FI "PID eq %%PID%%" 2>nul | find " %%PID%% " >nul
  if errorlevel 1 goto swap
  ping -n 2 127.0.0.1 >nul
)

:swap
if exist "%%BACKUP%%" del /f /q "%%BACKUP%%" >nul 2>&1
move /y "%%TARGET%%" "%%BACKUP%%" >nul 2>&1
move /y "%%STAGED%%" "%%TARGET%%" >nul 2>&1
if errorlevel 1 (
  if exist "%%BACKUP%%" move /y "%%BACKUP%%" "%%TARGET%%" >nul 2>&1
  start "" "%%TARGET%%"
  del /f /q "%%~f0" >nul 2>&1
  exit /b 1
)

start "" "%%TARGET%%"
ping -n 2 127.0.0.1 >nul
if exist "%%BACKUP%%" del /f /q "%%BACKUP%%" >nul 2>&1
del /f /q "%%~f0" >nul 2>&1
`, currentExe, stagedExe, backupExe, pid)

	if err := os.WriteFile(scriptPath, []byte(script), 0o600); err != nil {
		return fmt.Errorf("gagal menyiapkan skrip pembaruan: %w", err)
	}

	cmd := exec.Command("cmd.exe", "/C", scriptPath)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if err := cmd.Start(); err != nil {
		_ = os.Remove(scriptPath)
		return fmt.Errorf("gagal menjalankan skrip pembaruan: %w", err)
	}
	return nil
}
