package ws

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"runforge/agent/internal/execution"
	"runforge/agent/internal/files"
	"runforge/agent/internal/process"
)

type Handler struct {
	workspaceID string
	logger      *slog.Logger
	files       *files.Service
	processes   *process.Manager
	executions  *execution.Manager
}

func NewHandler(
	workspaceID string,
	logger *slog.Logger,
	fileService *files.Service,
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

func (h *Handler) handleFileOperation(message Message) (*Message, error) {
	result := FileResult{
		Success: true,
	}

	if message.Type == TypeWorkspaceSync {
		var request WorkspaceSyncRequest

		if err := json.Unmarshal(message.Payload, &request); err != nil {
			result.Success = false
			result.Error = "Invalid workspace sync payload: " + err.Error()
		} else {
			entries := make([]files.SyncEntry, 0, len(request.Entries))

			for _, entry := range request.Entries {
				entries = append(entries, files.SyncEntry{
					Path:        entry.Path,
					IsDirectory: entry.IsDirectory,
				})
			}

			h.logger.Info(
				"workspace sync started",
				"id", message.ID,
				"entries", len(request.Entries),
			)

			err := h.files.Sync(entries)

			h.logger.Info(
				"workspace sync finished",
				"id", message.ID,
				"success", err == nil,
				"error", err,
			)

			if err != nil {
				result.Success = false
				result.Error = err.Error()
			}
		}

		response, err := NewMessage(TypeFileResult, result)
		if err != nil {
			return nil, err
		}

		response.ID = message.ID

		return &response, nil
	}

	var request FileRequest

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		result.Success = false
		result.Error = "Invalid file request: " + err.Error()

		response, marshalErr := NewMessage(TypeFileResult, result)
		if marshalErr != nil {
			return nil, marshalErr
		}

		response.ID = message.ID
		return &response, nil
	}

	switch message.Type {
	case TypeFileRead:
		content, err := h.files.Read(request.Path)
		if err != nil {
			result.Success = false
			result.Error = err.Error()
		} else {
			result.Path = request.Path
			result.Content = content
		}

	case TypeFileWrite:
		err := h.files.Write(request.Path, request.Content, false)
		if err != nil {
			result.Success = false
			result.Error = err.Error()
		} else {
			result.Path = request.Path
		}

	case TypeFileCreate:
		err := h.files.Write(request.Path, request.Content, true)
		if err != nil {
			result.Success = false
			result.Error = err.Error()
		} else {
			result.Path = request.Path
		}

	case TypeFileDelete:
		err := h.files.Delete(request.Path)
		if err != nil {
			result.Success = false
			result.Error = err.Error()
		} else {
			result.Path = request.Path
		}

	case TypeFileList:
		entries, err := h.files.List(request.Path)
		if err != nil {
			result.Success = false
			result.Error = err.Error()
		} else {
			result.Entries = make([]FileEntry, 0, len(entries))

			for _, entry := range entries {
				result.Entries = append(result.Entries, FileEntry{
					Name:  entry.Name,
					IsDir: entry.IsDir,
					Size:  entry.Size,
				})
			}
		}

	case TypeFileMkdir:
		err := h.files.Mkdir(request.Path)
		if err != nil {
			result.Success = false
			result.Error = err.Error()
		} else {
			result.Path = request.Path
		}

	case TypeFileMove:
		err := h.files.Move(request.Path, request.Destination)
		if err != nil {
			result.Success = false
			result.Error = err.Error()
		} else {
			result.Path = request.Destination
		}

	default:
		result.Success = false
		result.Error = "Unsupported file operation"
	}

	response, err := NewMessage(TypeFileResult, result)
	if err != nil {
		return nil, err
	}

	response.ID = message.ID

	return &response, nil
}

func (h *Handler) fileResponse(
	id string,
	payload FileResult,
) (*Message, error) {
	response, err := NewMessage(TypeFileResult, payload)
	if err != nil {
		return nil, err
	}

	response.ID = id

	return &response, nil
}

func (h *Handler) SetProcessManager(manager *process.Manager) {
	h.processes = manager
}

func (h *Handler) terminalError(
	message Message,
	terminalID string,
	err error,
) (*Message, error) {
	response, marshalErr := NewMessage(
		TypeTerminalError,
		TerminalErrorPayload{
			TerminalID: terminalID,
			Error:      err.Error(),
		},
	)
	if marshalErr != nil {
		return nil, marshalErr
	}

	response.ID = message.ID

	return &response, nil
}

func (h *Handler) handleTerminalStart(message Message) (*Message, error) {
	var request TerminalStartRequest

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		return h.terminalError(message, "", fmt.Errorf("invalid terminal start request"))
	}

	h.logger.Info(
		"terminal start requested",
		"terminalID", request.TerminalID,
		"requestID", message.ID,
		"cols", request.Cols,
		"rows", request.Rows,
	)

	if h.processes == nil {
		return h.terminalError(message, request.TerminalID, fmt.Errorf("process manager unavailable"))
	}

	if err := h.processes.Start(request.TerminalID, request.Cols, request.Rows); err != nil {
		h.logger.Error("terminal start failed", "error", err)
		return h.terminalError(message, request.TerminalID, err)
	}

	response, err := NewMessage(
		TypeTerminalStarted,
		TerminalStartedPayload{
			TerminalID: request.TerminalID,
		},
	)
	if err != nil {
		return nil, err
	}

	response.ID = message.ID

	h.logger.Info(
		"terminal started",
		"terminalID", request.TerminalID,
		"requestID", message.ID,
	)

	return &response, nil
}

func (h *Handler) handleTerminalInput(message Message) (*Message, error) {
	var request TerminalInputRequest

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		return h.terminalError(message, "", fmt.Errorf("invalid terminal input request"))
	}

	if h.processes == nil {
		return h.terminalError(message, "", fmt.Errorf("process manager unavailable"))
	}

	if err := h.processes.Input(request.TerminalID, request.Data); err != nil {
		return h.terminalError(message, request.TerminalID, err)
	}

	return nil, nil
}

func (h *Handler) handleTerminalResize(message Message) (*Message, error) {
	var request TerminalResizeRequest

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		return h.terminalError(message, "", fmt.Errorf("invalid terminal resize request"))
	}

	if h.processes == nil {
		return h.terminalError(message, "", fmt.Errorf("process manager unavailable"))
	}

	if err := h.processes.Resize(request.TerminalID, request.Cols, request.Rows); err != nil {
		return h.terminalError(message, request.TerminalID, err)
	}

	return nil, nil
}

func (h *Handler) handleTerminalStop(message Message) (*Message, error) {
	var request TerminalStopRequest

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		return h.terminalError(message, "", fmt.Errorf("invalid terminal stop request"))
	}

	if h.processes == nil {
		return h.terminalError(message, "", fmt.Errorf("process manager unavailable"))
	}

	if err := h.processes.Stop(request.TerminalID); err != nil {
		return h.terminalError(message, request.TerminalID, err)
	}

	return nil, nil
}

func (h *Handler) executionError(
	message Message,
	executionID string,
	err error,
) (*Message, error) {
	response, marshalErr := NewMessage(
		TypeExecutionError,
		ExecutionErrorPayload{
			ExecutionID: executionID,
			Error:       err.Error(),
		},
	)
	if marshalErr != nil {
		return nil, marshalErr
	}

	response.ID = message.ID
	return &response, nil
}

func (h *Handler) handleExecutionStart(message Message) (*Message, error) {
	h.logger.Info(
		"execution.start received",
		"requestID", message.ID,
	)

	var request ExecutionStartRequest

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		return h.executionError(message, "", fmt.Errorf("invalid execution request"))
	}

	h.logger.Info(
		"starting execution",
		"executionID", request.ExecutionID,
		"runtime", request.Runtime,
		"entryPath", request.EntryPath,
	)

	if h.executions == nil {
		return h.executionError(message, request.ExecutionID, errors.New("execution manager unavailable"))
	}

	if err := h.executions.Start(
		request.ExecutionID,
		request.Runtime,
		request.EntryPath,
	); err != nil {
		h.logger.Error("execution start failed", "error", err)
		return h.executionError(message, request.ExecutionID, err)
	}

	response, err := NewMessage(
		TypeExecutionStarted,
		ExecutionStartedPayload{ExecutionID: request.ExecutionID},
	)
	if err != nil {
		return nil, err
	}

	response.ID = message.ID

	h.logger.Info(
		"execution.started response created",
		"requestID", response.ID,
		"executionID", request.ExecutionID,
	)

	return &response, nil
}

func (h *Handler) handleExecutionCancel(message Message) (*Message, error) {
	var request ExecutionCancelRequest

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		return h.executionError(message, "", errors.New("invalid execution cancel request"))
	}

	if h.executions == nil {
		return h.executionError(message, request.ExecutionID, errors.New("execution manager unavailable"))
	}

	if err := h.executions.Cancel(request.ExecutionID); err != nil {
		return h.executionError(message, request.ExecutionID, err)
	}

	return nil, nil
}

func (h *Handler) SetExecutionManager(manager *execution.Manager) {
	h.executions = manager
}

func (h *Handler) handleExecutionInput(message Message) (*Message, error) {
	var request ExecutionInputRequest

	h.logger.Info(
		"execution input received",
		"executionID", request.ExecutionID,
		"dataLength", len(request.Data),
	)

	if err := json.Unmarshal(message.Payload, &request); err != nil {
		return h.executionError(
			message,
			"",
			errors.New("invalid execution input request"),
		)
	}

	if h.executions == nil {
		return h.executionError(
			message,
			request.ExecutionID,
			errors.New("execution manager unavailable"),
		)
	}

	if err := h.executions.Input(request.ExecutionID, request.Data); err != nil {
		return h.executionError(message, request.ExecutionID, err)
	}

	return nil, nil
}
