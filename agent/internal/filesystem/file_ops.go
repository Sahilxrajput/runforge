package filesystem

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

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
