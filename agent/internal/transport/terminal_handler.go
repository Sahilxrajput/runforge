package transport

import (
	"encoding/json"
	"fmt"
	"runforge/agent/internal/terminal"
)

func (h *Handler) SetProcessManager(manager *terminal.Manager) {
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
