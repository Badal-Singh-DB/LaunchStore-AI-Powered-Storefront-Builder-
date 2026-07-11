package realtime

import (
	"encoding/json"
	"log"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

// Event is the payload published to subscribers.
type Event struct {
	Type    string                 `json:"type"`
	StoreID string                 `json:"storeId"`
	Payload map[string]interface{} `json:"payload"`
	TS      int64                  `json:"ts"`
}

const (
	writeWait      = 10 * time.Second
	pongWait       = 60 * time.Second
	pingPeriod     = (pongWait * 9) / 10
	maxMessageSize = 4096
)

// Hub fans out events to all subscribers of a given storeID (or "__ALL__").
type Hub struct {
	mu          sync.RWMutex
	storeSubs   map[string]map[*subscriber]struct{}
	allSubs     map[*subscriber]struct{}
}

type subscriber struct {
	conn     *websocket.Conn
	send     chan []byte
	listener chan Event
	storeID  string
}

// NewHub creates an empty hub.
func NewHub() *Hub {
	return &Hub{
		storeSubs: make(map[string]map[*subscriber]struct{}),
		allSubs:   make(map[*subscriber]struct{}),
	}
}

// SubscribeStore returns a channel of events and an unsubscribe func.
func (h *Hub) SubscribeStore(storeID string) (<-chan Event, func()) {
	ch := make(chan Event, 16)
	sub := &subscriber{
		conn:     nil,
		send:     nil,
		storeID:  storeID,
		listener: ch,
	}
	h.mu.Lock()
	if _, ok := h.storeSubs[storeID]; !ok {
		h.storeSubs[storeID] = make(map[*subscriber]struct{})
	}
	h.storeSubs[storeID][sub] = struct{}{}
	h.mu.Unlock()
	return ch, func() {
		h.mu.Lock()
		delete(h.storeSubs[storeID], sub)
		h.mu.Unlock()
		close(ch)
	}
}

// PublishStore sends an event to all subscribers of a store and to global listeners.
func (h *Hub) PublishStore(e Event) {
	if e.StoreID == "" {
		e.StoreID = uuid.NewString()
	}
	e.TS = time.Now().UnixMilli()
	h.broadcast(e)
}

// PublishAll sends an event to global subscribers only.
func (h *Hub) PublishAll(e Event) {
	e.TS = time.Now().UnixMilli()
	h.mu.RLock()
	defer h.mu.RUnlock()
	for sub := range h.allSubs {
		select {
		case sub.listener <- e:
		default:
		}
	}
}

func (h *Hub) broadcast(e Event) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if subs, ok := h.storeSubs[e.StoreID]; ok {
		for sub := range subs {
			select {
			case sub.listener <- e:
			default:
			}
		}
	}
	for sub := range h.allSubs {
		select {
		case sub.listener <- e:
		default:
		}
	}
}

// -- WebSocket attachment --

// Attach upgrades a gorilla/websocket connection and pumps events to it.
func (h *Hub) Attach(conn *websocket.Conn, storeID string) {
	conn.SetReadLimit(maxMessageSize)
	_ = conn.SetReadDeadline(time.Now().Add(pongWait))
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(pongWait))
	})
	sub := &subscriber{conn: conn, send: make(chan []byte, 16), storeID: storeID}
	h.mu.Lock()
	if storeID == "" {
		h.allSubs[sub] = struct{}{}
	} else {
		if _, ok := h.storeSubs[storeID]; !ok {
			h.storeSubs[storeID] = make(map[*subscriber]struct{})
		}
		h.storeSubs[storeID][sub] = struct{}{}
	}
	h.mu.Unlock()

	go h.writePump(sub, conn)
	h.readPump(sub, conn)

	h.mu.Lock()
	if storeID == "" {
		delete(h.allSubs, sub)
	} else {
		delete(h.storeSubs[storeID], sub)
	}
	h.mu.Unlock()
}

func (h *Hub) readPump(sub *subscriber, conn *websocket.Conn) {
	defer conn.Close()
	for {
		if _, _, err := conn.ReadMessage(); err != nil {
			return
		}
	}
}

func (h *Hub) writePump(sub *subscriber, conn *websocket.Conn) {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		conn.Close()
	}()
	for {
		select {
		case msg, ok := <-sub.send:
			_ = conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				_ = conn.WriteMessage(websocket.CloseMessage, nil)
				return
			}
			if err := conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				log.Printf("ws write: %v", err)
				return
			}
		case <-ticker.C:
			_ = conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

// Push sends an event to a single subscriber's send channel.
func (h *Hub) Push(sub *subscriber, e Event) {
	b, err := json.Marshal(e)
	if err != nil {
		return
	}
	select {
	case sub.send <- b:
	default:
	}
}
