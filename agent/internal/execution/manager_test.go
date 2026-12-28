//go:build linux

package execution

import (
	"strings"
	"testing"
)

func TestBuildCommand(t *testing.T) {
	tests := []struct {
		name      string
		runtime   string
		entryPath string
		command   string
		wantErr   bool
	}{
		{
			name:      "Node JavaScript",
			runtime:   "node",
			entryPath: "src/index.js",
			command:   "node",
		},
		{
			name:      "Node module",
			runtime:   "node",
			entryPath: "index.mjs",
			command:   "node",
		},
		{
			name:      "Python file",
			runtime:   "python",
			entryPath: "src/main.py",
			command:   "python3",
		},
		{
			name:      "Python root file",
			runtime:   "python",
			entryPath: "main.py",
			command:   "python3",
		},
		{
			name:      "Python wrong extension",
			runtime:   "python",
			entryPath: "main.js",
			wantErr:   true,
		},
		{
			name:      "Node wrong extension",
			runtime:   "node",
			entryPath: "main.py",
			wantErr:   true,
		},
		{
			name:      "Absolute path",
			runtime:   "python",
			entryPath: "/etc/passwd",
			wantErr:   true,
		},
		{
			name:      "Path traversal",
			runtime:   "python",
			entryPath: "../../etc/passwd.py",
			wantErr:   true,
		},
		{
			name:      "Backslash path",
			runtime:   "python",
			entryPath: `src\main.py`,
			wantErr:   true,
		},
		{
			name:      "Empty path",
			runtime:   "python",
			entryPath: "",
			wantErr:   true,
		},
		{
			name:      "Unsupported runtime",
			runtime:   "java",
			entryPath: "Main.java",
			wantErr:   true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			command, args, err := buildCommand(
				tt.runtime,
				tt.entryPath,
			)

			if tt.wantErr {
				if err == nil {
					t.Fatal("expected error, got nil")
				}
				return
			}

			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}

			if command != tt.command {
				t.Errorf(
					"expected command %q, got %q",
					tt.command,
					command,
				)
			}

			if len(args) != 1 || args[0] != tt.entryPath {
				t.Errorf("unexpected args: %v", args)
			}
		})
	}
}

func TestBuildCommandPathLength(t *testing.T) {
	_, _, err := buildCommand(
		"python",
		strings.Repeat("a", maxEntryPathLength+1),
	)

	if err == nil {
		t.Fatal("expected error for oversized entry path")
	}
}
