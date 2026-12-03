package updater

import (
	"archive/zip"
	"bytes"
	"context"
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

func TestCheckLatestReleaseUpdateAvailable(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(githubRelease{
			TagName:     "v1.2.0",
			Name:        "MeNote v1.2.0",
			Body:        "Bug fixes and performance improvements",
			HTMLURL:     "https://github.com/aozora-kenzu/MeNote/releases/tag/v1.2.0",
			PublishedAt: "2026-12-03T10:00:00Z",
			Assets: []githubAsset{
				{Name: "MeNote-v1.2.0-portable.zip", BrowserDownloadURL: "https://example.com/MeNote.zip"},
				{Name: "MeNote-v1.2.0-portable.exe", BrowserDownloadURL: "https://example.com/MeNote.exe"},
			},
		})
	}))
	defer srv.Close()

	res := checkLatestReleaseFromURL(context.Background(), srv.URL, "1.0.0")
	if res.Status != "update_available" {
		t.Fatalf("Status = %q, want update_available", res.Status)
	}
	if !res.HasUpdate {
		t.Fatal("HasUpdate = false, want true")
	}
	if !res.CanAutoUpdate {
		t.Fatal("CanAutoUpdate = false, want true")
	}
	if res.AssetName != "MeNote-v1.2.0-portable.exe" {
		t.Fatalf("AssetName = %q, want MeNote-v1.2.0-portable.exe", res.AssetName)
	}
	if res.LatestVersion != "1.2.0" {
		t.Fatalf("LatestVersion = %q, want 1.2.0", res.LatestVersion)
	}
	if res.DownloadURL != "https://example.com/MeNote.exe" {
		t.Fatalf("DownloadURL = %q, want .exe asset", res.DownloadURL)
	}
}

func TestCheckLatestReleaseUpToDate(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(githubRelease{
			TagName: "v1.0.0",
			HTMLURL: "https://github.com/aozora-kenzu/MeNote/releases/tag/v1.0.0",
		})
	}))
	defer srv.Close()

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

func TestDownloadAndStageUpdateExe(t *testing.T) {
	payload := append([]byte("MZ"), make([]byte, 128)...)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write(payload)
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	targetExe := filepath.Join(tmpDir, "MeNote.exe")

	var seenProgress bool
	staged, err := DownloadAndStageUpdate(context.Background(), srv.URL+"/MeNote.exe", "MeNote.exe", targetExe, func(p UpdateProgress) {
		seenProgress = true
	})
	if err != nil {
		t.Fatalf("DownloadAndStageUpdate() error: %v", err)
	}
	if !seenProgress {
		t.Fatal("expected progress callback to be invoked")
	}
	got, err := os.ReadFile(staged)
	if err != nil {
		t.Fatalf("failed reading staged file: %v", err)
	}
	if !bytes.Equal(got, payload) {
		t.Fatalf("staged payload mismatch")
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
	if _, err := os.Stat(targetExe + ".new"); !os.IsNotExist(err) {
		t.Fatal("expected invalid .new file to be cleaned up")
	}
}
