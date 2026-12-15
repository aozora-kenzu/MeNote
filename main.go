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
		println("Error locating portable data directory:", err.Error())
		return
	}

	st, err := store.Open(dataDir)
	if err != nil {
		println("Error opening MeNote database:", err.Error())
		return
	}

	app := NewApp(st, dataDir)
	winState := store.LoadWindowState(dataDir)

	startState := options.Normal
	if winState.Maximized {
		startState = options.Maximised
	} else if cfg, cfgErr := st.GetSettings(); cfgErr == nil && cfg.WindowMaximized {
		startState = options.Maximised
	}

	err = wails.Run(&options.App{
		Title:            "MeNote",
		Width:            winState.Width,
		Height:           winState.Height,
		MinWidth:         store.MinWindowWidth,
		MinHeight:        store.MinWindowHeight,
		WindowStartState: startState,
		Frameless:        true,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 13, G: 17, B: 23, A: 255},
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
			Theme:               windows.Dark,
		},
		Bind: []interface{}{
			app,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
