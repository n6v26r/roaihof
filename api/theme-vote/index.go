// Package handler collects anonymous, changeable votes about the New design.
// Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN on the server (the
// legacy KV_REST_API_URL/KV_REST_API_TOKEN pair is also supported). The token
// must have write access. Never expose these settings in VITE_* variables.
package handler

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

const (
	cookieName = "roaihof-theme-voter"
	cookiePath = "/api/theme-vote"
	countsKey  = "roaihof:{theme-vote}:counts"
	votersKey  = "roaihof:{theme-vote}:voters"
	maxCount   = int64(9007199254740991) // JSON's largest exact JavaScript integer.
)

// The keys share a Redis hash tag. Reading the old vote, correcting its count,
// recording the replacement, and returning a consistent snapshot are one atomic
// operation. An empty second argument only reads; repeated votes do not increment.
const voteScript = `
local previous = redis.call('HGET', KEYS[2], ARGV[1]) or ''
local up = tonumber(redis.call('HGET', KEYS[1], 'up') or '0')
local down = tonumber(redis.call('HGET', KEYS[1], 'down') or '0')
if not up or not down or up < 0 or down < 0 or up > 9007199254740991 or down > 9007199254740991 or up % 1 ~= 0 or down % 1 ~= 0 then
  return redis.error_reply('Invalid vote counts')
end
if previous ~= '' and previous ~= 'up' and previous ~= 'down' then
  return redis.error_reply('Invalid stored vote')
end
local next = ARGV[2]
if next ~= '' and next ~= 'up' and next ~= 'down' then
  return redis.error_reply('Invalid vote')
end
if next ~= '' and next ~= previous then
  if previous == 'up' then up = math.max(0, up - 1) end
  if previous == 'down' then down = math.max(0, down - 1) end
  if next == 'up' then up = up + 1 else down = down + 1 end
  if up > 9007199254740991 or down > 9007199254740991 then
    return redis.error_reply('Vote count limit reached')
  end
  redis.call('HSET', KEYS[1], 'up', up, 'down', down)
  redis.call('HSET', KEYS[2], ARGV[1], next)
  previous = next
end
return {previous, up, down}
`

var redisClient = &http.Client{
	Timeout: 4 * time.Second,
	CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
		return errors.New("storage redirects are not allowed")
	},
}

type voteCounts struct {
	Up   int64 `json:"up"`
	Down int64 `json:"down"`
}

type voteResponse struct {
	Available bool        `json:"available"`
	Vote      *string     `json:"vote"`
	Counts    *voteCounts `json:"counts"`
	Error     string      `json:"error,omitempty"`
}

type voteHandler struct {
	endpoint string
	token    string
	client   *http.Client
}

// Handler serves GET for totals/current vote and POST {"vote":"up"|"down"}.
// GET establishes the anonymous cookie; POST requires it, so concurrent first
// clicks cannot register separate voters. Both responses are never cacheable.
func Handler(w http.ResponseWriter, r *http.Request) {
	endpoint, token := os.Getenv("UPSTASH_REDIS_REST_URL"), os.Getenv("UPSTASH_REDIS_REST_TOKEN")
	if endpoint == "" && token == "" {
		endpoint, token = os.Getenv("KV_REST_API_URL"), os.Getenv("KV_REST_API_TOKEN")
	}
	(&voteHandler{endpoint: endpoint, token: token, client: redisClient}).ServeHTTP(w, r)
}

func (h *voteHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Vary", "Cookie")
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		w.Header().Set("Allow", "GET, POST")
		writeError(w, http.StatusMethodNotAllowed, "Method not allowed.")
		return
	}

	vote := ""
	if r.Method == http.MethodPost {
		if !sameOrigin(r) {
			writeError(w, http.StatusForbidden, "A same-origin request is required.")
			return
		}
		mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || mediaType != "application/json" {
			writeError(w, http.StatusUnsupportedMediaType, "Use application/json.")
			return
		}
		var payload struct {
			Vote string `json:"vote"`
		}
		decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&payload); err != nil || (payload.Vote != "up" && payload.Vote != "down") {
			writeError(w, http.StatusBadRequest, "Choose up or down.")
			return
		}
		if err := decoder.Decode(new(any)); err != io.EOF {
			writeError(w, http.StatusBadRequest, "Send one vote.")
			return
		}
		vote = payload.Vote
	}

	if !validEndpoint(h.endpoint) || strings.TrimSpace(h.token) == "" {
		writeError(w, http.StatusServiceUnavailable, "Voting is temporarily unavailable.")
		return
	}

	id := ""
	if cookie, err := r.Cookie(cookieName); err == nil && validVoterID(cookie.Value) {
		id = cookie.Value
	}
	newID := id == ""
	if newID {
		if r.Method == http.MethodPost {
			writeError(w, http.StatusPreconditionRequired, "Open the theme menu before voting.")
			return
		}
		var randomID [32]byte
		if _, err := rand.Read(randomID[:]); err != nil {
			writeError(w, http.StatusServiceUnavailable, "Voting is temporarily unavailable.")
			return
		}
		id = hex.EncodeToString(randomID[:])
	}

	result, err := h.execute(r.Context(), id, vote)
	if err != nil {
		writeError(w, http.StatusServiceUnavailable, "Voting is temporarily unavailable.")
		return
	}
	if newID {
		http.SetCookie(w, &http.Cookie{
			Name: cookieName, Value: id, Path: cookiePath,
			HttpOnly: true, Secure: requestScheme(r) == "https", SameSite: http.SameSiteLaxMode,
			MaxAge: 365 * 24 * 60 * 60, Expires: time.Now().Add(365 * 24 * time.Hour),
		})
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *voteHandler) execute(ctx context.Context, id, vote string) (voteResponse, error) {
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	command, err := json.Marshal([]any{"EVAL", voteScript, 2, countsKey, votersKey, id, vote})
	if err != nil {
		return voteResponse{}, err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, h.endpoint, bytes.NewReader(command))
	if err != nil {
		return voteResponse{}, err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Authorization", "Bearer "+h.token)
	response, err := h.client.Do(request)
	if err != nil {
		return voteResponse{}, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return voteResponse{}, errors.New("storage request failed")
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, 16*1024+1))
	if err != nil || len(body) > 16*1024 {
		return voteResponse{}, errors.New("invalid storage response")
	}
	var envelope struct {
		Result []json.RawMessage `json:"result"`
		Error  string            `json:"error"`
	}
	if err := json.Unmarshal(body, &envelope); err != nil || envelope.Error != "" || len(envelope.Result) != 3 {
		return voteResponse{}, errors.New("invalid storage result")
	}
	for _, value := range envelope.Result {
		if bytes.Equal(bytes.TrimSpace(value), []byte("null")) {
			return voteResponse{}, errors.New("missing storage result")
		}
	}
	var current string
	counts := &voteCounts{}
	if json.Unmarshal(envelope.Result[0], &current) != nil ||
		json.Unmarshal(envelope.Result[1], &counts.Up) != nil ||
		json.Unmarshal(envelope.Result[2], &counts.Down) != nil ||
		(current != "" && current != "up" && current != "down") ||
		counts.Up < 0 || counts.Down < 0 || counts.Up > maxCount || counts.Down > maxCount {
		return voteResponse{}, errors.New("invalid stored vote")
	}
	if vote != "" && current != vote {
		return voteResponse{}, errors.New("storage did not confirm the vote")
	}
	result := voteResponse{Available: true, Counts: counts}
	if current != "" {
		result.Vote = &current
	}
	return result, nil
}

func validEndpoint(endpoint string) bool {
	u, err := url.Parse(endpoint)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
		return false
	}
	// Plain HTTP is useful only for local development and tests. Production
	// credentials must be sent to an HTTPS Redis REST endpoint.
	return u.Scheme == "https" || (u.Scheme == "http" && (u.Hostname() == "127.0.0.1" || u.Hostname() == "localhost" || u.Hostname() == "::1"))
}

func validVoterID(id string) bool {
	if len(id) != 64 {
		return false
	}
	_, err := hex.DecodeString(id)
	return err == nil && strings.ToLower(id) == id
}

func sameOrigin(r *http.Request) bool {
	site := r.Header.Get("Sec-Fetch-Site")
	if site != "" && site != "same-origin" {
		return false
	}
	origin, err := url.Parse(r.Header.Get("Origin"))
	return err == nil && origin.Scheme == requestScheme(r) && strings.EqualFold(origin.Host, r.Host) &&
		origin.User == nil && origin.Path == "" && origin.RawQuery == "" && origin.Fragment == ""
}

func requestScheme(r *http.Request) string {
	if r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https" {
		return "https"
	}
	return "http"
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, voteResponse{Error: message})
}

func writeJSON(w http.ResponseWriter, status int, value voteResponse) {
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
