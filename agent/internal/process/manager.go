//go:build linux

package process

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
	return &Manager{
		sessions:  make(map[string]*Session),
		workspace: workspace,
		emit:      emit,
	}
}

func (m *Manager) Start(id string, cols, rows uint16) error {
	id = strings.TrimSpace(id)
	if id == "" || len(id) > 128 {
		return errors.New("invalid terminal ID")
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
	// Recheck after starting the process, since another request may have
	// created a session with this ID in the meantime.
	if _, exists := m.sessions[id]; exists || len(m.sessions) >= maxTerminals {
		m.mu.Unlock()
		_ = terminateProcess(cmd)
		_ = ptmx.Close()
		return ErrTerminalExists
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
			if !errors.Is(err, io.EOF) && !errors.Is(err, os.ErrClosed) {
				// PTYs can return EIO when the shell exits. That is normal.
			}
			break
		}
	}

	err := session.cmd.Wait()
	exitCode := 0
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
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

	return pty.Setsize(session.ptmx, &pty.Winsize{
		Cols: cols,
		Rows: rows,
	})
}

func (m *Manager) Stop(id string) error {
	session, err := m.get(id)
	if err != nil {
		return err
	}

	_ = terminateProcess(session.cmd)

	select {
	case <-session.done:
		return nil
	case <-time.After(stopTimeout):
		_ = syscall.Kill(-session.cmd.Process.Pid, syscall.SIGKILL)
		_ = session.ptmx.Close()
		return nil
	}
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
		select {
		case <-session.done:
		case <-time.After(stopTimeout):
			_ = syscall.Kill(-session.cmd.Process.Pid, syscall.SIGKILL)
			_ = session.ptmx.Close()
		}
	}
}

func (m *Manager) get(id string) (*Session, error) {
	m.mu.RLock()
	session, exists := m.sessions[id]
	m.mu.RUnlock()

	if !exists {
		return nil, ErrTerminalNotFound
	}
	return session, nil
}

func terminateProcess(cmd *exec.Cmd) error {
	if cmd.Process == nil {
		return nil
	}
	err := syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM)
	if errors.Is(err, syscall.ESRCH) {
		return nil
	}
	return err
}
