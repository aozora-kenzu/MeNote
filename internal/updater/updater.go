package updater

import (
	"archive/zip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	AppVersion       = "1.1.0"
	RepoOwner        = "aozora-kenzu"
	RepoName         = "MeNote"
	GitHubRepoURL    = "https://github.com/aozora-kenzu/MeNote"
	LatestReleaseAPI = "https://api.github.com/repos/aozora-kenzu/MeNote/releases/latest"
)

// AppInfo describes static application metadata and portable directory paths.
type AppInfo struct {
	Name       string `json:"name"`
	Version    string `json:"version"`
	Developer  string `json:"developer"`
	Email      string `json:"email"`
	Website    string `json:"website"`
	Telegram   string `json:"telegram"`
	GitHubRepo string `json:"githubRepo"`
	License    string `json:"license"`
	BuiltWith  string `json:"builtWith"`
	AppFolder  string `json:"appFolder"`
	DataFolder string `json:"dataFolder"`
}

// UpdateCheckResult represents the outcome of checking GitHub Releases for updates.
type UpdateCheckResult struct {
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion"`
	HasUpdate      bool   `json:"hasUpdate"`
	ReleaseURL     string `json:"releaseUrl"`
	ReleaseName    string `json:"releaseName"`
	ReleaseNotes   string `json:"releaseNotes"`
	PublishedAt    string `json:"publishedAt"`
	DownloadURL    string `json:"downloadUrl"`
	AssetName      string `json:"assetName"`
	CanAutoUpdate  bool   `json:"canAutoUpdate"`
	CheckedAt      string `json:"checkedAt"`
	Status         string `json:"status"` // "up_to_date" | "update_available" | "no_release" | "error"
	Error          string `json:"error,omitempty"`
}

// UpdateProgress reports download and staging progress to the UI.
type UpdateProgress struct {
	Phase      string `json:"phase"` // "downloading" | "extracting" | "restarting"
	Downloaded int64  `json:"downloaded"`
	Total      int64  `json:"total"`
	Percent    int    `json:"percent"`
	Message    string `json:"message"`
}

type githubAsset struct {
	Name               string `json:"name"`
	BrowserDownloadURL string `json:"browser_download_url"`
}

type githubRelease struct {
	TagName     string        `json:"tag_name"`
	Name        string        `json:"name"`
	Body        string        `json:"body"`
	HTMLURL     string        `json:"html_url"`
	PublishedAt string        `json:"published_at"`
	Assets      []githubAsset `json:"assets"`
}

// BuildAppInfo returns application metadata and resolved portable paths.
func BuildAppInfo(dataDir string) AppInfo {
	appFolder := ""
	if exePath, err := os.Executable(); err == nil {
		appFolder = filepath.Dir(exePath)
	} else if wd, err := os.Getwd(); err == nil {
		appFolder = wd
	}

	return AppInfo{
		Name:       "MeNote",
		Version:    AppVersion,
		Developer:  "AKZ Team",
		Email:      "aozora@botsec.dev",
		Website:    "https://botsec.dev",
		Telegram:   "https://t.me/AozoraKZ",
		GitHubRepo: GitHubRepoURL,
		License:    "MIT License (Copyright © 2026 AKZ Team)",
		BuiltWith:  "Go + Wails v2 + React + TypeScript",
		AppFolder:  appFolder,
		DataFolder: dataDir,
	}
}

// CompareVersions compares two semver strings (ignoring leading v and pre-release/build metadata).
// Returns -1 if current < latest, 0 if equal, and 1 if current > latest.
func CompareVersions(current, latest string) int {
	a := parseSemverParts(current)
	b := parseSemverParts(latest)
	for i := 0; i < 3; i++ {
		if a[i] < b[i] {
			return -1
		}
		if a[i] > b[i] {
			return 1
		}
	}
	return 0
}

func parseSemverParts(raw string) [3]int {
	var parts [3]int
	cleaned := strings.TrimSpace(raw)
	cleaned = strings.TrimPrefix(strings.TrimPrefix(cleaned, "v"), "V")
	if idx := strings.IndexAny(cleaned, "-+"); idx >= 0 {
		cleaned = cleaned[:idx]
	}
	segs := strings.Split(cleaned, ".")
	for i := 0; i < 3 && i < len(segs); i++ {
		if v, err := strconv.Atoi(strings.TrimSpace(segs[i])); err == nil && v >= 0 {
			parts[i] = v
		}
	}
	return parts
}

func normalizeVersionLabel(v string) string {
	trimmed := strings.TrimSpace(v)
	return strings.TrimPrefix(strings.TrimPrefix(trimmed, "v"), "V")
}

// CheckLatestRelease queries GitHub Releases for aozora-kenzu/MeNote.
func CheckLatestRelease(ctx context.Context, currentVersion string) UpdateCheckResult {
	return checkLatestReleaseFromURL(ctx, LatestReleaseAPI, currentVersion)
}

func checkLatestReleaseFromURL(ctx context.Context, apiURL, currentVersion string) UpdateCheckResult {
	cur := normalizeVersionLabel(currentVersion)
	if cur == "" {
		cur = AppVersion
	}
	res := UpdateCheckResult{
		CurrentVersion: cur,
		ReleaseURL:     GitHubRepoURL + "/releases",
		CheckedAt:      time.Now().UTC().Format(time.RFC3339),
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		res.Status = "error"
		res.Error = err.Error()
		return res
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "MeNote/"+cur)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		res.Status = "error"
		res.Error = err.Error()
		return res
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		res.Status = "no_release"
		return res
	}
	if resp.StatusCode != http.StatusOK {
		res.Status = "error"
		res.Error = fmt.Sprintf("GitHub API returned HTTP %d", resp.StatusCode)
		return res
	}

	var rel githubRelease
	if err := json.NewDecoder(resp.Body).Decode(&rel); err != nil {
		res.Status = "error"
		res.Error = fmt.Sprintf("failed to parse release metadata: %v", err)
		return res
	}

	latest := normalizeVersionLabel(rel.TagName)
	if latest == "" {
		latest = normalizeVersionLabel(rel.Name)
	}
	res.LatestVersion = latest
	if rel.HTMLURL != "" {
		res.ReleaseURL = rel.HTMLURL
	}
	res.ReleaseName = strings.TrimSpace(rel.Name)
	res.ReleaseNotes = strings.TrimSpace(rel.Body)
	res.PublishedAt = rel.PublishedAt
	res.DownloadURL, res.AssetName, res.CanAutoUpdate = selectDownloadAsset(rel.Assets, res.ReleaseURL)

	if latest == "" {
		res.Status = "no_release"
		return res
	}

	if CompareVersions(cur, latest) < 0 {
		res.HasUpdate = true
		res.Status = "update_available"
	} else {
		res.HasUpdate = false
		res.Status = "up_to_date"
	}
	return res
}

func selectDownloadAsset(assets []githubAsset, fallbackURL string) (url, name string, autoUpdatable bool) {
	var zipAsset *githubAsset
	for i := range assets {
		a := &assets[i]
		if a.BrowserDownloadURL == "" {
			continue
		}
		lower := strings.ToLower(a.Name)
		if strings.HasSuffix(lower, ".exe") {
			return a.BrowserDownloadURL, a.Name, true
		}
		if zipAsset == nil && strings.HasSuffix(lower, ".zip") {
			zipAsset = a
		}
	}
	if zipAsset != nil {
		return zipAsset.BrowserDownloadURL, zipAsset.Name, true
	}
	return fallbackURL, "", false
}

// CleanupOldUpdateFiles removes leftover .old and .new artifacts beside exePath.
func CleanupOldUpdateFiles(exePath string) {
	if strings.TrimSpace(exePath) == "" {
		return
	}
	_ = os.Remove(exePath + ".old")
	_ = os.Remove(exePath + ".new")
}

// DownloadAndStageUpdate downloads a release .exe or .zip asset, validates the PE executable,
// and stages it as <targetExePath>.new ready for replacement.
func DownloadAndStageUpdate(
	ctx context.Context,
	downloadURL, assetName, targetExePath string,
	onProgress func(UpdateProgress),
) (string, error) {
	cleanedURL := strings.TrimSpace(downloadURL)
	if !strings.HasPrefix(cleanedURL, "https://") && !strings.HasPrefix(cleanedURL, "http://") {
		return "", errors.New("URL unduhan pembaruan tidak valid")
	}
	if strings.TrimSpace(targetExePath) == "" {
		return "", errors.New("path executable target tidak ditemukan")
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, cleanedURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Accept", "application/octet-stream")
	req.Header.Set("User-Agent", "MeNote/"+AppVersion)

	client := &http.Client{Timeout: 5 * time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("gagal mengunduh pembaruan: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("server mengembalikan HTTP %d saat mengunduh", resp.StatusCode)
	}

	tmpDownload, err := os.CreateTemp("", "menote-dl-*")
	if err != nil {
		return "", err
	}
	tmpPath := tmpDownload.Name()
	defer os.Remove(tmpPath)

	total := resp.ContentLength
	var downloaded int64
	buf := make([]byte, 32*1024)
	lastEmit := time.Time{}

	emit := func(p UpdateProgress) {
		if onProgress != nil {
			onProgress(p)
		}
	}

	emit(UpdateProgress{Phase: "downloading", Downloaded: 0, Total: total, Percent: 0})

	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, wErr := tmpDownload.Write(buf[:n]); wErr != nil {
				_ = tmpDownload.Close()
				return "", wErr
			}
			downloaded += int64(n)
			if time.Since(lastEmit) >= 120*time.Millisecond || readErr == io.EOF {
				pct := 0
				if total > 0 {
					pct = int((downloaded * 100) / total)
					if pct > 100 {
						pct = 100
					}
				}
				emit(UpdateProgress{
					Phase:      "downloading",
					Downloaded: downloaded,
					Total:      total,
					Percent:    pct,
				})
				lastEmit = time.Now()
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			_ = tmpDownload.Close()
			return "", fmt.Errorf("unduhan terputus: %w", readErr)
		}
	}
	if err := tmpDownload.Close(); err != nil {
		return "", err
	}

	stagedPath := targetExePath + ".new"
	_ = os.Remove(stagedPath)

	isZip := strings.HasSuffix(strings.ToLower(assetName), ".zip") ||
		strings.HasSuffix(strings.ToLower(strings.Split(cleanedURL, "?")[0]), ".zip")

	if isZip {
		emit(UpdateProgress{Phase: "extracting", Downloaded: downloaded, Total: total, Percent: 100})
		if err := extractExeFromZip(tmpPath, stagedPath); err != nil {
			_ = os.Remove(stagedPath)
			return "", err
		}
	} else {
		if err := copyStagedFile(tmpPath, stagedPath); err != nil {
			_ = os.Remove(stagedPath)
			return "", err
		}
	}

	if err := validatePEExecutable(stagedPath); err != nil {
		_ = os.Remove(stagedPath)
		return "", err
	}

	return stagedPath, nil
}

func extractExeFromZip(zipPath, dstExePath string) error {
	zr, err := zip.OpenReader(zipPath)
	if err != nil {
		return fmt.Errorf("file arsip pembaruan tidak valid: %w", err)
	}
	defer zr.Close()

	var targetFile *zip.File
	for _, f := range zr.File {
		if f.FileInfo().IsDir() {
			continue
		}
		base := strings.ToLower(filepath.Base(f.Name))
		if base == "menote.exe" {
			targetFile = f
			break
		}
		if targetFile == nil && strings.HasSuffix(base, ".exe") {
			targetFile = f
		}
	}
	if targetFile == nil {
		return errors.New("file .exe tidak ditemukan di dalam arsip pembaruan")
	}

	rc, err := targetFile.Open()
	if err != nil {
		return err
	}
	defer rc.Close()

	out, err := os.Create(dstExePath)
	if err != nil {
		return err
	}
	defer out.Close()

	if _, err := io.Copy(out, rc); err != nil {
		return err
	}
	return out.Sync()
}

func copyStagedFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()

	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Sync()
}

func validatePEExecutable(path string) error {
	fi, err := os.Stat(path)
	if err != nil {
		return err
	}
	if fi.Size() < 2 {
		return errors.New("file pembaruan kosong atau korup")
	}
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()

	var magic [2]byte
	if _, err := io.ReadFull(f, magic[:]); err != nil {
		return err
	}
	if magic[0] != 'M' || magic[1] != 'Z' {
		return errors.New("file pembaruan bukan executable Windows (.exe) yang valid")
	}
	return nil
}
