import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { WebSocket } from "ws";
import { startServer } from "./startServer.mjs";

async function connect(url, options) {
   const ws = new WebSocket(url, options);
   const queue = [];
   ws.on("message", (payload) => queue.push(JSON.parse(payload)));
   await once(ws, "open");
   return {
      ws,
      send(data) { ws.send(JSON.stringify(data)); },
      async next(action) {
         const end = Date.now() + 3000;
         do {
            const index = queue.findIndex((message) => message.action === action);
            if (index >= 0) return queue.splice(index, 1)[0];
            await new Promise((resolve) => setTimeout(resolve, 10));
         } while (Date.now() < end);
         assert.fail(`No se recibió ${action}. Mensajes: ${queue.map((message) => message.action).join(", ")}`);
      },
      async close() {
         const closed = once(ws, "close");
         ws.close();
         await closed;
      }
   };
}

async function enter(url, code, role, adminKey, options) {
   const client = await connect(url, options);
   client.send({ action: "joinRoom", code, role, adminKey });
   return client;
}

test("La sala conserva la partida con cero clientes y tras reiniciar el servidor", { timeout: 20000 }, async () => {
   const directory = await mkdtemp(join(tmpdir(), "mxdj-protocol-"));
   let server = await startServer(directory, { heartbeat: 100 });
   try {
      const lobby = await connect(server.url);
      lobby.send({ action: "createRoom" });
      const { code, adminKey } = await lobby.next("roomCreated");
      assert.match(adminKey, /^[a-f0-9]{64}$/);
      const panel = await enter(server.url, code, "panel", adminKey);
      const board = await enter(server.url, code, "tablero");
      const red = await enter(server.url, code, "control/1", undefined, { autoPong: false });
      const blue = await enter(server.url, code, "control/2");
      const unauthorized = await enter(server.url, code, "panel");
      const redDisconnected = once(red.ws, "close");
      for (const client of [panel, board, red, blue]) {
         const joined = await client.next("syncAll");
         assert.equal(joined.state.ronda.activa, false);
         assert.equal(joined.adminKey, undefined);
      }
      assert.equal((await unauthorized.next("error")).code, "PANEL_KEY");
      board.send({ action: "closeRoom", room: code });
      assert.equal((await board.next("error")).code, "PANEL_ONLY");

      let roundId = null;
      async function edit(client, action, fields = {}) {
         client.send({ action, room: code, roundId, ...fields });
         return client.next("state");
      }

      const preguntas = Array.from({ length: 2 }, (_, idx) => ({
         texto: `Pregunta ${idx + 1}`, respuestas: [70, 20, 10].map((puntos) => ({ texto: String(puntos), puntos }))
      }));
      await edit(panel, "updateQuestions", { preguntas, banco: { id: "prueba", nombre: "Prueba" } });
      await edit(panel, "updateTeamName", { team: "e1", name: "ROJOS" });
      await edit(panel, "updateTeamName", { team: "e2", name: "AZULES" });
      await edit(panel, "updateTeamScore", { team: "e1", score: 45 });
      await redDisconnected;

      let state = (await edit(panel, "setQuestion", { questionIdx: 0 })).state;
      roundId = state.ronda.id;
      blue.send({ action: "press", room: code, team: 1, roundId });
      blue.send({ action: "press", room: code, team: 2, roundId: roundId - 1 });
      blue.send({ action: "press", room: code, team: 2, roundId });
      state = (await panel.next("state")).state;
      assert.equal(state.equipoActivo, 2);
      const beforeRelease = state;
      blue.send({ action: "clearActiveTeam", room: code, team: 2, roundId });
      assert.equal((await blue.next("error")).code, "PANEL_ONLY");
      state = (await edit(panel, "clearActiveTeam", { team: 2 })).state;
      assert.equal(state.equipoActivo, null);
      assert.equal(state.bloqueoHasta, null);
      assert.deepEqual(state.ronda, beforeRelease.ronda);
      assert.deepEqual(state.equipos, beforeRelease.equipos);

      await edit(panel, "activarMuerteSubita");
      const activation = await edit(panel, "activateTeam", { team: 1 });
      assert.deepEqual(activation.effect.sounds, ["botonazo"]);
      const beforeSuddenRelease = activation.state;
      state = (await edit(panel, "clearActiveTeam", { team: 1 })).state;
      assert.equal(state.ronda.muerteSubita, true);
      assert.deepEqual(state.ronda, beforeSuddenRelease.ronda);
      assert.deepEqual(state.equipos, beforeSuddenRelease.equipos);
      assert.equal(state.equipoActivo, null);
      assert.equal(state.bloqueoHasta, null);

      blue.send({ action: "press", room: code, team: 2, roundId });
      assert.equal((await panel.next("state")).state.equipoActivo, 2);
      const replacement = await enter(server.url, code, "control/1");
      assert.equal((await replacement.next("syncAll")).state.equipoActivo, 2);
      replacement.send({ action: "press", room: code, team: 1, roundId });

      const firstReveal = await edit(panel, "setAnswer", { questionIdx: 0, answerIdx: 0 });
      await edit(panel, "markError", { slot: 1 });
      await edit(panel, "markError", { slot: 2 });
      state = (await edit(panel, "markError", { slot: 3 })).state;
      assert.equal(state.ronda.enRobo, true);
      assert.equal(state.equipoActivo, 1);
      panel.send({ action: "clearActiveTeam", room: code, team: 1, roundId });
      await edit(panel, "showInstructions", { visible: true });
      const { revision, state: expected } = await edit(panel, "contador", { activar: true });
      for (const client of [lobby, panel, board, blue, replacement, unauthorized]) await client.close();

      await server.stop();
      server = await startServer(directory);
      const newPanel = await enter(server.url, code, "panel", adminKey);
      const newBoard = await enter(server.url, code, "tablero");
      const restored = await newPanel.next("syncAll");
      const restoredBoard = await newBoard.next("syncAll");
      assert.equal(restored.revision, revision);
      assert.deepEqual(restored.state, { ...expected, preguntas });
      assert.deepEqual(restoredBoard.state, restored.state);
      assert.ok(restored.state.contadorHasta > restored.serverTime);
      assert.equal(restored.state.equipos[2].errores, 3);
      assert.equal(restored.state.ronda.acumulado, 70);
      assert.deepEqual(restored.state.ronda.reveladas, { "0-0": firstReveal.serverTime + 2000 });
      assert.deepEqual(restored.state.preguntasEnviadas, [0]);

      const win = await edit(newPanel, "setAnswer", { questionIdx: 0, answerIdx: 1 });
      state = win.state;
      assert.deepEqual(win.effect.sounds, ["correcto"]);
      assert.equal(state.celebracion.tipo, "ronda");
      assert.equal(state.celebracion.puntos, 90);
      assert.equal(state.celebracion.desde, win.serverTime + 3500);
      assert.ok(state.celebracion.desde > state.ronda.reveladas["0-1"]);
      const boardDuringReveal = await enter(server.url, code, "tablero");
      assert.deepEqual((await boardDuringReveal.next("syncAll")).state.celebracion, state.celebracion);
      await boardDuringReveal.close();
      assert.equal(state.equipos[1].puntos, 135);
      assert.equal(state.ronda.activa, false);
      newPanel.send({ action: "setAnswer", room: code, roundId, questionIdx: 0, answerIdx: 1 });
      state = (await edit(newPanel, "darVictoria", { team: 1 })).state;
      assert.equal(state.equipos[1].puntos, 135);
      assert.equal(state.teamVictoria, 1);
      // Crear otra sala y cambiar de pantalla no afecta el estado de una sala existente.
      const extra = await connect(server.url);
      extra.send({ action: "createRoom" });
      const extraRoom = await extra.next("roomCreated");
      assert.notEqual(extraRoom.code, code);
      assert.equal((await extra.next("syncAll")).state.equipos[1].puntos, 0);
      extra.send({ action: "joinRoom", code, role: "tablero" });
      assert.equal((await extra.next("syncAll")).state.equipos[1].puntos, 135);
      await extra.close();

      const offline = await enter(server.url, code, "control/2");
      assert.equal((await offline.next("syncAll")).state.teamVictoria, 1);
      await offline.close();
      newPanel.send({ action: "closeRoom", room: code });
      await Promise.all([newPanel.next("goToLobby"), newBoard.next("goToLobby")]);

      await server.stop();
      server = await startServer(directory);
      const late = await enter(server.url, code, "control/2");
      assert.equal((await late.next("error")).code, "ROOM_CLOSED");
      await late.close();
   } finally {
      await server.stop();
      await rm(directory, { recursive: true, force: true });
   }
});
