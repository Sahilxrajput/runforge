//go:build linux

package terminal

import (
	"strings"
	"testing"
	"time"
)

func newTestManager(t *testing.T) (*Manager, <-chan Event) {
	t.Helper()

	events := make(chan Event, 128)
	manager := NewManager(t.TempDir(), func(event Event) error {
		events <- event
		return nil
	})

	t.Cleanup(manager.StopAll)

	return manager, events
}

func waitForEvent(
	t *testing.T,
	events <-chan Event,
	eventType string,
	terminalID string,
	timeout time.Duration,
) Event {
	t.Helper()

	timer := time.NewTimer(timeout)
	defer timer.Stop()

	for {
		select {
		case event := <-events:
			if event.Type == eventType && event.TerminalID == terminalID {
				return event
			}
		case <-timer.C:
			t.Fatalf(
				"timed out waiting for %s event for terminal %s",
				eventType,
				terminalID,
			)
		}
	}
}

func TestStartValidation(t *testing.T) {
	manager, _ := newTestManager(t)

	tests := []struct {
		name string
		id   string
		cols uint16
		rows uint16
	}{
		{"empty ID", "", 80, 24},
		{"whitespace ID", "   ", 80, 24},
		{"long ID", strings.Repeat("a", 129), 80, 24},
		{"zero columns", "terminal-1", 0, 24},
		{"zero rows", "terminal-1", 80, 0},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := manager.Start(tt.id, tt.cols, tt.rows)
			if err == nil {
				t.Fatal("expected validation error")
			}
		})
	}
}

func TestStartDuplicateTerminal(t *testing.T) {
	manager, _ := newTestManager(t)

	if err := manager.Start("terminal-1", 80, 24); err != nil {
		t.Fatalf("first Start() failed: %v", err)
	}

	err := manager.Start("terminal-1", 80, 24)
	if err != ErrTerminalExists {
		t.Fatalf("expected ErrTerminalExists, got %v", err)
	}
}

func TestMaximumTerminals(t *testing.T) {
	manager, _ := newTestManager(t)

	for i := 0; i < maxTerminals; i++ {
		id := "terminal-" + string(rune('1'+i))

		if err := manager.Start(id, 80, 24); err != nil {
			t.Fatalf("Start(%s) failed: %v", id, err)
		}
	}

	err := manager.Start("terminal-extra", 80, 24)
	if err != ErrTooManyTerminals {
		t.Fatalf("expected ErrTooManyTerminals, got %v", err)
	}
}

func TestTerminalInputAndOutput(t *testing.T) {
	manager, events := newTestManager(t)

	const terminalID = "terminal-io"

	if err := manager.Start(terminalID, 80, 24); err != nil {
		t.Fatalf("Start() failed: %v", err)
	}

	input := "printf 'RUNFORGE_TEST_MARKER\\n'\n"

	if err := manager.Input(terminalID, input); err != nil {
		t.Fatalf("Input() failed: %v", err)
	}

	found := false
	deadline := time.After(5 * time.Second)

	for !found {
		select {
		case event := <-events:
			if event.Type == "terminal.output" &&
				event.TerminalID == terminalID &&
				strings.Contains(event.Data, "RUNFORGE_TEST_MARKER") {
				found = true
			}
		case <-deadline:
			t.Fatal("did not receive expected terminal output")
		}
	}
}

func TestTerminalResize(t *testing.T) {
	manager, _ := newTestManager(t)

	const terminalID = "terminal-resize"

	if err := manager.Start(terminalID, 80, 24); err != nil {
		t.Fatalf("Start() failed: %v", err)
	}

	if err := manager.Resize(terminalID, 120, 40); err != nil {
		t.Fatalf("Resize() failed: %v", err)
	}

	if err := manager.Resize(terminalID, 0, 40); err == nil {
		t.Fatal("expected error for zero columns")
	}
}

func TestTerminalStop(t *testing.T) {
	manager, events := newTestManager(t)

	const terminalID = "terminal-stop"

	if err := manager.Start(terminalID, 80, 24); err != nil {
		t.Fatalf("Start() failed: %v", err)
	}

	if err := manager.Stop(terminalID); err != nil {
		t.Fatalf("Stop() failed: %v", err)
	}

	waitForEvent(t, events, "terminal.exit", terminalID, 5*time.Second)

	if err := manager.Input(terminalID, "test\n"); err != ErrTerminalNotFound {
		t.Fatalf("expected ErrTerminalNotFound after stop, got %v", err)
	}
}

func TestUnknownTerminal(t *testing.T) {
	manager, _ := newTestManager(t)

	if err := manager.Input("missing", "test"); err != ErrTerminalNotFound {
		t.Fatalf("Input(): expected ErrTerminalNotFound, got %v", err)
	}

	if err := manager.Resize("missing", 80, 24); err != ErrTerminalNotFound {
		t.Fatalf("Resize(): expected ErrTerminalNotFound, got %v", err)
	}

	if err := manager.Stop("missing"); err != ErrTerminalNotFound {
		t.Fatalf("Stop(): expected ErrTerminalNotFound, got %v", err)
	}
}
