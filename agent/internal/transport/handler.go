package transport

import (
	"encoding/json"
	"fmt"
	"log/slog"
	"runforge/agent/internal/execution"
	"runforge/agent/internal/filesystem"
	"runforge/agent/internal/terminal"
)

type Handler struct {
	workspaceID string
	logger      *slog.Logger
	files       *filesystem.Service
	processes   *terminal.Manager
	executions  *execution.Manager
}

func NewHandler(
	workspaceID string,
	logger *slog.Logger,
	fileService *filesystem.Service,
) *Handler {
	return &Handler{
		workspaceID: workspaceID,
		logger:      logger,
		files:       fileService,
	}
}

func (h *Handler) Handle(data []byte) (*Message, error) {
	var message Message

	if err := json.Unmarshal(data, &message); err != nil {
		return nil, fmt.Errorf("invalid message: %w", err)
	}

	if message.Version != ProtocolVersion {
		return nil, fmt.Errorf(
			"unsupported protocol version: %s",
			message.Version,
		)
	}

	switch message.Type {
	case TypeAgentPing:
		response, err := NewMessage(TypeAgentPong, PongPayload{
			WorkspaceID: h.workspaceID,
		})
		if err != nil {
			return nil, err
		}

		return &response, nil

	case TypeAgentRegistered:
		response, err := NewMessage(TypeAgentReady, ReadyPayload{
			WorkspaceID: h.workspaceID,
			Status:      "ready",
		})
		if err != nil {
			return nil, err
		}

		return &response, nil

	case TypeAgentHeartbeatAck:
		return nil, nil

	case TypeAgentError:
		h.logger.Warn(
			"backend reported agent error",
			"payload", string(message.Payload),
		)
		return nil, nil

	case TypeTerminalStart:
		return h.handleTerminalStart(message)

	case TypeTerminalInput:
		return h.handleTerminalInput(message)

	case TypeTerminalResize:
		return h.handleTerminalResize(message)

	case TypeTerminalStop:
		return h.handleTerminalStop(message)

	case TypeExecutionStart:
		return h.handleExecutionStart(message)

	case TypeExecutionCancel:
		return h.handleExecutionCancel(message)

	case TypeExecutionInput:
		return h.handleExecutionInput(message)

	case TypeFileRead,
		TypeFileWrite,
		TypeFileCreate,
		TypeFileDelete,
		TypeFileList,
		TypeFileMkdir,
		TypeFileMove,
		TypeWorkspaceSync:
		return h.handleFileOperation(message)

	default:
		h.logger.Warn(
			"unsupported message received",
			"type",
			message.Type,
		)

		return nil, fmt.Errorf("unsupported message type: %s", message.Type)
	}
}
