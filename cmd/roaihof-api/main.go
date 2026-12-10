// Local API companion for Vite. Production uses the Vercel function directly.
package main

import (
	"log"
	"net/http"
	"time"

	themevote "roaihof/api/theme-vote"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/theme-vote", themevote.Handler)
	server := &http.Server{
		Addr: "127.0.0.1:5174", Handler: mux,
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 5 * time.Second,
		WriteTimeout: 8 * time.Second, IdleTimeout: 30 * time.Second,
	}
	log.Print("Local voting API listening on http://127.0.0.1:5174")
	log.Fatal(server.ListenAndServe())
}
