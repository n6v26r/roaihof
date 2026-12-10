package handler

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

type fakeRedis struct {
	mu    sync.Mutex
	votes map[string]string
	up    int64
	down  int64
}

func newTestHandler(t *testing.T) (*voteHandler, *fakeRedis) {
	t.Helper()
	store := &fakeRedis{votes: make(map[string]string)}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("Authorization") != "Bearer test-token" || r.Header.Get("Content-Type") != "application/json" {
			t.Errorf("unexpected storage request: %s %v", r.Method, r.Header)
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		var command []json.RawMessage
		if json.NewDecoder(r.Body).Decode(&command) != nil || len(command) != 7 {
			t.Error("expected exactly one EVAL command with two keys and two arguments")
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		var verb, script, countKey, voterKey, id, next string
		_ = json.Unmarshal(command[0], &verb)
		_ = json.Unmarshal(command[1], &script)
		_ = json.Unmarshal(command[3], &countKey)
		_ = json.Unmarshal(command[4], &voterKey)
		_ = json.Unmarshal(command[5], &id)
		_ = json.Unmarshal(command[6], &next)
		if verb != "EVAL" || script != voteScript || string(command[2]) != "2" || countKey != countsKey || voterKey != votersKey || !validVoterID(id) {
			t.Error("incorrect atomic Redis command")
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		store.mu.Lock()
		defer store.mu.Unlock()
		previous := store.votes[id]
		if next != "" && next != previous {
			if previous == "up" {
				store.up--
			} else if previous == "down" {
				store.down--
			}
			if next == "up" {
				store.up++
			} else {
				store.down++
			}
			store.votes[id] = next
			previous = next
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"result": []any{previous, store.up, store.down}})
	}))
	t.Cleanup(server.Close)
	return &voteHandler{endpoint: server.URL, token: "test-token", client: redisClient}, store
}

func request(t *testing.T, h http.Handler, method, body string, cookie *http.Cookie) (*httptest.ResponseRecorder, voteResponse) {
	t.Helper()
	r := httptest.NewRequest(method, "https://example.test/api/theme-vote", strings.NewReader(body))
	r.Header.Set("Origin", "https://example.test")
	r.Header.Set("Sec-Fetch-Site", "same-origin")
	r.Header.Set("Content-Type", "application/json")
	if cookie != nil {
		r.AddCookie(cookie)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	var result voteResponse
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatalf("response was not JSON: %v", err)
	}
	if w.Header().Get("Cache-Control") != "no-store" {
		t.Error("vote response must not be cached")
	}
	return w, result
}

func TestAnonymousVoteCanBeRepeatedAndChanged(t *testing.T) {
	h, _ := newTestHandler(t)
	w, result := request(t, h, http.MethodGet, "", nil)
	if w.Code != http.StatusOK || !result.Available || result.Vote != nil || *result.Counts != (voteCounts{}) {
		t.Fatalf("initial state: %d %s", w.Code, w.Body)
	}
	cookies := w.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatalf("expected one anonymous cookie, got %d", len(cookies))
	}
	cookie := cookies[0]
	if cookie.Name != cookieName || !validVoterID(cookie.Value) || !cookie.HttpOnly || !cookie.Secure || cookie.SameSite != http.SameSiteLaxMode || cookie.Path != cookiePath || cookie.MaxAge != 31536000 {
		t.Fatalf("incorrect cookie attributes: %+v", cookie)
	}
	for _, test := range []struct {
		vote   string
		counts voteCounts
	}{
		{"up", voteCounts{Up: 1}},
		{"up", voteCounts{Up: 1}},
		{"down", voteCounts{Down: 1}},
		{"down", voteCounts{Down: 1}},
		{"up", voteCounts{Up: 1}},
	} {
		w, result = request(t, h, http.MethodPost, fmt.Sprintf(`{"vote":%q}`, test.vote), cookie)
		if w.Code != http.StatusOK || result.Vote == nil || *result.Vote != test.vote || *result.Counts != test.counts {
			t.Fatalf("vote %s: %d %s", test.vote, w.Code, w.Body)
		}
	}
	w, _ = request(t, h, http.MethodGet, "", nil)
	secondCookie := w.Result().Cookies()[0]
	if secondCookie.Value == cookie.Value {
		t.Fatal("different browsers received the same ID")
	}
	_, result = request(t, h, http.MethodPost, `{"vote":"down"}`, secondCookie)
	if *result.Counts != (voteCounts{Up: 1, Down: 1}) {
		t.Fatalf("two browsers: %+v", result.Counts)
	}
	w, result = request(t, h, http.MethodGet, "", cookie)
	if result.Vote == nil || *result.Vote != "up" || len(w.Result().Cookies()) != 0 {
		t.Fatalf("GET should recover this browser's saved vote: %s", w.Body)
	}
}

func TestConcurrentRequestsDoNotDoubleCount(t *testing.T) {
	h, _ := newTestHandler(t)
	w, _ := request(t, h, http.MethodGet, "", nil)
	cookie := w.Result().Cookies()[0]
	var wg sync.WaitGroup
	for i := 0; i < 30; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			w, _ := request(t, h, http.MethodPost, `{"vote":"up"}`, cookie)
			if w.Code != http.StatusOK {
				t.Errorf("concurrent POST: %d", w.Code)
			}
		}()
	}
	wg.Wait()
	_, result := request(t, h, http.MethodGet, "", cookie)
	if *result.Counts != (voteCounts{Up: 1}) {
		t.Fatalf("repeat requests changed aggregate totals: %+v", result.Counts)
	}
}

func TestInvalidRequestsNeverReachStorage(t *testing.T) {
	h := &voteHandler{endpoint: "http://127.0.0.1:1", token: "test-token", client: redisClient}
	for _, test := range []struct {
		name, method, body, origin, site, contentType, cookie string
		status                                                int
	}{
		{"cross origin", "POST", `{"vote":"up"}`, "https://attacker.test", "cross-site", "application/json", "", 403},
		{"same site other origin", "POST", `{"vote":"up"}`, "https://example.test", "same-site", "application/json", "", 403},
		{"missing origin", "POST", `{"vote":"up"}`, "", "same-origin", "application/json", "", 403},
		{"origin path", "POST", `{"vote":"up"}`, "https://example.test/path", "same-origin", "application/json", "", 403},
		{"non JSON", "POST", `{"vote":"up"}`, "https://example.test", "same-origin", "text/plain", "", 415},
		{"invalid vote", "POST", `{"vote":"maybe"}`, "https://example.test", "same-origin", "application/json", "", 400},
		{"vote ID in body", "POST", `{"vote":"up","id":"other"}`, "https://example.test", "same-origin", "application/json", "", 400},
		{"extra JSON", "POST", `{"vote":"up"} {"vote":"down"}`, "https://example.test", "same-origin", "application/json", "", 400},
		{"large body", "POST", `{"vote":"up","extra":"` + strings.Repeat("x", 2000) + `"}`, "https://example.test", "same-origin", "application/json", "", 400},
		{"missing cookie", "POST", `{"vote":"up"}`, "https://example.test", "same-origin", "application/json", "", 428},
		{"malformed cookie", "POST", `{"vote":"up"}`, "https://example.test", "same-origin", "application/json", "other", 428},
		{"wrong method", "DELETE", "", "", "", "", "", 405},
	} {
		t.Run(test.name, func(t *testing.T) {
			r := httptest.NewRequest(test.method, "https://example.test/api/theme-vote", strings.NewReader(test.body))
			r.Header.Set("Origin", test.origin)
			r.Header.Set("Sec-Fetch-Site", test.site)
			r.Header.Set("Content-Type", test.contentType)
			if test.cookie != "" {
				r.AddCookie(&http.Cookie{Name: cookieName, Value: test.cookie})
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != test.status {
				t.Fatalf("want %d, got %d: %s", test.status, w.Code, w.Body)
			}
		})
	}
}

func TestUnavailableStorageNeverReportsSavedVote(t *testing.T) {
	for _, test := range []struct {
		name, body string
		status     int
	}{
		{"HTTP error", `{"error":"secret storage error"}`, 500},
		{"Redis error", `{"error":"invalid script"}`, 200},
		{"malformed JSON", `nope`, 200},
		{"wrong shape", `{"result":["up",1]}`, 200},
		{"wrong vote", `{"result":["down",0,1]}`, 200},
		{"invalid count", `{"result":["up",-1,0]}`, 200},
		{"missing count", `{"result":["up",null,0]}`, 200},
		{"huge count", `{"result":["up",9007199254740992,0]}`, 200},
		{"oversized response", strings.Repeat("x", 16385), 200},
	} {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(test.status)
				_, _ = w.Write([]byte(test.body))
			}))
			defer server.Close()
			h := &voteHandler{endpoint: server.URL, token: "test-token", client: redisClient}
			w, result := request(t, h, http.MethodPost, `{"vote":"up"}`, &http.Cookie{Name: cookieName, Value: strings.Repeat("a", 64)})
			if w.Code != http.StatusServiceUnavailable || result.Available || result.Vote != nil || result.Counts != nil || result.Error != "Voting is temporarily unavailable." {
				t.Fatalf("storage failure reported success or leaked details: %d %s", w.Code, w.Body)
			}
		})
	}
}

func TestConfigurationAndLocalCookie(t *testing.T) {
	for _, name := range []string{"UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"} {
		t.Setenv(name, "")
	}
	w, result := request(t, http.HandlerFunc(Handler), http.MethodGet, "", nil)
	if w.Code != http.StatusServiceUnavailable || result.Available || len(w.Result().Cookies()) != 0 {
		t.Fatalf("missing configuration: %d %s", w.Code, w.Body)
	}
	h, _ := newTestHandler(t)
	t.Setenv("KV_REST_API_URL", h.endpoint)
	t.Setenv("KV_REST_API_TOKEN", h.token)
	r := httptest.NewRequest(http.MethodGet, "http://localhost:5173/api/theme-vote", nil)
	w = httptest.NewRecorder()
	Handler(w, r)
	if w.Code != http.StatusOK || len(w.Result().Cookies()) != 1 || w.Result().Cookies()[0].Secure {
		t.Fatalf("local development cookie/configuration: %d %s", w.Code, w.Body)
	}
	for _, endpoint := range []string{"http://redis.example.test", "https://user:pass@redis.example.test", "https://redis.example.test?token=secret", "https://redis.example.test/other", "file:///tmp/redis"} {
		if validEndpoint(endpoint) {
			t.Errorf("unsafe endpoint accepted: %s", endpoint)
		}
	}
}

// Run the actual production Lua against a disposable Redis when it is available.
// This supplements HTTP contract tests with real concurrent transaction semantics.
func TestLuaTransactionAgainstRedis(t *testing.T) {
	serverPath, err := exec.LookPath("redis-server")
	if err != nil {
		t.Skip("redis-server is not installed")
	}
	cliPath, err := exec.LookPath("redis-cli")
	if err != nil {
		t.Skip("redis-cli is not installed")
	}
	dir := t.TempDir()
	socket := filepath.Join(dir, "redis.sock")
	var logs bytes.Buffer
	server := exec.Command(serverPath, "--port", "0", "--unixsocket", socket, "--unixsocketperm", "700", "--save", "", "--appendonly", "no", "--dir", dir)
	server.Stdout, server.Stderr = &logs, &logs
	if err := server.Start(); err != nil {
		t.Fatalf("start test Redis: %v", err)
	}
	t.Cleanup(func() {
		_ = server.Process.Kill()
		_ = server.Wait()
	})
	deadline := time.Now().Add(3 * time.Second)
	for {
		conn, err := net.DialTimeout("unix", socket, 100*time.Millisecond)
		if err == nil {
			_ = conn.Close()
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("test Redis did not start")
		}
		time.Sleep(10 * time.Millisecond)
	}
	eval := func(id, vote string) []json.RawMessage {
		output, err := exec.Command(cliPath, "-s", socket, "--json", "EVAL", voteScript, "2", countsKey, votersKey, id, vote).CombinedOutput()
		if err != nil {
			t.Errorf("Redis EVAL failed: %v %s", err, output)
			return nil
		}
		var result []json.RawMessage
		if json.Unmarshal(output, &result) != nil || len(result) != 3 {
			t.Errorf("unexpected EVAL result: %s", output)
			return nil
		}
		return result
	}
	assertCounts := func(id, current string, up, down int64) {
		t.Helper()
		result := eval(id, "")
		want, _ := json.Marshal([]any{current, up, down})
		actual, _ := json.Marshal(result)
		if !bytes.Equal(actual, want) {
			t.Errorf("want %s, got %s", want, actual)
		}
	}
	_ = eval("browser-one", "up")
	_ = eval("browser-one", "up")
	assertCounts("browser-one", "up", 1, 0)
	_ = eval("browser-one", "down")
	assertCounts("browser-one", "down", 0, 1)
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = eval("browser-two", "up")
		}()
	}
	wg.Wait()
	assertCounts("browser-two", "up", 1, 1)
	_ = eval("browser-two", "down")
	assertCounts("browser-two", "down", 0, 2)
	// An inconsistent old aggregate must not become negative during correction.
	if output, err := exec.Command(cliPath, "-s", socket, "HSET", countsKey, "down", "0").CombinedOutput(); err != nil {
		t.Fatalf("seed aggregate: %v %s", err, output)
	}
	_ = eval("browser-two", "up")
	assertCounts("browser-two", "up", 1, 0)
}
