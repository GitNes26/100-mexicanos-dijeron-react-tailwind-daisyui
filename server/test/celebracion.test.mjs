import assert from "node:assert/strict";
import { test } from "node:test";
import { applyGameAction, initialState } from "../game.js";

function playRound() {
   const preguntas = [
      { texto: "Primera", respuestas: [70, 20, 10].map((puntos) => ({ texto: String(puntos), puntos })) },
      { texto: "Segunda", respuestas: [{ texto: "Única", puntos: 100 }] }
   ];
   let state = initialState(preguntas);
   let revision = 0;
   function action(data, now = 1000) {
      const result = applyGameAction(state, data, now, ++revision);
      state = result.state;
      return result;
   }

   action({ action: "setQuestion", questionIdx: 0 });
   action({ action: "press", team: 1 });
   action({ action: "setAnswer", questionIdx: 0, answerIdx: 0 });
   return action;
}

test("La última respuesta se muestra antes de celebrar el tablero completo", () => {
   const action = playRound();
   action({ action: "setAnswer", questionIdx: 0, answerIdx: 1 });
   const { state, effect } = action({ action: "setAnswer", questionIdx: 0, answerIdx: 2 }, 10000);
   assert.equal(state.ronda.activa, false);
   assert.equal(state.equipos[1].puntos, 100);
   assert.equal(state.ronda.reveladas["0-2"], 12000);
   assert.deepEqual(effect.sounds, ["correcto"]);
   assert.deepEqual(state.celebracion, { tipo: "ronda", team: 1, puntos: 100, desde: 13500, hasta: 18050 });
   assert.equal(action({ action: "setQuestion", questionIdx: 1 }, 13000).state, state);
   assert.equal(action({ action: "setQuestion", questionIdx: 1 }, 18050).state.ronda.preguntaIdx, 1);
});

test("Un robo fallido muestra la X antes de celebrar el equipo que conserva los puntos", () => {
   const action = playRound();
   for (const slot of [1, 2, 3]) action({ action: "markError", slot });
   const { state, effect } = action({ action: "markError", slot: 0 }, 10000);
   assert.equal(state.ronda.activa, false);
   assert.equal(state.equipos[1].puntos, 70);
   assert.deepEqual(effect, { sounds: ["incorrecto"], error: "ind" });
   assert.deepEqual(state.celebracion, { tipo: "ronda", team: 1, puntos: 70, desde: 12200, hasta: 16750 });
});

test("La victoria manual tiene celebración inmediata", () => {
   const action = playRound();
   const { state } = action({ action: "darVictoria", team: 2 }, 10000);
   assert.deepEqual(state.celebracion, { tipo: "victoria", team: 2, desde: 10000, hasta: 19350 });
});
