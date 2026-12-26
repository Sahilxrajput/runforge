package security

import (
	"net/http"
	"testing"
)

func TestAddAgentAuthentication(t *testing.T) {
	tests := []struct {
		name       string
		token      string
		wantHeader string
		wantErr    bool
	}{
		{
			name:       "valid token",
			token:      "test-secret-123",
			wantHeader: "Bearer test-secret-123",
		},
		{
			name:    "empty token",
			token:   "",
			wantErr: true,
		},
		{
			name:    "whitespace token",
			token:   "   ",
			wantErr: true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req, err := http.NewRequest(
				http.MethodGet,
				"http://localhost",
				nil,
			)
			if err != nil {
				t.Fatal(err)
			}

			err = AddAgentAuthentication(req, tt.token)

			if tt.wantErr {
				if err == nil {
					t.Fatal("expected error, got nil")
				}
				return
			}

			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}

			got := req.Header.Get("Authorization")
			if got != tt.wantHeader {
				t.Errorf("got %q, want %q", got, tt.wantHeader)
			}
		})
	}
}
