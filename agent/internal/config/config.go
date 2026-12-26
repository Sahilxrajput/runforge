package config

import (
	"fmt"
	"os"
	"strings"
)

type Config struct {
	WorkspaceID string
	ProjectID   string
	Runtime     string
	BackendURL  string
	AgentToken  string
}

func Load() (*Config, error) {
	cfg := &Config{
		WorkspaceID: strings.TrimSpace(os.Getenv("WORKSPACE_ID")),
		ProjectID:   strings.TrimSpace(os.Getenv("PROJECT_ID")),
		Runtime:     strings.TrimSpace(os.Getenv("RUNTIME")),
		BackendURL:  strings.TrimSpace(os.Getenv("BACKEND_WS_URL")),
		AgentToken:  strings.TrimSpace(os.Getenv("AGENT_TOKEN")),
	}

	if cfg.WorkspaceID == "" {
		return nil, fmt.Errorf("WORKSPACE_ID is required")
	}

	if cfg.BackendURL == "" {
		return nil, fmt.Errorf("BACKEND_WS_URL is required")
	}

	if cfg.AgentToken == "" {
		return nil, fmt.Errorf("AGENT_TOKEN is required")
	}

	if cfg.Runtime == "" {
		return nil, fmt.Errorf("RUNTIME is required")
	}

	if !strings.HasPrefix(cfg.BackendURL, "ws://") &&
		!strings.HasPrefix(cfg.BackendURL, "wss://") {
		return nil, fmt.Errorf("BACKEND_WS_URL must use ws:// or wss://")
	}

	return cfg, nil
}
