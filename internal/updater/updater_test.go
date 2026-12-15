package updater

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestCompareVersions(t *testing.T) {
	cases := []struct {
		cur  string
		lat  string
		want int
	}{
		{"1.0.0", "1.0.0", 0},
		{"v1.0.0", "1.0.0", 0},
		{"1.0.0", "v1.0.1", -1},
		{"1.0.0", "v1.2.0", -1},
		{"1.2.3", "v2.0.0", -1},
		{"1.2.0", "1.1.9", 1},
		{"v2.0.0-beta.1", "v2.0.0", 0},
		{"1.0.0", "v1.0.1+build5", -1},
	}

	for _, tc := range cases {
		if got := CompareVersions(tc.cur, tc.lat); got != tc.want {
			t.Errorf("CompareVersions(%q, %q) = %d, want %d", tc.cur, tc.lat, got, tc.want)
		}
	}
}

func TestCheckLatestReleaseUpdateAvailableWithChecksum(t *testing.T) {
	var baseURL string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(githubRelease{
			TagName:     "v1.2.0",
			Name:        "MeNote - v1.2.0",
			Body:        "Bug fixes and performance improvements",
			HTMLURL:     baseURL + "/releases/tag/v1.2.0",
			PublishedAt: "2026-12-15T10:00:00Z",
			Assets: []githubAsset{
				{Name: "MeNote-v1.2.0-win-x64-portable.zip", BrowserDownloadURL: baseURL + "/MeNote.zip"},
				{Name: "MeNote-v1.2.0-win-x64-portable.zip.sha256", BrowserDownloadURL: baseURL + "/MeNote.zip.sha256"},
				{Name: "MeNote.exe", BrowserDownloadURL: baseURL + "/MeNote.exe"},
				{Name: "MeNote.exe.sha256", BrowserDownloadURL: baseURL + "/MeNote.exe.sha256"},
			},
		})
	}))
	defer srv.Close()
	baseURL = srv.URL

	res := checkLatestReleaseFromURL(context.Background(), srv.URL, "1.0.0")
	if res.Status != "update_available" || !res.HasUpdate || !res.CanAutoUpdate {
		t.Fatalf("unexpected release result: %+v", res)
	}
	if res.AssetName != "MeNote.exe" {
		t.Fatalf("AssetName = %q, want MeNote.exe", res.AssetName)
	}
	if res.ChecksumAsset != "MeNote.exe.sha256" || res.ChecksumURL != baseURL+"/MeNote.exe.sha256" {
		t.Fatalf("expected paired sha256 asset, got name=%q url=%q", res.ChecksumAsset, res.ChecksumURL)
	}
}

func TestCheckLatestReleaseUpToDate(t *testing.T) {
	var baseURL string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(githubRelease{
			TagName: "v1.0.0",
			HTMLURL: baseURL + "/releases/tag/v1.0.0",
		})
	}))
	defer srv.Close()
	baseURL = srv.URL

	res := checkLatestReleaseFromURL(context.Background(), srv.URL, "1.0.0")
	if res.Status != "up_to_date" || res.HasUpdate {
		t.Fatalf("unexpected result: %+v", res)
	}
}

func TestCheckLatestReleaseNotFound(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotFound)
	}))
	defer srv.Close()

	res := checkLatestReleaseFromURL(context.Background(), srv.URL, "1.0.0")
	if res.Status != "no_release" || res.HasUpdate {
		t.Fatalf("unexpected result for 404: %+v", res)
	}
}

func TestCheckLatestReleaseServerErrorAndBadJSON(t *testing.T) {
	srv500 := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer srv500.Close()

	res500 := checkLatestReleaseFromURL(context.Background(), srv500.URL, "1.0.0")
	if res500.Status != "error" || res500.Error == "" {
		t.Fatalf("expected error status on HTTP 500, got %+v", res500)
	}

	srvBad := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("{not-json"))
	}))
	defer srvBad.Close()

	resBad := checkLatestReleaseFromURL(context.Background(), srvBad.URL, "1.0.0")
	if resBad.Status != "error" || resBad.Error == "" {
		t.Fatalf("expected error status on invalid JSON, got %+v", resBad)
	}
}

func TestDownloadAndStageUpdateExeWithValidChecksum(t *testing.T) {
	payload := append([]byte("MZ"), make([]byte, 128)...)
	sum := sha256.Sum256(payload)
	hexSum := hex.EncodeToString(sum[:])

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/MeNote.exe.sha256" {
			_, _ = w.Write([]byte(hexSum + "  MeNote.exe\r\n"))
			return
		}
		_, _ = w.Write(payload)
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	targetExe := filepath.Join(tmpDir, "MeNote.exe")

	var seenVerifying bool
	staged, err := DownloadAndStageUpdateWithChecksum(
		context.Background(),
		srv.URL+"/MeNote.exe",
		"MeNote.exe",
		srv.URL+"/MeNote.exe.sha256",
		targetExe,
		func(p UpdateProgress) {
			if p.Phase == "verifying" {
				seenVerifying = true
			}
		},
	)
	if err != nil {
		t.Fatalf("DownloadAndStageUpdateWithChecksum() error: %v", err)
	}
	if !seenVerifying {
		t.Fatal("expected verifying phase callback")
	}
	got, err := os.ReadFile(staged)
	if err != nil {
		t.Fatalf("failed reading staged file: %v", err)
	}
	if !bytes.Equal(got, payload) {
		t.Fatalf("staged payload mismatch")
	}
}

func TestDownloadAndStageUpdateRejectsBadChecksum(t *testing.T) {
	payload := append([]byte("MZ"), make([]byte, 64)...)
	badHex := "0000000000000000000000000000000000000000000000000000000000000000"

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/MeNote.exe.sha256" {
			_, _ = w.Write([]byte(badHex + "  MeNote.exe\r\n"))
			return
		}
		_, _ = w.Write(payload)
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	targetExe := filepath.Join(tmpDir, "MeNote.exe")

	if _, err := DownloadAndStageUpdateWithChecksum(
		context.Background(),
		srv.URL+"/MeNote.exe",
		"MeNote.exe",
		srv.URL+"/MeNote.exe.sha256",
		targetExe,
		nil,
	); err == nil {
		t.Fatal("expected checksum mismatch error")
	}
}

func TestDownloadAndStageUpdateZip(t *testing.T) {
	exePayload := append([]byte("MZ"), []byte("dummy-pe-content")...)
	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)
	fw, err := zw.Create("MeNote/MeNote.exe")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fw.Write(exePayload); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write(zipBuf.Bytes())
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	targetExe := filepath.Join(tmpDir, "MeNote.exe")

	staged, err := DownloadAndStageUpdate(context.Background(), srv.URL+"/MeNote.zip", "MeNote-portable.zip", targetExe, nil)
	if err != nil {
		t.Fatalf("DownloadAndStageUpdate() zip error: %v", err)
	}
	got, err := os.ReadFile(staged)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, exePayload) {
		t.Fatalf("extracted exe payload mismatch")
	}
}

func TestDownloadAndStageUpdateRejectsInvalidPE(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte("not-an-executable"))
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	targetExe := filepath.Join(tmpDir, "MeNote.exe")

	if _, err := DownloadAndStageUpdate(context.Background(), srv.URL+"/MeNote.exe", "MeNote.exe", targetExe, nil); err == nil {
		t.Fatal("expected error for non-MZ payload")
	}
}
