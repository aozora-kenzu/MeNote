//go:build windows

package store

import (
	"sort"
	"strings"
	"syscall"
	"unsafe"
)

type SystemFont struct {
	Name      string `json:"name"`
	Monospace bool   `json:"monospace"`
}

const (
	defaultCharset = 1
	fixedPitch     = 1
)

type logfontW struct {
	lfHeight         int32
	lfWidth          int32
	lfEscapement     int32
	lfOrientation    int32
	lfWeight         int32
	lfItalic         byte
	lfUnderline      byte
	lfStrikeOut      byte
	lfCharSet        byte
	lfOutPrecision   byte
	lfClipPrecision  byte
	lfQuality        byte
	lfPitchAndFamily byte
	lfFaceName       [32]uint16
}

var (
	user32             = syscall.NewLazyDLL("user32.dll")
	gdi32              = syscall.NewLazyDLL("gdi32.dll")
	procGetDC          = user32.NewProc("GetDC")
	procReleaseDC      = user32.NewProc("ReleaseDC")
	procEnumFontFamExW = gdi32.NewProc("EnumFontFamiliesExW")
)

// ListSystemFonts enumerates installed Windows font families, marking fixed-pitch (monospace) fonts.
func ListSystemFonts() []SystemFont {
	hdc, _, _ := procGetDC.Call(0)
	if hdc == 0 {
		return []SystemFont{}
	}
	defer procReleaseDC.Call(0, hdc)

	var lf logfontW
	lf.lfCharSet = defaultCharset

	seen := make(map[string]SystemFont)
	cb := syscall.NewCallback(func(lpelfe *logfontW, lpntme uintptr, fontType uint32, lParam uintptr) uintptr {
		name := syscall.UTF16ToString(lpelfe.lfFaceName[:])
		name = strings.TrimSpace(name)
		if name == "" || strings.HasPrefix(name, "@") {
			return 1
		}
		isMono := (lpelfe.lfPitchAndFamily & 0x03) == fixedPitch
		key := strings.ToLower(name)
		if existing, ok := seen[key]; !ok || (isMono && !existing.Monospace) {
			seen[key] = SystemFont{
				Name:      name,
				Monospace: isMono,
			}
		}
		return 1
	})

	_, _, _ = procEnumFontFamExW.Call(
		hdc,
		uintptr(unsafe.Pointer(&lf)),
		cb,
		0,
		0,
	)

	out := make([]SystemFont, 0, len(seen))
	for _, f := range seen {
		out = append(out, f)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Monospace != out[j].Monospace {
			return out[i].Monospace
		}
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	return out
}
