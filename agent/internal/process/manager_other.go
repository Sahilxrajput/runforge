//go:build !linux

package process

import (
	"errors"
)

var ErrUnsupportedPlatform = errors.New("PTY terminals are supported only on Linux")

type Event struct {
	Type       string
	TerminalID string
	Data       string
	ExitCode   int
	Error      string
}

type Manager struct{}

func NewManager(_ string, _ func(Event) error) *Manager {
	return &Manager{}
}

func (m *Manager) Start(_ string, _, _ uint16) error {
	return ErrUnsupportedPlatform
}

func (m *Manager) Input(_, _ string) error {
	return ErrUnsupportedPlatform
}

func (m *Manager) Resize(_ string, _, _ uint16) error {
	return ErrUnsupportedPlatform
}

func (m *Manager) Stop(_ string) error {
	return ErrUnsupportedPlatform
}

func (m *Manager) StopAll() {}
