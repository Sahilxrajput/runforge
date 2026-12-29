package filesystem

import (
	"fmt"
	"os"
	"path/filepath"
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
