//go:build !linux

package execution

import "errors"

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

type Manager struct{}

func NewManager(workspace string, emit func(Event) error) *Manager {
	return &Manager{}
}

func (m *Manager) Start(id, runtime, entryPath string) error {
	return errors.New("execution manager requires Linux")
}

func (m *Manager) Cancel(id string) error {
	return errors.New("execution manager requires Linux")
}

func (m *Manager) Input(id, data string) error {
	return errors.New("execution input is only supported on Linux")
}

func (m *Manager) StopAll() {}
