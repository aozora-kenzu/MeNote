package store

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

const (
	DefaultWindowWidth  = 1280
	DefaultWindowHeight = 820
	MinWindowWidth      = 780
	MinWindowHeight     = 540
)

// WindowState stores portable window position, size, and maximized state in data/window-state.json.
type WindowState struct {
	X           int  `json:"x"`
	Y           int  `json:"y"`
	Width       int  `json:"width"`
	Height      int  `json:"height"`
	Maximized   bool `json:"maximized"`
	HasPosition bool `json:"hasPosition"`
}

var windowStateMu sync.Mutex

func DefaultWindowState() WindowState {
	return WindowState{
		Width:     DefaultWindowWidth,
		Height:    DefaultWindowHeight,
		Maximized: false,
	}
}

func WindowStatePath(dataDir string) string {
	return filepath.Join(dataDir, "window-state.json")
}

func LoadWindowState(dataDir string) WindowState {
	windowStateMu.Lock()
	defer windowStateMu.Unlock()

	st := DefaultWindowState()
	raw, err := os.ReadFile(WindowStatePath(dataDir))
	if err != nil {
		return st
	}
	if err := json.Unmarshal(raw, &st); err != nil {
		return DefaultWindowState()
	}
	if st.Width < MinWindowWidth || st.Width > 7680 {
		st.Width = DefaultWindowWidth
	}
	if st.Height < MinWindowHeight || st.Height > 4320 {
		st.Height = DefaultWindowHeight
	}
	return st
}

func SaveWindowState(dataDir string, st WindowState) error {
	windowStateMu.Lock()
	defer windowStateMu.Unlock()

	if st.Width < MinWindowWidth {
		st.Width = DefaultWindowWidth
	}
	if st.Height < MinWindowHeight {
		st.Height = DefaultWindowHeight
	}
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return err
	}

	raw, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}
	raw = append(raw, '\n')

	target := WindowStatePath(dataDir)
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o600); err != nil {
		return err
	}
	if err := os.Rename(tmp, target); err != nil {
		_ = os.Remove(tmp)
		return os.WriteFile(target, raw, 0o600)
	}
	return nil
}
