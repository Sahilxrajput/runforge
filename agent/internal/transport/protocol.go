package transport

import (
	"encoding/json"
	"time"
)

const ProtocolVersion = "1.0"

const (
	TypeAgentRegister     = "agent.register"
	TypeAgentRegistered   = "agent.registered"
	TypeAgentReady        = "agent.ready"
	TypeAgentHeartbeat    = "agent.heartbeat"
	TypeAgentHeartbeatAck = "agent.heartbeat.ack"
	TypeAgentPing         = "agent.ping"
	TypeAgentPong         = "agent.pong"
	TypeAgentError        = "agent.error"

	TypeWorkspaceSync = "workspace.sync"

	TypeFileRead   = "file.read"
	TypeFileWrite  = "file.write"
	TypeFileCreate = "file.create"
	TypeFileDelete = "file.delete"
	TypeFileList   = "file.list"
	TypeFileMkdir  = "file.mkdir"
	TypeFileMove   = "file.move"
	TypeFileResult = "file.result"

	TypeTerminalStart  = "terminal.start"
	TypeTerminalInput  = "terminal.input"
	TypeTerminalResize = "terminal.resize"
	TypeTerminalStop   = "terminal.stop"

	TypeTerminalStarted = "terminal.started"
	TypeTerminalOutput  = "terminal.output"
	TypeTerminalExit    = "terminal.exit"
	TypeTerminalError   = "terminal.error"

	TypeExecutionInput     = "execution.input"
	TypeExecutionStart     = "execution.start"
	TypeExecutionStarted   = "execution.started"
	TypeExecutionOutput    = "execution.output"
	TypeExecutionCompleted = "execution.completed"
	TypeExecutionCancel    = "execution.cancel"
	TypeExecutionError     = "execution.error"
)

type Message struct {
	Type      string          `json:"type"`
	ID        string          `json:"id,omitempty"`
	Version   string          `json:"version"`
	Timestamp int64           `json:"timestamp"`
	Payload   json.RawMessage `json:"payload,omitempty"`
}

type RegisterPayload struct {
	WorkspaceID string `json:"workspaceId"`
	ProjectID   string `json:"projectId"`
	Runtime     string `json:"runtime"`
	ContainerID string `json:"containerId"`
}

type HeartbeatPayload struct {
	WorkspaceID string `json:"workspaceId"`
	Status      string `json:"status"`
}

type ReadyPayload struct {
	WorkspaceID string `json:"workspaceId"`
	Status      string `json:"status"`
}

type PongPayload struct {
	WorkspaceID string `json:"workspaceId"`
}

type FileRequest struct {
	Path        string `json:"path"`
	Destination string `json:"destination,omitempty"`
	Content     string `json:"content,omitempty"`
}

type FileEntry struct {
	Name  string `json:"name"`
	IsDir bool   `json:"isDir"`
	Size  int64  `json:"size"`
}

type WorkspaceSyncRequest struct {
	Entries []WorkspaceSyncEntry `json:"entries"`
}

type WorkspaceSyncEntry struct {
	Path        string `json:"path"`
	IsDirectory bool   `json:"isDirectory"`
}

type FileResult struct {
	Success bool        `json:"success"`
	Path    string      `json:"path,omitempty"`
	Content string      `json:"content,omitempty"`
	Entries []FileEntry `json:"entries,omitempty"`
	Error   string      `json:"error,omitempty"`
}

type TerminalStartRequest struct {
	TerminalID string `json:"terminalId"`
	Cols       uint16 `json:"cols"`
	Rows       uint16 `json:"rows"`
}

type TerminalInputRequest struct {
	TerminalID string `json:"terminalId"`
	Data       string `json:"data"`
}

type TerminalResizeRequest struct {
	TerminalID string `json:"terminalId"`
	Cols       uint16 `json:"cols"`
	Rows       uint16 `json:"rows"`
}

type TerminalStopRequest struct {
	TerminalID string `json:"terminalId"`
}

type TerminalStartedPayload struct {
	TerminalID string `json:"terminalId"`
}

type TerminalOutputPayload struct {
	TerminalID string `json:"terminalId"`
	Data       string `json:"data"`
}

type TerminalExitPayload struct {
	TerminalID string `json:"terminalId"`
	ExitCode   int    `json:"exitCode"`
}

type TerminalErrorPayload struct {
	TerminalID string `json:"terminalId,omitempty"`
	Error      string `json:"error"`
}

type ExecutionInputRequest struct {
	ExecutionID string `json:"executionId"`
	Data        string `json:"data"`
}

type ExecutionStartRequest struct {
	ExecutionID string `json:"executionId"`
	Runtime     string `json:"runtime"`
	EntryPath   string `json:"entryPath"`
}

type ExecutionStartedPayload struct {
	ExecutionID string `json:"executionId"`
}

type ExecutionOutputPayload struct {
	ExecutionID string `json:"executionId"`
	Stream      string `json:"stream"`
	Data        string `json:"data"`
}

type ExecutionCompletedPayload struct {
	ExecutionID string `json:"executionId"`
	ExitCode    int    `json:"exitCode"`
	Status      string `json:"status"`
	DurationMs  int64  `json:"durationMs"`
}

type ExecutionCancelRequest struct {
	ExecutionID string `json:"executionId"`
}

type ExecutionErrorPayload struct {
	ExecutionID string `json:"executionId,omitempty"`
	Error       string `json:"error"`
}

func NewMessage(messageType string, payload any) (Message, error) {
	rawPayload, err := json.Marshal(payload)
	if err != nil {
		return Message{}, err
	}

	return Message{
		Type:      messageType,
		Version:   ProtocolVersion,
		Timestamp: time.Now().UnixMilli(),
		Payload:   rawPayload,
	}, nil
}
