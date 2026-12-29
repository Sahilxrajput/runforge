//go:build linux

package execution

import (
	"errors"
	"io"
	"os/exec"
	"sync"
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
