package filesystem

import (
	"errors"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"strings"
)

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
