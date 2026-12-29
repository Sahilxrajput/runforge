package config

import (
	"fmt"
	"net/url"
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

	if err := cfg.Validate(); err != nil {
		return nil, err
	}

	return cfg, nil
}

func (c *Config) Validate() error {
	if c.WorkspaceID == "" {
		return fmt.Errorf("WORKSPACE_ID is required")
	}

	if c.BackendURL == "" {
		return fmt.Errorf("BACKEND_WS_URL is required")
	}

	if c.AgentToken == "" {
		return fmt.Errorf("AGENT_TOKEN is required")
	}

	if c.Runtime == "" {
		return fmt.Errorf("RUNTIME is required")
	}

	if err := validateBackendURL(c.BackendURL); err != nil {
		return err
	}

	return nil
}

func validateBackendURL(rawURL string) error {
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return fmt.Errorf("invalid BACKEND_WS_URL: %w", err)
	}

	if parsed.Scheme != "ws" && parsed.Scheme != "wss" {
		return fmt.Errorf("BACKEND_WS_URL must use ws:// or wss://")
	}

	if parsed.Hostname() == "" {
		return fmt.Errorf("BACKEND_WS_URL must contain a valid hostname")
	}

	if parsed.User != nil {
		return fmt.Errorf("BACKEND_WS_URL must not contain credentials")
	}

	if parsed.Fragment != "" {
		return fmt.Errorf("BACKEND_WS_URL must not contain a fragment")
	}

	return nil
}
