//go:build !windows

package updater

import "errors"

// LaunchSelfReplaceScript is only supported on Windows portable builds.
func LaunchSelfReplaceScript(currentExe, stagedExe string, pid int) error {
	return errors.New("portable auto-replace is only supported on Windows")
}
