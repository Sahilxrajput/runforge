package filesystem

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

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
