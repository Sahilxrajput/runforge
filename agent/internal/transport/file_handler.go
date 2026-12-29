package transport

import (
	"encoding/json"
	"runforge/agent/internal/filesystem"
)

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
			entries := make([]filesystem.SyncEntry, 0, len(request.Entries))

			for _, entry := range request.Entries {
				entries = append(entries, filesystem.SyncEntry{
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
