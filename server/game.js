import { readFileSync } from "node:fs";

const defaultBank = JSON.parse(readFileSync(new URL("../client/src/data/question-banks/data-torreon-90-2026.json", import.meta.url)));
const ANSWER_POINTS_DELAY_MS = 2000;
const ROUND_CELEBRATION_DELAY_MS = 3500;
const ERROR_CELEBRATION_DELAY_MS = 2200;
const ROUND_CELEBRATION_DURATION_MS = 4550;

const otherTeam = (team) => team === 1 ? 2 : 1;
const blankTeam = () => ({ nombre: "", puntos: 0, errores: 0, esperandoError: false });
const blankRound = (jugadas = 0) => ({
   id: null, activa: false, preguntaIdx: null, acumulado: 0, puntosSinAsignar: null, jugadas, reveladas: {}, enRobo: false, unoVsUno: false, muerteSubita: false
});

export function initialState(preguntas = defaultBank.preguntas, banco = { id: defaultBank.id, nombre: defaultBank.nombre }) {
   return {
      equipos: { 1: blankTeam(), 2: blankTeam() },
      ronda: blankRound(),
      preguntas,
      banco,
      preguntasEnviadas: [],
      juegoIniciado: false,
      instruccionesVisibles: false,
      equipoActivo: null,
      bloqueoHasta: null,
      contadorHasta: null,
      teamVictoria: null,
      celebracion: null
   };
}

function activate(state, team, bloqueoHasta = null) {
   state.equipoActivo = team;
   state.bloqueoHasta = bloqueoHasta;
}

function clearWaiting(state) {
   for (const team of Object.values(state.equipos)) team.esperandoError = false;
}

function steal(state, team, effect) {
   state.ronda.enRobo = true;
   activate(state, team);
   clearWaiting(state);
   effect.sounds.push("robo");
}

function winRound(state, team, desde) {
   const puntos = state.ronda.acumulado;
   state.equipos[team].puntos += puntos;
   Object.assign(state.ronda, { activa: false, acumulado: 0, enRobo: false, unoVsUno: false, muerteSubita: false });
   clearWaiting(state);
   activate(state, null);
   state.contadorHasta = null;
   state.celebracion = { tipo: "ronda", team, puntos, desde, hasta: desde + ROUND_CELEBRATION_DURATION_MS };
}

function reveal(state, index, now, effect) {
   const { ronda, equipoActivo: team } = state;
   const answers = state.preguntas[ronda.preguntaIdx]?.respuestas;
   if (!answers?.[index]) return false;
   if (ronda.activa && !team) {
      effect.sounds.push("RE");
      return false;
   }
   const key = `${ronda.preguntaIdx}-${index}`;
   if (ronda.reveladas[key]) return false;
   ronda.reveladas[key] = now + ANSWER_POINTS_DELAY_MS;
   effect.sounds.push("correcto");

   const points = Number(answers[index].puntos);
   if (!ronda.activa) {
      ronda.puntosSinAsignar = (ronda.puntosSinAsignar ?? 0) + points;
      return true;
   }
   ronda.acumulado += points;
   state.contadorHasta = null;

   if (Object.keys(ronda.reveladas).length === answers.length) {
      winRound(state, team, now + ROUND_CELEBRATION_DELAY_MS);
   } else if (ronda.unoVsUno || ronda.muerteSubita) {
      if (ronda.enRobo) {
         if (points < ronda.acumulado - points) activate(state, otherTeam(team));
         Object.assign(ronda, { unoVsUno: false, muerteSubita: false, enRobo: false });
      } else if (points === Math.max(...answers.map((answer) => Number(answer.puntos)))) {
         clearWaiting(state);
         state.equipos[team].esperandoError = true;
         Object.assign(ronda, { unoVsUno: false, muerteSubita: false });
      } else {
         steal(state, otherTeam(team), effect);
         ronda.muerteSubita = false;
      }
   } else if (ronda.enRobo) {
      winRound(state, points > 0 ? team : otherTeam(team), now + ROUND_CELEBRATION_DELAY_MS);
   }
   return true;
}

function markError(state, slot, now, effect) {
   const { ronda, equipoActivo: team } = state;
   if (slot === 0) {
      effect.error = "ind";
      effect.sounds.push("incorrecto");
      if (!ronda.activa || !team) return false;
      if (ronda.unoVsUno || ronda.muerteSubita) {
         if (ronda.enRobo) {
            const changeTurn = ronda.unoVsUno && Object.keys(ronda.reveladas).length > 0;
            activate(state, changeTurn ? otherTeam(team) : null);
            if (changeTurn) ronda.unoVsUno = false;
            clearWaiting(state);
            Object.assign(ronda, { enRobo: false, muerteSubita: false });
         } else {
            steal(state, otherTeam(team), effect);
         }
         return true;
      }
      if (!ronda.enRobo) return false;
      winRound(state, otherTeam(team), now + ERROR_CELEBRATION_DELAY_MS);
      return true;
   }
   if (!ronda.activa || !team || ![1, 2, 3].includes(slot) || slot !== state.equipos[team].errores + 1) return false;
   state.equipos[team].errores = slot;
   effect.error = `e${team}`;
   effect.sounds.push("incorrecto");
   if (slot === 3) steal(state, otherTeam(team), effect);
   return true;
}

function validQuestions(questions) {
   return Array.isArray(questions) && questions.length > 0 && questions.length <= 1000 && questions.every((question) =>
      typeof question?.texto === "string" && Array.isArray(question.respuestas) && question.respuestas.length > 0 &&
      question.respuestas.length <= 10 && question.respuestas.every((answer) =>
         typeof answer?.texto === "string" && ["number", "string"].includes(typeof answer.puntos) && Number.isFinite(Number(answer.puntos))
      )
   );
}

function applyAction(state, data, now, effect, revision) {
   const { ronda, equipos, celebracion } = state;
   const celebrandoRonda = celebracion?.tipo === "ronda" && celebracion.hasta > now;
   const team = Number(data.team);
   const target = data.team === "e1" ? equipos[1] : data.team === "e2" ? equipos[2] : null;
   switch (data.action) {
      case "updateTeamName":
         if (!target || typeof data.name !== "string") return false;
         target.nombre = data.name.slice(0, 100);
         return true;
      case "updateTeamScore":
         if (!target || !Number.isSafeInteger(data.score)) return false;
         target.puntos = data.score;
         return true;
      case "updateQuestions":
         if (ronda.activa || celebrandoRonda || !validQuestions(data.preguntas)) return false;
         state.preguntas = data.preguntas.map((question) => ({
            ...question,
            respuestas: question.respuestas.map((answer) => ({ ...answer, puntos: Number(answer.puntos) }))
         }));
         state.banco = { id: String(data.banco?.id ?? "personalizado").slice(0, 100), nombre: String(data.banco?.nombre ?? "Personalizado").slice(0, 200) };
         state.preguntasEnviadas = [];
         state.ronda = blankRound(ronda.jugadas);
         return true;
      case "startGame":
         if (state.juegoIniciado || !equipos[1].nombre.trim() || !equipos[2].nombre.trim()) return false;
         state.juegoIniciado = true;
         return true;
      case "setQuestion":
         if (celebrandoRonda || !Number.isInteger(data.questionIdx) || !state.preguntas[data.questionIdx] || state.preguntasEnviadas.includes(data.questionIdx)) return false;
         state.juegoIniciado = true;
         state.ronda = { ...blankRound(ronda.jugadas + 1), id: revision, activa: true, preguntaIdx: data.questionIdx, unoVsUno: true };
         state.preguntasEnviadas.push(data.questionIdx);
         equipos[1].errores = equipos[2].errores = 0;
         clearWaiting(state);
         activate(state, null);
         state.contadorHasta = null;
         state.celebracion = null;
         state.teamVictoria = null;
         effect.sounds.push("aJugar");
         return true;
      case "press":
      case "activateTeam":
         if (!ronda.activa || state.equipoActivo || ![1, 2].includes(team)) return false;
         activate(state, team, now + 5000);
         effect.sounds.push("botonazo");
         return true;
      case "clearActiveTeam":
         if (!ronda.activa || !state.equipoActivo || team !== state.equipoActivo ||
            !(ronda.muerteSubita || (ronda.unoVsUno && !ronda.enRobo))) return false;
         activate(state, null);
         return true;
      case "setAnswer":
         return Number.isInteger(data.answerIdx) && data.questionIdx === ronda.preguntaIdx && reveal(state, data.answerIdx, now, effect);
      case "markError":
         return markError(state, data.slot, now, effect);
      case "activarMuerteSubita":
         if (!ronda.activa) return false;
         ronda.muerteSubita = true;
         ronda.muerteSubitaHasta = now + 5000;
         activate(state, null);
         clearWaiting(state);
         effect.sounds.push("robo");
         return true;
      case "contador":
         state.contadorHasta = data.activar === true ? now + 10000 : null;
         if (state.contadorHasta) effect.sounds.push("temporizador");
         return true;
      case "darVictoria":
         if (![1, 2].includes(team)) return false;
         state.teamVictoria = team;
         state.celebracion = { tipo: "victoria", team, desde: now, hasta: now + 9350 };
         return true;
      case "showInstructions":
         state.instruccionesVisibles = data.visible === true;
         return true;
      case "repetida":
         effect.sounds.push("RE");
         return false;
      default:
         return false;
   }
}

export function applyGameAction(previous, data, now, revision) {
   const effect = { sounds: [] };
   if (data.action === "reset") return { state: initialState(previous.preguntas, previous.banco), effect };

   const state = {
      ...previous,
      equipos: { 1: { ...previous.equipos[1] }, 2: { ...previous.equipos[2] } },
      ronda: { ...previous.ronda, reveladas: { ...previous.ronda.reveladas } },
      preguntasEnviadas: [...previous.preguntasEnviadas]
   };
   return { state: applyAction(state, data, now, effect, revision) ? state : previous, effect };
}

/**
 * Función para pausar la ejecución durante un tiempo determinado
 * @param {number} ms Tiempo en milisegundos
 * @returns {Promise}
 */
export const sleep = (ms) => {
   return new Promise((resolve) => {
      setTimeout(resolve, ms);
   });
};
