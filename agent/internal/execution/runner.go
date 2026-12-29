//go:build linux

package execution

import (
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"syscall"
	"time"
)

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
