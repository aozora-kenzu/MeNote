package main

import (
	"embed"
	"path/filepath"

	"MeNote/internal/store"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	dataDir, err := store.ResolvePortableDataDir()
	if err != nil {
		println("Error locating portable MeNoteData:", err.Error())
		return
	}

	st, err := store.Open(dataDir)
	if err != nil {
		println("Error opening MeNote database:", err.Error())
		return
	}

	app := NewApp(st, dataDir)

	startState := options.Normal
	if cfg, cfgErr := st.GetSettings(); cfgErr == nil && cfg.WindowMaximized {
		startState = options.Maximised
	}

	err = wails.Run(&options.App{
		Title:            "MeNote",
		Width:            1280,
		Height:           820,
		MinWidth:         780,
		MinHeight:        540,
		WindowStartState: startState,
		Frameless:        true,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 15, G: 18, B: 26, A: 255},
		OnStartup:        app.startup,
		OnBeforeClose:    app.beforeClose,
		OnShutdown:       app.shutdown,
		DragAndDrop: &options.DragAndDrop{
			EnableFileDrop:     true,
			DisableWebViewDrop: true,
			CSSDropProperty:    "--wails-drop-target",
			CSSDropValue:       "drop",
		},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId:               "com.akzteam.menote.portable.v1",
			OnSecondInstanceLaunch: app.onSecondInstanceLaunch,
		},
		Windows: &windows.Options{
			WebviewUserDataPath: filepath.Join(dataDir, ".webview2"),
			Theme:               windows.SystemDefault,
		},
		Bind: []interface{}{
			app,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
