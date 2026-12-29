//go:build linux

package execution

import (
	"errors"
	"fmt"
	"path/filepath"
	"strings"
)

func buildCommand(runtime, entryPath string) (string, []string, error) {
	if len(entryPath) == 0 || len(entryPath) > maxEntryPathLength {
		return "", nil, errors.New("invalid entry path")
	}

	// Normalize and validate the entry path.
	entryPath = filepath.ToSlash(entryPath)

	if strings.HasPrefix(entryPath, "/") ||
		strings.Contains(entryPath, "\\") ||
		filepath.IsAbs(entryPath) {
		return "", nil, errors.New("entry path must be relative to workspace")
	}

	clean := filepath.ToSlash(filepath.Clean(entryPath))

	if clean == "." ||
		clean == ".." ||
		strings.HasPrefix(clean, "../") {
		return "", nil, errors.New("entry path escapes workspace")
	}

	switch runtime {
	case "node":
		if !strings.HasSuffix(clean, ".js") &&
			!strings.HasSuffix(clean, ".mjs") &&
			!strings.HasSuffix(clean, ".cjs") {
			return "", nil, errors.New("Node execution requires a JavaScript entry file")
		}

		return "node", []string{clean}, nil

	case "python":
		if !strings.HasSuffix(clean, ".py") {
			return "", nil, errors.New("Python execution requires a .py entry file")
		}

		return "python3", []string{clean}, nil

	case "java":
		if !strings.HasSuffix(clean, ".java") {
			return "", nil, errors.New("Java execution requires a .java entry file")
		}

		script := `
set -eu

BUILD_DIR="$(mktemp -d /workspace/.runforge-java-XXXXXX)"
trap 'rm -rf "$BUILD_DIR"' EXIT

SOURCE="$1"
CLASS_NAME="${SOURCE##*/}"
CLASS_NAME="${CLASS_NAME%.java}"

javac -encoding UTF-8 -d "$BUILD_DIR" "$SOURCE"
java -cp "$BUILD_DIR" "$CLASS_NAME"
`

		return "sh", []string{"-c", script, "runforge", clean}, nil

	case "cpp":
		if !strings.HasSuffix(clean, ".cpp") &&
			!strings.HasSuffix(clean, ".cc") &&
			!strings.HasSuffix(clean, ".cxx") {
			return "", nil, errors.New("C++ execution requires a C++ source file")
		}

		script := `
set -eu

BUILD_DIR="$(mktemp -d /workspace/.runforge-cpp-XXXXXX)"
trap 'rm -rf "$BUILD_DIR"' EXIT

SOURCE="$1"

g++ -std=c++20 -O2 -pipe "$SOURCE" -o "$BUILD_DIR/program"
"$BUILD_DIR/program"
`

		return "sh", []string{"-c", script, "runforge", clean}, nil

	default:
		return "", nil, fmt.Errorf("unsupported execution runtime: %s", runtime)
	}
}
