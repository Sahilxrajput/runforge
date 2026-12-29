package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"runforge/agent/internal/app"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := app.Run(ctx, logger); err != nil {
		logger.Error("RunForge Agent exited with an error", "error", err)
		os.Exit(1)
	}
}
