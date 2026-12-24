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

   const finalAnswer = { action: "setAnswer", questionIdx: 0, answerIdx: 1 };
   const revealed = action(finalAnswer, 18000);
   assert.deepEqual(revealed.state.ronda, { ...state.ronda, puntosSinAsignar: 20, reveladas: { "0-0": 3000, "0-1": 20000 } });
   assert.deepEqual(revealed.state.equipos, state.equipos);
   assert.deepEqual(revealed.state.celebracion, state.celebracion);
   assert.deepEqual(revealed.effect.sounds, ["correcto"]);
   const duplicate = action(finalAnswer, 19000);
   assert.equal(duplicate.state, revealed.state);
   assert.deepEqual(duplicate.effect.sounds, []);
   const { state: lastReveal, effect: lastEffect } = action({ ...finalAnswer, answerIdx: 2 }, 19500);
   assert.equal(lastReveal.ronda.reveladas["0-2"], 21500);
   assert.equal(lastReveal.ronda.puntosSinAsignar, 30);
   assert.equal(lastReveal.ronda.acumulado, 0);
   assert.deepEqual(lastEffect.sounds, ["correcto"]);
   assert.deepEqual(lastReveal.equipos, state.equipos);
   assert.deepEqual(lastReveal.celebracion, state.celebracion);
   const nextRound = action({ action: "setQuestion", questionIdx: 1 }, 20000).state;
   assert.equal(nextRound.ronda.puntosSinAsignar, null);
   assert.deepEqual(nextRound.equipos[1].puntos, 70);
});

test("La victoria manual tiene celebración inmediata", () => {
   const action = playRound();
   const { state } = action({ action: "darVictoria", team: 2 }, 10000);
   assert.deepEqual(state.celebracion, { tipo: "victoria", team: 2, desde: 10000, hasta: 19350 });
});
