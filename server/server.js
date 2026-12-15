import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { applyGameAction, initialState } from "./game.js";

const dataDir = process.env.MXDJ_ROOMS_DIR || fileURLToPath(new URL("./.rooms/", import.meta.url));
const heartbeatMs = Number(process.env.MXDJ_HEARTBEAT_MS || 5000);
const rooms = new Map();
const roundActions = new Set(["press", "activateTeam", "clearActiveTeam", "setAnswer", "markError", "activarMuerteSubita"]);
mkdirSync(dataDir, { recursive: true });
for (const file of readdirSync(dataDir)) {
   if (/^[A-Z0-9]{4}\.json$/.test(file)) {
      const record = JSON.parse(readFileSync(join(dataDir, file), "utf8"));
      rooms.set(file.slice(0, 4), { ...record, clients: new Set() });
   }
}

function saveRoom(code, record) {
   const { clients, ...stored } = record;
   const file = join(dataDir, `${code}.json`);
   writeFileSync(`${file}.tmp`, JSON.stringify(stored), { mode: 0o600, flush: true });
   renameSync(`${file}.tmp`, file);
   rooms.set(code, record);
}

function createCode() {
   const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
   if (rooms.size >= chars.length ** 4) throw new Error("Se agotaron los códigos de sala");
   let code;
   do {
      code = Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join("");
   } while (rooms.has(code));
   return code;
}

function send(ws, message) {
   if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function broadcast(room, message) {
   const payload = JSON.stringify(message);
   for (const ws of room.clients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(payload);
   }
}

function error(ws, code, message, room) {
   send(ws, { action: "error", code, message, room });
}

function detach(ws) {
   rooms.get(ws.roomCode)?.clients.delete(ws);
   ws.roomCode = null;
   ws.role = null;
}

function attach(ws, room, code, role) {
   detach(ws);
   ws.roomCode = code;
   ws.role = role;
   room.clients.add(ws);
   send(ws, { action: "syncAll", code, role, revision: room.revision, state: room.state, serverTime: Date.now() });
}

const wss = new WebSocketServer({ port: Number(process.env.PORT ?? 3001), maxPayload: 4 * 1024 * 1024 });

wss.on("connection", (ws) => {
   ws.alive = true;
   ws.on("pong", () => { ws.alive = true; });
   ws.on("error", (err) => console.error("WebSocket:", err.message));
   ws.on("close", () => detach(ws));
   ws.on("message", (msg) => {
      let data;
      try {
         data = JSON.parse(msg.toString());
      } catch {
         return error(ws, "INVALID", "Formato inválido");
      }
      if (typeof data?.action !== "string") return;
      try {
         if (data.action === "ping") return send(ws, { action: "pong" });
         if (data.action === "createRoom") {
            const code = createCode();
            const adminKey = randomBytes(32).toString("hex");
            const room = { adminKey, revision: 0, state: initialState(), clients: new Set() };
            saveRoom(code, room);
            send(ws, { action: "roomCreated", code, adminKey });
            return attach(ws, room, code, "lobby");
         }

         if (data.action === "joinRoom") {
            detach(ws);
            const code = typeof data.code === "string" ? data.code.toUpperCase() : "";
            const room = rooms.get(code);
            if (!room) return error(ws, "ROOM_MISSING", "Sala no encontrada", code);
            if (room.closed) return error(ws, "ROOM_CLOSED", "El panel cerró la sala", code);
            if (!["lobby", "panel", "tablero", "control/1", "control/2"].includes(data.role)) {
               return error(ws, "INVALID_ROLE", "Pantalla inválida", code);
            }
            if (data.role === "panel" && data.adminKey !== room.adminKey) {
               return error(ws, "PANEL_KEY", "Abre el enlace privado del panel para administrar esta sala", code);
            }
            return attach(ws, room, code, data.role);
         }

         const room = rooms.get(ws.roomCode);
         if (!room || room.closed || data.room !== ws.roomCode) return;
         if (data.action === "press") {
            if (ws.role !== "tablero" && ws.role !== `control/${data.team}`) return;
         } else if (ws.role !== "panel") {
            return error(ws, "PANEL_ONLY", "Esta acción requiere el panel", ws.roomCode);
         }

         if (data.action === "closeRoom") {
            saveRoom(ws.roomCode, { closed: true, clients: new Set() });
            broadcast(room, { action: "goToLobby", code: ws.roomCode });
            for (const client of room.clients) detach(client);
            return;
         }

         if (roundActions.has(data.action) && data.roundId !== room.state.ronda.id) return;
         const now = Date.now();
         const revision = room.revision + 1;
         const { state, effect } = applyGameAction(room.state, data, now, revision);
         if (state === room.state) {
            if (effect.sounds.length) broadcast(room, { action: "effect", code: ws.roomCode, effect });
            if (data.action === "updateQuestions") error(ws, "INVALID_BANK", "No se pudo cambiar el banco de preguntas", ws.roomCode);
            return;
         }

         saveRoom(ws.roomCode, { ...room, state, revision });
         const { preguntas, ...snapshot } = state;
         if (preguntas !== room.state.preguntas) snapshot.preguntas = preguntas;
         broadcast(room, { action: "state", code: ws.roomCode, state: snapshot, effect, revision, serverTime: now });
      } catch (err) {
         console.error("No se pudo guardar o procesar la sala:", err);
         error(ws, "SAVE_FAILED", "No se confirmó el cambio en el servidor. Inténtalo de nuevo.", ws.roomCode);
      }
   });
});

const heartbeat = setInterval(() => {
   for (const ws of wss.clients) {
      if (!ws.alive) {
         ws.terminate();
         continue;
      }
      ws.alive = false;
      ws.ping();
   }
}, heartbeatMs);
wss.on("close", () => clearInterval(heartbeat));
wss.on("listening", () => console.log(`Servidor WebSocket en el puerto ${wss.address().port}`));
