//go:build linux

package execution

import (
	"io"
)

func (m *Manager) readStream(
	session *Session,
	reader io.Reader,
	stream string,
) {
	defer session.readers.Done()
	buffer := make([]byte, 8*1024)
	for {
		n, err := reader.Read(buffer)
		if n > 0 {
			session.mu.Lock()

			remaining := maxOutputSize - session.outputSize
			if remaining <= 0 {
				session.mu.Unlock()
				m.cancelSession(session)
				return
			}

			chunk := buffer[:n]
			if len(chunk) > remaining {
				chunk = chunk[:remaining]
			}
			session.outputSize += len(chunk)
			truncated := len(chunk) < n

			session.mu.Unlock()

			if emitErr := m.emit(Event{
				Type:        "execution.output",
				ExecutionID: session.id,
				Stream:      stream,
				Data:        string(chunk),
			}); emitErr != nil {
				m.cancelSession(session)
				return
			}

			if truncated {
				_ = m.emit(Event{
					Type:        "execution.output",
					ExecutionID: session.id,
					Stream:      "stderr",
					Data:        "\n[RunForge] Output limit reached. Stopping execution.\n",
				})
				m.cancelSession(session)
				return
			}
		}

		if err != nil {
			return
		}
	}
}
