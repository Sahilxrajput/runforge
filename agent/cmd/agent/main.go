package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"runforge/agent/internal/config"
	"runforge/agent/internal/ws"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	cfg, err := config.Load()
	if err != nil {
		logger.Error("failed to load configuration", "error", err)
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(
		context.Background(),
		os.Interrupt,
		syscall.SIGTERM,
	)
	defer stop()

	logger.Info(
		"starting RunForge Agent",
		"workspaceId", cfg.WorkspaceID,
		"runtime", cfg.Runtime,
	)

	client, err := ws.NewClient(cfg, logger)
	if err != nil {
		logger.Error("failed to initialize agent", "error", err)
		os.Exit(1)
	}
	defer client.Close()

	if err := client.Run(ctx); err != nil {
		logger.Error("agent stopped unexpectedly", "error", err)
		os.Exit(1)
	}

	logger.Info("RunForge Agent stopped")
}
