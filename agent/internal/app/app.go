package app

import (
	"context"
	"errors"
	"log/slog"

	"runforge/agent/internal/config"
	"runforge/agent/internal/filesystem"
	"runforge/agent/internal/transport"
)

// Run loads configuration, initializes application dependencies, and runs until shutdown.
func Run(ctx context.Context, logger *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	logger.Info(
		"starting RunForge Agent",
		"workspaceId", cfg.WorkspaceID,
		"runtime", cfg.Runtime,
	)

	fileService, err := filesystem.NewService("/workspace")
	if err != nil {
		return err
	}
	defer fileService.Close()

	client, err := transport.NewClient(cfg, logger, fileService)
	if err != nil {
		return err
	}

	if err := client.Run(ctx); err != nil && !errors.Is(err, context.Canceled) {
		return err
	}

	logger.Info("RunForge Agent stopped")
	return nil
}
