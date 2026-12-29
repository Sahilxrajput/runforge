package security

import (
	"errors"
	"net/http"
	"strings"
)

var (
	ErrNilRequest      = errors.New("request cannot be nil")
	ErrEmptyAgentToken = errors.New("agent token cannot be empty")
)

func AddAgentAuthentication(req *http.Request, token string) error {
	if req == nil {
		return ErrNilRequest
	}

	token = strings.TrimSpace(token)

	if token == "" {
		return ErrEmptyAgentToken
	}

	req.Header.Set("Authorization", "Bearer "+token)

	return nil
}
