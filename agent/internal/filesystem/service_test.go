package filesystem

import (
	"os"
	"path/filepath"
	"testing"
)

func newTestFileService(t *testing.T) (*Service, string) {
	t.Helper()

	root := t.TempDir()

	service, err := NewService(root)
	if err != nil {
		t.Fatalf("NewService() error = %v", err)
	}

	t.Cleanup(func() {
		if err := service.Close(); err != nil {
			t.Errorf("Close() error = %v", err)
		}
	})

	return service, root
}

func assertExists(t *testing.T, path string) {
	t.Helper()

	if _, err := os.Stat(path); err != nil {
		t.Fatalf("expected %q to exist: %v", path, err)
	}
}

func assertNotExists(t *testing.T, path string) {
	t.Helper()

	if _, err := os.Lstat(path); !os.IsNotExist(err) {
		t.Fatalf("expected %q not to exist, got error: %v", path, err)
	}
}

func TestSyncKeepsExpectedEntriesAndRemovesStaleEntries(t *testing.T) {
	service, root := newTestFileService(t)

	if err := service.Mkdir("src"); err != nil {
		t.Fatal(err)
	}

	if err := service.Write("src/main.js", "console.log('hello')", true); err != nil {
		t.Fatal(err)
	}

	if err := service.Write("stale.txt", "old content", true); err != nil {
		t.Fatal(err)
	}

	if err := service.Mkdir("stale-dir"); err != nil {
		t.Fatal(err)
	}

	if err := service.Write("stale-dir/old.txt", "old content", true); err != nil {
		t.Fatal(err)
	}

	entries := []SyncEntry{
		{Path: "src", IsDirectory: true},
		{Path: "src/main.js", IsDirectory: false},
	}

	if err := service.Sync(entries); err != nil {
		t.Fatalf("Sync() error = %v", err)
	}

	content, err := service.Read("src/main.js")
	if err != nil {
		t.Fatalf("Read() error = %v", err)
	}

	if content != "console.log('hello')" {
		t.Fatalf("unexpected file content: %q", content)
	}

	assertExists(t, filepath.Join(root, "src"))
	assertNotExists(t, filepath.Join(root, "stale.txt"))
	assertNotExists(t, filepath.Join(root, "stale-dir"))
}

func TestSyncRejectsMissingParentDirectory(t *testing.T) {
	service, _ := newTestFileService(t)

	err := service.Sync([]SyncEntry{
		{Path: "src/main.js", IsDirectory: false},
	})

	if err == nil {
		t.Fatal("expected error for missing parent directory")
	}
}

func TestSyncRejectsDuplicatePaths(t *testing.T) {
	service, _ := newTestFileService(t)

	err := service.Sync([]SyncEntry{
		{Path: "src", IsDirectory: true},
		{Path: "src", IsDirectory: true},
	})

	if err == nil {
		t.Fatal("expected error for duplicate paths")
	}
}

func TestSyncRejectsPathTraversal(t *testing.T) {
	service, _ := newTestFileService(t)

	err := service.Sync([]SyncEntry{
		{Path: "../outside.txt", IsDirectory: false},
	})

	if err == nil {
		t.Fatal("expected error for path traversal")
	}
}

func TestSyncRejectsFileDirectoryTypeMismatch(t *testing.T) {
	service, _ := newTestFileService(t)

	if err := service.Write("src", "this is a file", true); err != nil {
		t.Fatal(err)
	}

	err := service.Sync([]SyncEntry{
		{Path: "src", IsDirectory: true},
	})

	if err == nil {
		t.Fatal("expected error for file/directory type mismatch")
	}
}

func TestSyncRejectsSymlinks(t *testing.T) {
	service, root := newTestFileService(t)

	// Keep the symlink target outside the workspace.
	outsideDir := t.TempDir()
	target := filepath.Join(outsideDir, "target.txt")

	if err := os.WriteFile(target, []byte("outside"), 0600); err != nil {
		t.Fatal(err)
	}

	link := filepath.Join(root, "link.txt")

	if err := os.Symlink(target, link); err != nil {
		t.Skipf("symlink creation is unavailable on this system: %v", err)
	}

	err := service.Sync([]SyncEntry{
		{Path: "link.txt", IsDirectory: false},
	})

	if err == nil {
		t.Fatal("expected error for symlink")
	}

	// Make sure the target outside the workspace was not modified.
	content, err := os.ReadFile(target)
	if err != nil {
		t.Fatalf("failed to read symlink target: %v", err)
	}

	if string(content) != "outside" {
		t.Fatalf("symlink target was unexpectedly modified: %q", content)
	}
}

func TestSyncRejectsTooManyEntries(t *testing.T) {
	service, _ := newTestFileService(t)

	entries := make([]SyncEntry, MaxEntries+1)

	for i := range entries {
		entries[i] = SyncEntry{
			Path:        filepath.Join("files", string(rune('a'+i%26))),
			IsDirectory: false,
		}
	}

	err := service.Sync(entries)

	if err == nil {
		t.Fatal("expected error when manifest exceeds MaxEntries")
	}
}
