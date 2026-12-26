package files

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"strings"
)

const (
	MaxFileSize = 2 * 1024 * 1024
	MaxEntries  = 1000
)

type Entry struct {
	Name  string `json:"name"`
	IsDir bool   `json:"isDir"`
	Size  int64  `json:"size"`
}

type SyncEntry struct {
	Path        string
	IsDirectory bool
}

type Service struct {
	root *os.Root
}

func NewService(workspacePath string) (*Service, error) {
	absolutePath, err := filepath.Abs(workspacePath)
	if err != nil {
		return nil, fmt.Errorf("resolve workspace: %w", err)
	}

	if err := os.MkdirAll(absolutePath, 0755); err != nil {
		return nil, fmt.Errorf("create workspace: %w", err)
	}

	root, err := os.OpenRoot(absolutePath)
	if err != nil {
		return nil, fmt.Errorf("open workspace root: %w", err)
	}

	return &Service{root: root}, nil
}

func (s *Service) Close() error {
	return s.root.Close()
}

// cleanPath validates a workspace-relative path.
// Forward slashes are used by the Agent protocol on every OS.
func cleanPath(value string) (string, error) {
	if strings.TrimSpace(value) == "" {
		return "", errors.New("path is required")
	}

	if strings.ContainsRune(value, 0) {
		return "", errors.New("invalid path")
	}

	if strings.Contains(value, "\\") {
		return "", errors.New("backslashes are not allowed")
	}

	if strings.HasPrefix(value, "/") {
		return "", errors.New("absolute paths are not allowed")
	}

	if len(value) >= 2 &&
		((value[0] >= 'a' && value[0] <= 'z') ||
			(value[0] >= 'A' && value[0] <= 'Z')) &&
		value[1] == ':' {
		return "", errors.New("absolute paths are not allowed")
	}

	for _, component := range strings.Split(value, "/") {
		if component == "." || component == ".." {
			return "", errors.New("path traversal is not allowed")
		}
	}

	cleaned := path.Clean(value)

	if cleaned == "." {
		return ".", nil
	}

	if cleaned == ".." || strings.HasPrefix(cleaned, "../") {
		return "", errors.New("path traversal is not allowed")
	}

	return filepath.FromSlash(cleaned), nil
}

// checkPath rejects symlinks in every existing component.
// Missing components are allowed only when allowMissing is true.
func (s *Service) checkPath(name string, allowMissing bool) error {
	if name == "." {
		return nil
	}

	parts := strings.Split(filepath.ToSlash(name), "/")
	current := ""

	for i, part := range parts {
		if current == "" {
			current = part
		} else {
			current = filepath.Join(current, part)
		}

		info, err := s.root.Lstat(current)

		if err != nil {
			if errors.Is(err, os.ErrNotExist) && allowMissing {
				continue
			}

			return fmt.Errorf("inspect path: %w", err)
		}

		if info.Mode()&os.ModeSymlink != 0 {
			return errors.New("symbolic links are not allowed")
		}

		if i < len(parts)-1 && !info.IsDir() {
			return errors.New("parent path is not a directory")
		}
	}

	return nil
}

func (s *Service) Read(name string) (string, error) {
	cleaned, err := cleanPath(name)
	if err != nil {
		return "", err
	}

	if cleaned == "." {
		return "", errors.New("cannot read workspace root")
	}

	if err := s.checkPath(cleaned, false); err != nil {
		return "", err
	}

	file, err := s.root.Open(cleaned)
	if err != nil {
		return "", fmt.Errorf("open file: %w", err)
	}
	defer file.Close()

	info, err := file.Stat()
	if err != nil {
		return "", err
	}

	if !info.Mode().IsRegular() {
		return "", errors.New("path is not a regular file")
	}

	if info.Size() > MaxFileSize {
		return "", errors.New("file exceeds maximum allowed size")
	}

	content, err := io.ReadAll(io.LimitReader(file, MaxFileSize+1))
	if err != nil {
		return "", fmt.Errorf("read file: %w", err)
	}

	if len(content) > MaxFileSize {
		return "", errors.New("file exceeds maximum allowed size")
	}

	return string(content), nil
}

func (s *Service) Write(name, content string, createOnly bool) error {
	cleaned, err := cleanPath(name)
	if err != nil {
		return err
	}

	if cleaned == "." {
		return errors.New("cannot write to workspace root")
	}

	if len(content) > MaxFileSize {
		return errors.New("file exceeds maximum allowed size")
	}

	if err := s.checkPath(cleaned, true); err != nil {
		return err
	}

	if createOnly {
		file, err := s.root.OpenFile(
			cleaned,
			os.O_WRONLY|os.O_CREATE|os.O_EXCL,
			0644,
		)
		if err != nil {
			return fmt.Errorf("create file: %w", err)
		}

		_, writeErr := file.WriteString(content)
		closeErr := file.Close()

		if writeErr != nil {
			_ = s.root.Remove(cleaned)
			return fmt.Errorf("write file: %w", writeErr)
		}

		if closeErr != nil {
			_ = s.root.Remove(cleaned)
			return fmt.Errorf("close file: %w", closeErr)
		}

		return nil
	}

	// Existing files are replaced atomically using a temporary file.
	tempName, err := s.createTempFile(cleaned, content)
	if err != nil {
		return err
	}

	defer s.root.Remove(tempName)

	// Recheck the target before replacement.
	if err := s.checkPath(cleaned, true); err != nil {
		return err
	}

	if err := s.root.Rename(tempName, cleaned); err != nil {
		return fmt.Errorf("replace file: %w", err)
	}

	return nil
}

func (s *Service) createTempFile(target, content string) (string, error) {
	parent := filepath.Dir(target)

	if parent == "." {
		parent = ""
	}

	for attempt := 0; attempt < 5; attempt++ {
		randomBytes := make([]byte, 12)

		if _, err := rand.Read(randomBytes); err != nil {
			return "", fmt.Errorf("generate temporary filename: %w", err)
		}

		tempName := ".runforge-" + hex.EncodeToString(randomBytes) + ".tmp"

		if parent != "" {
			tempName = filepath.Join(parent, tempName)
		}

		file, err := s.root.OpenFile(
			tempName,
			os.O_WRONLY|os.O_CREATE|os.O_EXCL,
			0644,
		)

		if errors.Is(err, os.ErrExist) {
			continue
		}

		if err != nil {
			return "", fmt.Errorf("create temporary file: %w", err)
		}

		_, writeErr := file.WriteString(content)
		closeErr := file.Close()

		if writeErr != nil {
			_ = s.root.Remove(tempName)
			return "", fmt.Errorf("write temporary file: %w", writeErr)
		}

		if closeErr != nil {
			_ = s.root.Remove(tempName)
			return "", fmt.Errorf("close temporary file: %w", closeErr)
		}

		return tempName, nil
	}

	return "", errors.New("could not create temporary file")
}

// Delete removes files or directories recursively.
// The workspace root itself can never be deleted.
func (s *Service) Delete(name string) error {
	cleaned, err := cleanPath(name)
	if err != nil {
		return err
	}

	if cleaned == "." {
		return errors.New("cannot delete workspace root")
	}

	if err := s.checkPath(cleaned, false); err != nil {
		return err
	}

	if err := s.root.RemoveAll(cleaned); err != nil {
		return fmt.Errorf("delete path: %w", err)
	}

	return nil
}

func (s *Service) List(name string) ([]Entry, error) {
	cleaned, err := cleanPath(name)
	if err != nil {
		return nil, err
	}

	if err := s.checkPath(cleaned, false); err != nil {
		return nil, err
	}

	directory, err := s.root.Open(cleaned)
	if err != nil {
		return nil, fmt.Errorf("open directory: %w", err)
	}
	defer directory.Close()

	info, err := directory.Stat()
	if err != nil {
		return nil, err
	}

	if !info.IsDir() {
		return nil, errors.New("path is not a directory")
	}

	entries, err := directory.ReadDir(MaxEntries + 1)
	if err != nil {
		return nil, fmt.Errorf("read directory: %w", err)
	}

	if len(entries) > MaxEntries {
		return nil, errors.New("directory contains too many entries")
	}

	result := make([]Entry, 0, len(entries))

	for _, entry := range entries {
		entryPath := filepath.Join(cleaned, entry.Name())

		if err := s.checkPath(entryPath, false); err != nil {
			continue
		}

		info, err := s.root.Lstat(entryPath)
		if err != nil {
			continue
		}

		result = append(result, Entry{
			Name:  entry.Name(),
			IsDir: info.IsDir(),
			Size:  info.Size(),
		})
	}

	return result, nil
}

func (s *Service) Mkdir(name string) error {
	cleaned, err := cleanPath(name)
	if err != nil {
		return err
	}

	if cleaned == "." {
		return nil
	}

	if err := s.checkPath(cleaned, true); err != nil {
		return err
	}

	if err := s.root.MkdirAll(cleaned, 0755); err != nil {
		return fmt.Errorf("create directory: %w", err)
	}

	return nil
}

// Move renames a file or directory inside the workspace.
func (s *Service) Move(source, destination string) error {
	oldPath, err := cleanPath(source)
	if err != nil {
		return fmt.Errorf("invalid source path: %w", err)
	}

	newPath, err := cleanPath(destination)
	if err != nil {
		return fmt.Errorf("invalid destination path: %w", err)
	}

	if oldPath == "." || newPath == "." {
		return errors.New("cannot move workspace root")
	}

	if oldPath == newPath {
		return errors.New("source and destination are identical")
	}

	oldSlash := filepath.ToSlash(oldPath)
	newSlash := filepath.ToSlash(newPath)

	if strings.HasPrefix(newSlash, oldSlash+"/") {
		return errors.New("cannot move a directory into itself")
	}

	if err := s.checkPath(oldPath, false); err != nil {
		return fmt.Errorf("invalid source: %w", err)
	}

	if err := s.checkPath(newPath, true); err != nil {
		return fmt.Errorf("invalid destination: %w", err)
	}

	// Destination must not already exist.
	_, err = s.root.Lstat(newPath)
	if err == nil {
		return errors.New("destination already exists")
	}

	if !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("inspect destination: %w", err)
	}

	if err := s.root.Rename(oldPath, newPath); err != nil {
		return fmt.Errorf("move path: %w", err)
	}

	return nil
}

// Sync reconciles the workspace filesystem with the PostgreSQL manifest.
//
// Expected files and directories are preserved.
// Entries absent from the manifest are removed.
// Symlinks and special files are never followed.
func (s *Service) Sync(entries []SyncEntry) error {
	if len(entries) > MaxEntries {
		return fmt.Errorf("workspace exceeds maximum entry count of %d", MaxEntries)
	}

	expected := make(map[string]SyncEntry, len(entries))

	// Validate and normalize every manifest path first.
	for _, entry := range entries {
		cleaned, err := cleanPath(entry.Path)
		if err != nil {
			return fmt.Errorf("invalid manifest path %q: %w", entry.Path, err)
		}

		normalized := filepath.ToSlash(cleaned)

		if _, exists := expected[normalized]; exists {
			return fmt.Errorf("duplicate manifest path: %s", normalized)
		}

		expected[normalized] = SyncEntry{
			Path:        normalized,
			IsDirectory: entry.IsDirectory,
		}
	}

	// Every nested entry must have its parent directory in the manifest.
	for _, entry := range expected {
		parent := path.Dir(entry.Path)

		if parent == "." {
			continue
		}

		parentEntry, exists := expected[parent]
		if !exists || !parentEntry.IsDirectory {
			return fmt.Errorf(
				"missing or invalid parent directory %q for %q",
				parent,
				entry.Path,
			)
		}
	}

	seen := make(map[string]struct{}, len(expected))
	visited := 0

	var walk func(string) error

	walk = func(directory string) error {
		dir, err := s.root.Open(directory)
		if err != nil {
			return fmt.Errorf("open directory %q: %w", directory, err)
		}

		children, readErr := dir.ReadDir(-1)
		closeErr := dir.Close()

		if readErr != nil {
			return fmt.Errorf("read directory %q: %w", directory, readErr)
		}

		if closeErr != nil {
			return fmt.Errorf("close directory %q: %w", directory, closeErr)
		}

		for _, child := range children {
			visited++

			if visited > MaxEntries {
				return fmt.Errorf(
					"workspace exceeds maximum entry count of %d",
					MaxEntries,
				)
			}

			relativePath := child.Name()
			if directory != "." {
				relativePath = filepath.Join(directory, child.Name())
			}

			manifestPath := filepath.ToSlash(relativePath)
			expectedEntry, exists := expected[manifestPath]

			// Remove entries that do not exist in PostgreSQL.
			// RemoveAll does not follow a symlink outside the workspace.
			if !exists {
				if err := s.root.RemoveAll(relativePath); err != nil {
					return fmt.Errorf(
						"remove stale entry %q: %w",
						manifestPath,
						err,
					)
				}

				continue
			}

			info, err := s.root.Lstat(relativePath)
			if err != nil {
				return fmt.Errorf(
					"inspect workspace entry %q: %w",
					manifestPath,
					err,
				)
			}

			mode := info.Mode()

			// Never preserve or follow symlinks from the workspace.
			if mode&os.ModeSymlink != 0 {
				return fmt.Errorf(
					"symlink is not allowed in workspace: %s",
					manifestPath,
				)
			}

			isDirectory := mode.IsDir()

			if !isDirectory && !mode.IsRegular() {
				return fmt.Errorf(
					"unsupported file type in workspace: %s",
					manifestPath,
				)
			}

			if isDirectory != expectedEntry.IsDirectory {
				return fmt.Errorf(
					"file type mismatch for %q: expected directory=%t, actual directory=%t",
					manifestPath,
					expectedEntry.IsDirectory,
					isDirectory,
				)
			}

			seen[manifestPath] = struct{}{}

			if isDirectory {
				if err := walk(relativePath); err != nil {
					return err
				}
			}
		}

		return nil
	}

	if err := walk("."); err != nil {
		return err
	}

	// Every expected path should have been created before reconciliation.
	for manifestPath := range expected {
		if _, exists := seen[manifestPath]; !exists {
			return fmt.Errorf(
				"expected workspace entry was not found: %s",
				manifestPath,
			)
		}
	}

	return nil
}
