package transport

import (
	"encoding/json"
	"errors"
	"fmt"
	"runforge/agent/internal/execution"
)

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
