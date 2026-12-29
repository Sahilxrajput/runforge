//go:build linux

package execution

import (
	"errors"
	"fmt"
	"io"
	"os/exec"
	"syscall"
	"time"
)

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
