//go:build !windows

package store

type SystemFont struct {
	Name      string `json:"name"`
	Monospace bool   `json:"monospace"`
}

func ListSystemFonts() []SystemFont {
	return []SystemFont{}
}
