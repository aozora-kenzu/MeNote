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
// the new executable, and cleans up temporary files without touching ./data/.
func LaunchSelfReplaceScript(currentExe, stagedExe string, pid int) error {
	scriptPath := filepath.Join(os.TempDir(), fmt.Sprintf("menote-updater-%d.cmd", pid))
	backupExe := currentExe + ".old"

	script := fmt.Sprintf("@echo off\r\n"+
		"setlocal enableextensions\r\n"+
		"set \"TARGET=%s\"\r\n"+
		"set \"STAGED=%s\"\r\n"+
		"set \"BACKUP=%s\"\r\n"+
		"set \"PID=%d\"\r\n"+
		"\r\n"+
		"for /L %%%%i in (1,1,30) do (\r\n"+
		"  tasklist /FI \"PID eq %%PID%%\" 2>nul | find \" %%PID%% \" >nul\r\n"+
		"  if errorlevel 1 goto swap\r\n"+
		"  ping -n 2 127.0.0.1 >nul\r\n"+
		")\r\n"+
		"\r\n"+
		":swap\r\n"+
		"if exist \"%%BACKUP%%\" del /f /q \"%%BACKUP%%\" >nul 2>&1\r\n"+
		"move /y \"%%TARGET%%\" \"%%BACKUP%%\" >nul 2>&1\r\n"+
		"move /y \"%%STAGED%%\" \"%%TARGET%%\" >nul 2>&1\r\n"+
		"if errorlevel 1 (\r\n"+
		"  if exist \"%%BACKUP%%\" move /y \"%%BACKUP%%\" \"%%TARGET%%\" >nul 2>&1\r\n"+
		"  start \"\" \"%%TARGET%%\"\r\n"+
		"  del /f /q \"%%~f0\" >nul 2>&1\r\n"+
		"  exit /b 1\r\n"+
		")\r\n"+
		"\r\n"+
		"start \"\" \"%%TARGET%%\"\r\n"+
		"ping -n 2 127.0.0.1 >nul\r\n"+
		"if exist \"%%BACKUP%%\" del /f /q \"%%BACKUP%%\" >nul 2>&1\r\n"+
		"del /f /q \"%%~f0\" >nul 2>&1\r\n", currentExe, stagedExe, backupExe, pid)

	if err := os.WriteFile(scriptPath, []byte(script), 0o600); err != nil {
		return fmt.Errorf("failed to prepare update script: %w", err)
	}

	cmd := exec.Command("cmd.exe", "/C", scriptPath)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if err := cmd.Start(); err != nil {
		_ = os.Remove(scriptPath)
		return fmt.Errorf("failed to launch update script: %w", err)
	}
	return nil
}
