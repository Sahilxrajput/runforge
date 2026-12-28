package ws

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"time"

	"runforge/agent/internal/config"
	"runforge/agent/internal/execution"
	"runforge/agent/internal/files"
	"runforge/agent/internal/process"
	"runforge/agent/internal/security"

	"github.com/gorilla/websocket"
)

const (
	writeTimeout    = 10 * time.Second
	readTimeout     = 60 * time.Second
	heartbeatPeriod = 20 * time.Second
	maxReconnect    = 30 * time.Second
)

type Client struct {
	config  *config.Config
	logger  *slog.Logger
	handler *Handler
	dialer  *websocket.Dialer
	files   *files.Service
}

func NewClient(cfg *config.Config, logger *slog.Logger) (*Client, error) {
	fileService, err := files.NewService("/workspace")
	if err != nil {
		return nil, fmt.Errorf("initialize filesystem: %w", err)
	}

	return &Client{
		config:  cfg,
		logger:  logger,
		handler: NewHandler(cfg.WorkspaceID, logger, fileService),
		dialer: &websocket.Dialer{
			HandshakeTimeout: 10 * time.Second,
		},
		files: fileService,
	}, nil
}

func (c *Client) Close() error {
	return c.files.Close()
}

func (c *Client) Run(ctx context.Context) error {
	reconnectDelay := time.Second

	for {
		if ctx.Err() != nil {
			return nil
		}

		c.logger.Info("connecting to backend")

		err := c.runConnection(ctx)
		if ctx.Err() != nil {
			return nil
		}

		c.logger.Error("backend connection lost", "error", err)

		timer := time.NewTimer(reconnectDelay)

		select {
		case <-ctx.Done():
			timer.Stop()
			return nil
		case <-timer.C:
		}

		reconnectDelay *= 2
		if reconnectDelay > maxReconnect {
			reconnectDelay = maxReconnect
		}
	}
}

func getContainerID() string {
	hostname, err := os.Hostname()
	if err != nil {
		return ""
	}

	return hostname
}

func (c *Client) runConnection(ctx context.Context) error {
	req, err := http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		c.config.BackendURL,
		nil,
	)
	if err != nil {
		return fmt.Errorf("create websocket request: %w", err)
	}

	if err := security.AddAgentAuthentication(req, c.config.AgentToken); err != nil {
		return err
	}

	conn, response, err := c.dialer.DialContext(
		ctx,
		c.config.BackendURL,
		req.Header,
	)
	if err != nil {
		if response != nil {
			response.Body.Close()
			return fmt.Errorf(
				"connect to backend: %w (HTTP status: %s)",
				err,
				response.Status,
			)
		}
		return fmt.Errorf("connect to backend: %w", err)
	}

	defer conn.Close()

	connCtx, cancel := context.WithCancel(ctx)

	outbound := make(chan Message, 256)
	writeErrors := make(chan error, 1)

	go c.writeLoop(connCtx, conn, outbound, writeErrors)

	handler := c.handler

	manager := process.NewManager("/workspace", func(event process.Event) error {
		var (
			message Message
			err     error
		)

		switch event.Type {
		case TypeTerminalOutput:
			message, err = NewMessage(TypeTerminalOutput, TerminalOutputPayload{
				TerminalID: event.TerminalID,
				Data:       event.Data,
			})

		case TypeTerminalExit:
			message, err = NewMessage(TypeTerminalExit, TerminalExitPayload{
				TerminalID: event.TerminalID,
				ExitCode:   event.ExitCode,
			})

		default:
			return fmt.Errorf("unsupported process event: %s", event.Type)
		}

		if err != nil {
			return err
		}

		return enqueueMessage(connCtx, outbound, message)
	})

	handler.SetProcessManager(manager)
	executionManager := execution.NewManager("/workspace", func(event execution.Event) error {
		var (
			message Message
			err     error
		)

		switch event.Type {
		case TypeExecutionOutput:
			message, err = NewMessage(TypeExecutionOutput, ExecutionOutputPayload{
				ExecutionID: event.ExecutionID,
				Stream:      event.Stream,
				Data:        event.Data,
			})

		case TypeExecutionCompleted:
			message, err = NewMessage(TypeExecutionCompleted, ExecutionCompletedPayload{
				ExecutionID: event.ExecutionID,
				ExitCode:    event.ExitCode,
				Status:      event.Status,
				DurationMs:  event.DurationMs,
			})

		default:
			return fmt.Errorf("unsupported execution event: %s", event.Type)
		}

		if err != nil {
			return err
		}

		return enqueueMessage(connCtx, outbound, message)
	})

	handler.SetExecutionManager(executionManager)

	defer func() {
		cancel()

		manager.StopAll()
		executionManager.StopAll()

		handler.SetProcessManager(nil)
		handler.SetExecutionManager(nil)
	}()

	c.logger.Info("connected to backend")

	conn.SetReadLimit(4 * 1024 * 1024)
	conn.SetReadDeadline(time.Now().Add(readTimeout))

	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(readTimeout))
	})

	registerPayload := RegisterPayload{
		WorkspaceID: c.config.WorkspaceID,
		ProjectID:   c.config.ProjectID,
		Runtime:     c.config.Runtime,
		ContainerID: getContainerID(),
	}

	registerMessage, err := NewMessage(TypeAgentRegister, registerPayload)
	if err != nil {
		return err
	}

	if err := enqueueMessage(ctx, outbound, registerMessage); err != nil {
		return err
	}

	messages := make(chan []byte, 32)
	readErrors := make(chan error, 1)

	go func() {
		defer close(messages)

		for {
			_, data, err := conn.ReadMessage()
			if err != nil {
				select {
				case readErrors <- err:
				default:
				}
				return
			}

			select {
			case messages <- data:
			case <-connCtx.Done():
				return
			}
		}
	}()

	ticker := time.NewTicker(heartbeatPeriod)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			_ = conn.WriteControl(
				websocket.CloseMessage,
				websocket.FormatCloseMessage(
					websocket.CloseNormalClosure,
					"agent shutting down",
				),
				time.Now().Add(writeTimeout),
			)
			return nil

		case err := <-readErrors:
			return fmt.Errorf("read websocket message: %w", err)

		case err := <-writeErrors:
			return fmt.Errorf("write websocket message: %w", err)

		case data, ok := <-messages:
			if !ok {
				return fmt.Errorf("websocket message channel closed")
			}

			var incoming Message
			if err := json.Unmarshal(data, &incoming); err != nil {
				c.logger.Error("failed to decode incoming message", "error", err)
				continue
			}

			c.logger.Info(
				"dispatching backend message",
				"type", incoming.Type,
				"id", incoming.ID,
			)

			response, err := handler.Handle(data)
			if err != nil {
				c.logger.Error(
					"message handling failed",
					"type", incoming.Type,
					"id", incoming.ID,
					"error", err,
				)
				continue
			}

			if response != nil {
				c.logger.Info(
					"sending agent response",
					"type", response.Type,
					"id", response.ID,
				)

				if err := enqueueMessage(connCtx, outbound, *response); err != nil {
					return err
				}
			}

		case <-ticker.C:
			if err := conn.WriteControl(
				websocket.PingMessage,
				nil,
				time.Now().Add(writeTimeout),
			); err != nil {
				return fmt.Errorf("send websocket ping: %w", err)
			}

			payload := HeartbeatPayload{
				WorkspaceID: c.config.WorkspaceID,
				Status:      "idle",
			}

			heartbeat, err := NewMessage(TypeAgentHeartbeat, payload)
			if err != nil {
				return err
			}

			if err := enqueueMessage(connCtx, outbound, heartbeat); err != nil {
				return err
			}
		}
	}
}

func (c *Client) writeJSON(
	conn *websocket.Conn,
	messageType string,
	payload any,
) error {
	message, err := NewMessage(messageType, payload)
	if err != nil {
		return fmt.Errorf("create message: %w", err)
	}

	return c.writeMessage(conn, message)
}

func (c *Client) writeMessage(
	conn *websocket.Conn,
	message Message,
) error {
	if err := conn.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
		return err
	}

	data, err := json.Marshal(message)
	if err != nil {
		return fmt.Errorf("marshal message: %w", err)
	}

	if err := conn.WriteMessage(websocket.TextMessage, data); err != nil {
		return fmt.Errorf("write websocket message: %w", err)
	}

	return nil
}

func enqueueMessage(
	ctx context.Context,
	outbound chan<- Message,
	message Message,
) error {
	select {
	case outbound <- message:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (c *Client) writeLoop(
	ctx context.Context,
	conn *websocket.Conn,
	outbound <-chan Message,
	writeErrors chan<- error,
) {
	for {
		select {
		case <-ctx.Done():
			return

		case message, ok := <-outbound:
			if !ok {
				return
			}
			if err := c.writeMessage(conn, message); err != nil {
				select {
				case writeErrors <- err:
				default:
				}
				return
			}
		}
	}
}
