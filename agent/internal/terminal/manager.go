//go:build linux

package terminal

import (
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/creack/pty"
)

const (
	maxTerminals = 4
	maxChunkSize = 16 * 1024
	stopTimeout  = 2 * time.Second
)

var (
	ErrTerminalExists   = errors.New("terminal already exists")
	ErrTooManyTerminals = errors.New("maximum terminal sessions reached")
	ErrTerminalNotFound = errors.New("terminal not found")
)

type Event struct {
	Type       string
	TerminalID string
	Data       string
	ExitCode   int
	Error      string
}

type Session struct {
	id     string
	cmd    *exec.Cmd
	ptmx   *os.File
	done   chan struct{}
	mu     sync.Mutex
	closed bool
}

type Manager struct {
	mu        sync.RWMutex
	sessions  map[string]*Session
	workspace string
	emit      func(Event) error
}

func NewManager(workspace string, emit func(Event) error) *Manager {
	if emit == nil {
		emit = func(Event) error { return nil }
	}

	return &Manager{
		sessions:  make(map[string]*Session),
		workspace: workspace,
		emit:      emit,
	}
}

func normalizeID(id string) (string, error) {
	id = strings.TrimSpace(id)

	if id == "" || len(id) > 128 {
		return "", errors.New("invalid terminal ID")
	}

	return id, nil
}

func (m *Manager) Start(id string, cols, rows uint16) error {
	id, err := normalizeID(id)
	if err != nil {
		return err
	}

	if cols == 0 || rows == 0 {
		return errors.New("terminal dimensions must be positive")
	}

	m.mu.Lock()

	if _, exists := m.sessions[id]; exists {
		m.mu.Unlock()
		return ErrTerminalExists
	}

	if len(m.sessions) >= maxTerminals {
		m.mu.Unlock()
		return ErrTooManyTerminals
	}

	m.mu.Unlock()

	cmd := exec.Command("/bin/sh")
	cmd.Dir = m.workspace
	cmd.Env = os.Environ()

	ptmx, err := pty.StartWithSize(cmd, &pty.Winsize{
		Cols: cols,
		Rows: rows,
	})
	if err != nil {
		return fmt.Errorf("start terminal shell: %w", err)
	}

	session := &Session{
		id:   id,
		cmd:  cmd,
		ptmx: ptmx,
		done: make(chan struct{}),
	}

	m.mu.Lock()

	if _, exists := m.sessions[id]; exists {
		m.mu.Unlock()
		_ = terminateProcess(cmd)
		_ = ptmx.Close()
		_, _ = cmd.Process.Wait()
		return ErrTerminalExists
	}

	if len(m.sessions) >= maxTerminals {
		m.mu.Unlock()
		_ = terminateProcess(cmd)
		_ = ptmx.Close()
		_, _ = cmd.Process.Wait()
		return ErrTooManyTerminals
	}

	m.sessions[id] = session
	m.mu.Unlock()

	go m.readOutput(session)

	return nil
}

func (m *Manager) readOutput(session *Session) {
	buffer := make([]byte, maxChunkSize)

	for {
		n, err := session.ptmx.Read(buffer)

		if n > 0 {
			event := Event{
				Type:       "terminal.output",
				TerminalID: session.id,
				Data:       string(buffer[:n]),
			}

			if emitErr := m.emit(event); emitErr != nil {
				_ = terminateProcess(session.cmd)
				break
			}
		}

		if err != nil {
			// EIO is normal when a PTY's shell exits.
			if !errors.Is(err, io.EOF) &&
				!errors.Is(err, os.ErrClosed) &&
				!errors.Is(err, syscall.EIO) {
				// The process exit is handled below.
			}

			break
		}
	}

	waitErr := session.cmd.Wait()

	exitCode := 0

	if waitErr != nil {
		var exitErr *exec.ExitError

		if errors.As(waitErr, &exitErr) {
			exitCode = exitErr.ExitCode()
		} else {
			exitCode = -1
		}
	}

	session.mu.Lock()
	session.closed = true
	_ = session.ptmx.Close()
	session.mu.Unlock()

	m.mu.Lock()
	delete(m.sessions, session.id)
	m.mu.Unlock()

	close(session.done)

	_ = m.emit(Event{
		Type:       "terminal.exit",
		TerminalID: session.id,
		ExitCode:   exitCode,
	})
}

func (m *Manager) Input(id, data string) error {
	session, err := m.get(id)
	if err != nil {
		return err
	}

	session.mu.Lock()
	defer session.mu.Unlock()

	if session.closed {
		return ErrTerminalNotFound
	}

	if _, err := io.WriteString(session.ptmx, data); err != nil {
		return fmt.Errorf("write terminal input: %w", err)
	}

	return nil
}

func (m *Manager) Resize(id string, cols, rows uint16) error {
	if cols == 0 || rows == 0 {
		return errors.New("terminal dimensions must be positive")
	}

	session, err := m.get(id)
	if err != nil {
		return err
	}

	session.mu.Lock()
	defer session.mu.Unlock()

	if session.closed {
		return ErrTerminalNotFound
	}

	if err := pty.Setsize(session.ptmx, &pty.Winsize{
		Cols: cols,
		Rows: rows,
	}); err != nil {
		return fmt.Errorf("resize terminal: %w", err)
	}

	return nil
}

func (m *Manager) Stop(id string) error {
	session, err := m.get(id)
	if err != nil {
		return err
	}

	return stopSession(session)
}

func (m *Manager) StopAll() {
	m.mu.RLock()

	sessions := make([]*Session, 0, len(m.sessions))

	for _, session := range m.sessions {
		sessions = append(sessions, session)
	}

	m.mu.RUnlock()

	for _, session := range sessions {
		_ = terminateProcess(session.cmd)
	}

	for _, session := range sessions {
		_ = stopSession(session)
	}
}

func stopSession(session *Session) error {
	if session == nil {
		return nil
	}

	select {
	case <-session.done:
		return nil
	default:
	}

	if err := terminateProcess(session.cmd); err != nil {
		return fmt.Errorf("terminate terminal: %w", err)
	}

	timer := time.NewTimer(stopTimeout)
	defer timer.Stop()

	select {
	case <-session.done:
		return nil

	case <-timer.C:
		if err := killProcess(session.cmd); err != nil {
			return fmt.Errorf("force kill terminal: %w", err)
		}
	}

	select {
	case <-session.done:
		return nil

	case <-time.After(stopTimeout):
		_ = session.ptmx.Close()
		return fmt.Errorf("terminal did not exit after forced termination")
	}
}

func (m *Manager) get(id string) (*Session, error) {
	id, err := normalizeID(id)
	if err != nil {
		return nil, err
	}

	m.mu.RLock()
	session, exists := m.sessions[id]
	m.mu.RUnlock()

	if !exists {
		return nil, ErrTerminalNotFound
	}

	return session, nil
}

func terminateProcess(cmd *exec.Cmd) error {
	if cmd == nil || cmd.Process == nil {
		return nil
	}

	err := syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM)

	if errors.Is(err, syscall.ESRCH) {
		return nil
	}

	return err
}

func killProcess(cmd *exec.Cmd) error {
	if cmd == nil || cmd.Process == nil {
		return nil
	}

	err := syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)

	if errors.Is(err, syscall.ESRCH) {
		return nil
	}

	return err
}
