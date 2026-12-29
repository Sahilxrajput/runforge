package filesystem

import (
	"fmt"
	"os"
	"path"
	"path/filepath"
)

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
