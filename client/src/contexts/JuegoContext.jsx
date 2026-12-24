import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import useSound from "../hooks/useSound";
import Toast from "../utils/Toast";
import { roomPath } from "../utils/roomPath";
import env from "../const/env";

const JuegoContext = createContext();
const HEARTBEAT_MS = 3000;
const TIMEOUT_MS = 9000;
const LAST_SCREEN = "mxdj:last-screen";

function panelKey(code) {
   return `mxdj:panel:${code}`;
}

function storage(key, value) {
   try {
      if (value === undefined) return localStorage.getItem(key);
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
   } catch {
      // El enlace privado también funciona cuando el navegador deshabilita localStorage.
   }
   return null;
}

const emptyTeam = { nombre: "", puntos: 0, errores: 0, esperandoError: false };
const emptyRound = { activa: false, preguntaIdx: null, acumulado: 0, jugadas: 0, reveladas: {}, enRobo: false, unoVsUno: false, muerteSubita: false };

export function JuegoContextProvider({ children }) {
   const { pathname, search } = useLocation();
   const navigate = useNavigate();
   const role = pathname.slice(1);
   const params = new URLSearchParams(search);
   const routeCode = params.get("room")?.toUpperCase();
   const routeKey = role === "panel" && routeCode ? params.get("key") || storage(panelKey(routeCode)) : null;
   const isGameScreen = ["panel", "tablero", "control/1", "control/2"].includes(role);
   const [socketReady, setSocketReady] = useState(false);
   const [wsError, setWsError] = useState(null);
   const [membership, setMembership] = useState(null);
   const [snapshot, setSnapshot] = useState(null);
   const [resumePath, setResumePath] = useState(() => storage(LAST_SCREEN));
   const [animX, setAnimX] = useState({});
   const [clockOffset, setClockOffset] = useState(0);
   const [, tick] = useState(0);
   const socketRef = useRef(null);
   const desired = useRef(null);
   const joined = useRef(null);
   const receivedState = useRef(null);
   const createdKey = useRef(null);
   const animationTimers = useRef({});
   const lastCelebrationSound = useRef(null);
   const {
      enabled: audioActivo, starting: activandoAudio, volume: volumenAudio, changeVolume: cambiarVolumen,
      toggle, play, stop, stopAll
   } = useSound(role);

   const clearEffects = useCallback(() => {
      for (const timer of Object.values(animationTimers.current)) clearTimeout(timer);
      animationTimers.current = {};
      setAnimX({});
      stopAll();
   }, [stopAll]);

   async function cambiarAudio() {
      if (await toggle() === false) Toast.Error("No se pudo reproducir el audio de prueba. Intenta activarlo de nuevo.");
   }

   const sendJoin = useCallback(() => {
      if (desired.current && socketRef.current?.readyState === WebSocket.OPEN) {
         socketRef.current.send(JSON.stringify({ action: "joinRoom", ...desired.current }));
      }
   }, []);

   const join = useCallback((code, nextRole, adminKey) => {
      const current = desired.current;
      if (current?.code === code && current.role === nextRole && current.adminKey === adminKey) return;
      if (current?.code !== code) {
         receivedState.current = null;
         setSnapshot(null);
         clearEffects();
      }
      desired.current = { code, role: nextRole, adminKey };
      joined.current = null;
      setMembership(null);
      setWsError(null);
      sendJoin();
   }, [clearEffects, sendJoin]);

   useEffect(() => {
      if (isGameScreen && routeCode) join(routeCode, role, routeKey);
   }, [isGameScreen, routeCode, role, routeKey, join]);

   const playEffect = useCallback((effect) => {
      if (!effect) return;
      for (const name of effect.sounds) play(name);
      if (effect.error) {
         const key = effect.error;
         clearTimeout(animationTimers.current[key]);
         setAnimX((previous) => ({ ...previous, [key]: true }));
         animationTimers.current[key] = setTimeout(() => {
            setAnimX((previous) => ({ ...previous, [key]: false }));
         }, 2000);
      }
   }, [play]);

   const forgetClosedRoom = useCallback((code) => {
      storage(panelKey(code), null);
      const last = storage(LAST_SCREEN);
      if (last && new URLSearchParams(last.split("?")[1]).get("room") === code) {
         storage(LAST_SCREEN, null);
         setResumePath(null);
      }
      desired.current = null;
      joined.current = null;
      receivedState.current = null;
      setMembership(null);
      setSnapshot(null);
      setWsError(null);
      clearEffects();
      navigate("/", { replace: true, state: { closedRoom: code } });
   }, [clearEffects, navigate]);

   // HashRouter puede cambiar la identidad de navigate al cambiar de pantalla.
   const closeRoomRef = useRef(forgetClosedRoom);
   useEffect(() => { closeRoomRef.current = forgetClosedRoom; }, [forgetClosedRoom]);

   useEffect(() => {
      let socket;
      let retry;
      let disposed = false;
      let lastMessage = 0;

      function disconnect() {
         const previous = socket;
         socket = null;
         socketRef.current = null;
         if (previous) previous.close();
         joined.current = null;
         setMembership(null);
         setSocketReady(false);
      }

      function reconnect() {
         disconnect();
         clearTimeout(retry);
         if (!disposed) retry = setTimeout(connect, 1200);
      }

      function connect() {
         if (disposed || socket) return;
         const current = new WebSocket(env.VITE_WS_URL);
         socket = current;
         socketRef.current = current;
         lastMessage = Date.now();
         current.onopen = () => {
            if (current !== socket) return;
            lastMessage = Date.now();
            setSocketReady(true);
            sendJoin();
         };
         current.onmessage = ({ data: payload }) => {
            if (current !== socket) return;
            lastMessage = Date.now();
            const data = JSON.parse(payload);
            const target = desired.current;
            switch (data.action) {
               case "roomCreated":
                  createdKey.current = { code: data.code, adminKey: data.adminKey };
                  storage(panelKey(data.code), data.adminKey);
                  desired.current = { code: data.code, role: "lobby", adminKey: null };
                  break;
               case "syncAll": {
                  if (data.code !== target?.code || data.role !== target.role) break;
                  const key = data.role === "panel" ? target.adminKey : createdKey.current?.code === data.code ? createdKey.current.adminKey : storage(panelKey(data.code));
                  if (key) storage(panelKey(data.code), key);
                  const screen = { code: data.code, role: data.role, adminKey: key };
                  joined.current = screen;
                  receivedState.current = { ...data.state, revision: data.revision };
                  setSnapshot(receivedState.current);
                  setClockOffset(data.serverTime - Date.now());
                  setMembership(screen);
                  setWsError(null);
                  if (data.role !== "lobby" || key) {
                     const path = roomPath(data.role === "lobby" ? "panel" : data.role, data.code, key);
                     storage(LAST_SCREEN, path);
                     setResumePath(path);
                  }
                  break;
               }
               case "state":
                  if (data.code !== joined.current?.code || data.revision <= receivedState.current.revision) break;
                  receivedState.current = { ...receivedState.current, ...data.state, revision: data.revision };
                  setSnapshot(receivedState.current);
                  setClockOffset(data.serverTime - Date.now());
                  playEffect(data.effect);
                  break;
               case "effect":
                  if (data.code === joined.current?.code) playEffect(data.effect);
                  break;
               case "goToLobby":
                  if (data.code === target?.code) closeRoomRef.current(data.code);
                  break;
               case "error":
                  if (["ROOM_MISSING", "ROOM_CLOSED", "PANEL_KEY"].includes(data.code) && data.room === target?.code) {
                     if (data.code === "ROOM_CLOSED") {
                        closeRoomRef.current(data.room);
                     } else {
                        setWsError(data.message);
                     }
                  } else if (data.code === "SAVE_FAILED" && !target) {
                     setWsError(data.message);
                  } else {
                     Toast.Error(data.message);
                  }
                  break;
            }
         };
         current.onclose = current.onerror = () => {
            if (current === socket) reconnect();
         };
      }

      function ping() {
         if (!socket) return connect();
         if (Date.now() - lastMessage > TIMEOUT_MS) return reconnect();
         if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ action: "ping" }));
      }

      function wake() {
         if (document.visibilityState === "visible") ping();
      }

      function online() {
         clearTimeout(retry);
         disconnect();
         connect();
      }

      connect();
      const heartbeat = setInterval(ping, HEARTBEAT_MS);
      window.addEventListener("online", online);
      window.addEventListener("offline", reconnect);
      window.addEventListener("pageshow", wake);
      document.addEventListener("visibilitychange", wake);
      return () => {
         disposed = true;
         clearInterval(heartbeat);
         clearTimeout(retry);
         window.removeEventListener("online", online);
         window.removeEventListener("offline", reconnect);
         window.removeEventListener("pageshow", wake);
         document.removeEventListener("visibilitychange", wake);
         disconnect();
         clearEffects();
      };
   }, [clearEffects, playEffect, sendJoin]);

   const now = Date.now() + clockOffset;
   const contadorActivo = (snapshot?.contadorHasta ?? 0) > now;
   const equipoActivo = snapshot?.equipoActivo ?? null;
   const equipoBloqueado = equipoActivo &&
      ((snapshot?.bloqueoHasta ?? 0) > now || snapshot?.ronda.enRobo) ? 3 - equipoActivo : null;
   const celebracionPendiente = snapshot?.celebracion?.hasta > now ? snapshot.celebracion : null;
   const celebracion = celebracionPendiente && (celebracionPendiente.desde ?? 0) <= now ? celebracionPendiente : null;
   const celebrandoRonda = celebracionPendiente?.tipo === "ronda";
   const ronda = snapshot?.ronda ?? emptyRound;
   const mostrarPuntosSinAsignar = !celebrandoRonda && !ronda.activa && ronda.puntosSinAsignar != null;
   const acumuladoRonda = celebrandoRonda ? celebracionPendiente.puntos ?? 0 : ronda.puntosSinAsignar ?? ronda.acumulado;
   const celebrationSound = celebracion && (role === "tablero" || role === "panel") && membership?.code === routeCode
      ? `${routeCode}:${celebracion.hasta}` : null;

   useEffect(() => {
      if (!celebrationSound || lastCelebrationSound.current === celebrationSound) return;
      lastCelebrationSound.current = celebrationSound;
      play("triunfo");
   }, [celebrationSound, play]);

   const showSuddenDeath = snapshot?.ronda.muerteSubita && (snapshot?.ronda.muerteSubitaHasta ?? 0) > now;
   const puntosPendientes = role === "tablero" && Object.values(snapshot?.ronda.reveladas ?? {}).some((desde) => desde > now);
   const isTimed = contadorActivo || Boolean(celebracionPendiente) || puntosPendientes || showSuddenDeath || (snapshot?.bloqueoHasta ?? 0) > now;
   useEffect(() => {
      if (!isTimed) return;
      const timer = setInterval(() => tick((value) => value + 1), 250);
      return () => clearInterval(timer);
   }, [isTimed]);

   useEffect(() => {
      if (!contadorActivo) stop("temporizador");
   }, [contadorActivo, stop]);

   const send = useCallback((data) => {
      const socket = socketRef.current;
      const room = joined.current;
      if (!room || socket?.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ ...data, room: room.code, roundId: receivedState.current?.ronda.id }));
   }, []);

   function crearSala() {
      if (socketRef.current?.readyState !== WebSocket.OPEN) return false;
      desired.current = null;
      joined.current = null;
      setMembership(null);
      setWsError(null);
      socketRef.current.send(JSON.stringify({ action: "createRoom" }));
      return true;
   }

   return (
      <JuegoContext.Provider value={{
         MAX_ERRORES: 3,
         PREGUNTAS: snapshot?.preguntas ?? [],
         banco: snapshot?.banco,
         wsReady: isGameScreen ? membership?.code === routeCode && membership?.role === role : socketReady,
         wsError,
         roomCode: membership?.code,
         adminKey: membership?.adminKey,
         resumePath,
         crearSala,
         unirseaSala: (code) => join(code.toUpperCase(), "lobby", null),
         send,
         equipos: snapshot?.equipos ?? { 1: emptyTeam, 2: emptyTeam },
         ronda,
         preguntasEnviadas: snapshot?.preguntasEnviadas ?? [],
         juegoIniciado: snapshot?.juegoIniciado ?? false,
         instruccionesVisibles: snapshot?.instruccionesVisibles ?? false,
         equipoActivo,
         equipoBloqueado,
         animX,
         celebracion,
         celebrandoRonda,
         acumuladoRonda,
         mostrarPuntosSinAsignar,
         horaServidor: now,
         showSuddenDeath,
         teamVictoria: snapshot?.teamVictoria,
         audioActivo,
         activandoAudio,
         cambiarAudio,
         volumenAudio,
         cambiarVolumen,
         contadorActivo,
         tiempoRestante: contadorActivo ? Math.ceil((snapshot.contadorHasta - now) / 1000) : 0
      }}>
         {children}
      </JuegoContext.Provider>
   );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useJuegoContext() {
   return useContext(JuegoContext);
}
