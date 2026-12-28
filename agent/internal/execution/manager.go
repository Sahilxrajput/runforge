//go:build linux

package execution

import (
	"errors"
	"fmt"
	"io"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	maxExecutions      = 2
	maxInputSize       = 64 * 1024
	maxOutputSize      = 1 * 1024 * 1024
	executionTimeout   = 30 * time.Second
	killGracePeriod    = 1 * time.Second
	maxEntryPathLength = 256
)

var (
	ErrExecutionExists        = errors.New("execution already exists")
	ErrExecutionLimit         = errors.New("maximum concurrent executions reached")
	ErrExecutionNotFound      = errors.New("execution not found")
	ErrExecutionInputTooLarge = errors.New("execution input exceeds maximum size")
)

type Event struct {
	Type        string
	ExecutionID string
	Stream      string
	Data        string
	ExitCode    int
	Status      string
	DurationMs  int64
	Error       string
}

type Session struct {
	id         string
	cmd        *exec.Cmd
	stdin      io.WriteCloser
	stdinMu    sync.Mutex
	cancel     chan struct{}
	cancelOnce sync.Once
	startedAt  time.Time
	mu         sync.Mutex
	outputSize int
	readers    sync.WaitGroup
}

type Manager struct {
	mu        sync.Mutex
	sessions  map[string]*Session
	workspace string
	emit      func(Event) error
}

func NewManager(workspace string, emit func(Event) error) *Manager {
	return &Manager{
		sessions:  make(map[string]*Session),
		workspace: workspace,
		emit:      emit,
	}
}

func (m *Manager) Start(id, runtime, entryPath string) error {
	id = strings.TrimSpace(id)
	if id == "" || len(id) > 128 {
		return errors.New("invalid execution ID")
	}

	command, args, err := buildCommand(runtime, entryPath)
	if err != nil {
		return err
	}

	m.mu.Lock()
	if _, exists := m.sessions[id]; exists {
		m.mu.Unlock()
		return ErrExecutionExists
	}
	if len(m.sessions) >= maxExecutions {
		m.mu.Unlock()
		return ErrExecutionLimit
	}

	session := &Session{
		id:        id,
		cancel:    make(chan struct{}),
		startedAt: time.Now(),
	}
	m.sessions[id] = session
	m.mu.Unlock()

	cmd := exec.Command(command, args...)
	cmd.Dir = m.workspace
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}

	stdin, err := cmd.StdinPipe()
	if err != nil {
		m.remove(id)
		return fmt.Errorf("create stdin pipe: %w", err)
	}

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		m.remove(id)
		return fmt.Errorf("create stdout pipe: %w", err)
	}

	stderr, err := cmd.StderrPipe()
	if err != nil {
		m.remove(id)
		return fmt.Errorf("create stderr pipe: %w", err)
	}

	if err := cmd.Start(); err != nil {
		m.remove(id)
		return fmt.Errorf("start execution: %w", err)
	}

	session.mu.Lock()
	session.cmd = cmd
	session.stdin = stdin
	session.mu.Unlock()

	fmt.Println("[Execution] stdin pipe created:", id)

	session.readers.Add(2)

	go m.readStream(session, stdout, "stdout")
	go m.readStream(session, stderr, "stderr")
	go m.wait(session)

	return nil
}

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

func (m *Manager) readStream(
	session *Session,
	// reader interface{ Read([]byte) (int, error) },
	reader io.Reader,
	stream string,
) {
	defer session.readers.Done()
	buffer := make([]byte, 8*1024)
	for {
		n, err := reader.Read(buffer)
		if n > 0 {
			session.mu.Lock()

			remaining := maxOutputSize - session.outputSize
			if remaining <= 0 {
				session.mu.Unlock()
				m.cancelSession(session)
				return
			}

			chunk := buffer[:n]
			if len(chunk) > remaining {
				chunk = chunk[:remaining]
			}
			session.outputSize += len(chunk)
			truncated := len(chunk) < n

			session.mu.Unlock()

			if emitErr := m.emit(Event{
				Type:        "execution.output",
				ExecutionID: session.id,
				Stream:      stream,
				Data:        string(chunk),
			}); emitErr != nil {
				m.cancelSession(session)
				return
			}

			if truncated {
				_ = m.emit(Event{
					Type:        "execution.output",
					ExecutionID: session.id,
					Stream:      "stderr",
					Data:        "\n[RunForge] Output limit reached. Stopping execution.\n",
				})
				m.cancelSession(session)
				return
			}
		}

		if err != nil {
			return
		}
	}
}

func (m *Manager) Input(id, data string) error {
	fmt.Println("[Execution] input received:", id)
	if len(data) > maxInputSize {
		return ErrExecutionInputTooLarge
	}

	m.mu.Lock()
	session, exists := m.sessions[id]
	m.mu.Unlock()

	if !exists {
		return ErrExecutionNotFound
	}

	session.stdinMu.Lock()
	defer session.stdinMu.Unlock()

	session.mu.Lock()
	stdin := session.stdin
	session.mu.Unlock()

	if stdin == nil {
		return errors.New("execution stdin is unavailable")
	}

	if _, err := io.WriteString(stdin, data); err != nil {
		return fmt.Errorf("write execution stdin: %w", err)
	}

	return nil
}

func (m *Manager) wait(session *Session) {
	fmt.Println("[Execution] wait started:", session.id)
	session.mu.Lock()
	cmd := session.cmd
	session.mu.Unlock()

	if cmd == nil {
		m.remove(session.id)
		return
	}

	done := make(chan error, 1)
	go func() {
		session.readers.Wait()
		done <- cmd.Wait()
	}()

	var waitErr error
	timedOut := false
	cancelled := false

	timer := time.NewTimer(executionTimeout)
	defer timer.Stop()

	select {
	case waitErr = <-done:
	case <-session.cancel:
		cancelled = true
		waitErr = m.terminate(cmd, done)
	case <-timer.C:
		timedOut = true
		waitErr = m.terminate(cmd, done)
	}

	session.stdinMu.Lock()

	session.mu.Lock()
	stdin := session.stdin
	session.stdin = nil
	session.mu.Unlock()

	if stdin != nil {
		fmt.Println("[Execution] closing stdin:", session.id)
		_ = stdin.Close()
	}

	session.stdinMu.Unlock()

	exitCode := 0
	status := "COMPLETED"

	if timedOut {
		status = "TIMED_OUT"
		exitCode = -1
	} else if cancelled {
		status = "CANCELLED"
		exitCode = -1
	} else if waitErr != nil {
		status = "FAILED"
		exitCode = -1
		var exitErr *exec.ExitError
		if errors.As(waitErr, &exitErr) {
			exitCode = exitErr.ExitCode()
		}
	}

	m.remove(session.id)

	_ = m.emit(Event{
		Type:        "execution.completed",
		ExecutionID: session.id,
		ExitCode:    exitCode,
		Status:      status,
		DurationMs:  time.Since(session.startedAt).Milliseconds(),
	})
}

func (m *Manager) terminate(cmd *exec.Cmd, done <-chan error) error {
	if cmd.Process == nil {
		return <-done
	}

	_ = syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM)

	timer := time.NewTimer(killGracePeriod)
	defer timer.Stop()

	select {
	case err := <-done:
		return err
	case <-timer.C:
		_ = syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
		return <-done
	}
}

func (m *Manager) Cancel(id string) error {
	m.mu.Lock()
	session, exists := m.sessions[id]
	m.mu.Unlock()

	if !exists {
		return ErrExecutionNotFound
	}

	m.cancelSession(session)
	return nil
}

func (m *Manager) cancelSession(session *Session) {
	session.cancelOnce.Do(func() {
		close(session.cancel)
	})
}

func (m *Manager) remove(id string) {
	m.mu.Lock()
	delete(m.sessions, id)
	m.mu.Unlock()
}

func (m *Manager) StopAll() {
	m.mu.Lock()
	sessions := make([]*Session, 0, len(m.sessions))
	for _, session := range m.sessions {
		sessions = append(sessions, session)
	}
	m.mu.Unlock()

	for _, session := range sessions {
		m.cancelSession(session)
	}
}
