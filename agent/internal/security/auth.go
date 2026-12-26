package security

import (
	"errors"
	"net/http"
	"strings"
)

func AddAgentAuthentication(req *http.Request, token string) error {
	token = strings.TrimSpace(token)
	if token == "" {
		return errors.New("agent token cannot be empty")
	}

	req.Header.Set("Authorization", "Bearer "+token)
	return nil
}
