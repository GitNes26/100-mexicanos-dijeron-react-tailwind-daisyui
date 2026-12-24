import { useCallback, useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import RespuestaCard from "../components/RespuestaCard";
import images from "../const/images";
import EquipoPanel, { BgEquipo } from "../components/EquipoPanel";
import { useJuegoContext } from "../contexts/JuegoContext";
import Celebration from "../components/Celebracion";
import Letrero from "../components/Letrero";
import LoadingScreen from "../components/LoadingScreen";
import AudioToggle from "../components/AudioToggle";
import VersionSistema from "../components/VersionSistema";
import Instrucciones from "./Instrucciones";

export default function Tablero() {
   const [searchParams] = useSearchParams();
   const navigate = useNavigate();
   const roomCode = searchParams.get("room");

   const {
      PREGUNTAS,
      MAX_ERRORES,
      wsReady,
      send,
      wsError,
      equipos,
      ronda,
      equipoActivo,
      equipoBloqueado,
      animX,
      celebracion,
      acumuladoRonda,
      mostrarPuntosSinAsignar,
      horaServidor,
      showSuddenDeath,
      contadorActivo,
      tiempoRestante,
      juegoIniciado,
      instruccionesVisibles
   } = useJuegoContext();

   const [instructionsDismissed, setInstructionsDismissed] = useState(false);

   useEffect(() => {
      if (!instruccionesVisibles) setInstructionsDismissed(false);
   }, [instruccionesVisibles]);

   useEffect(() => {
      if (!wsReady || equipoActivo || !ronda.activa || (instruccionesVisibles && !instructionsDismissed)) return;
      function handler(event) {
         if (event.repeat) return;
         if (event.key === "1" || event.code === "Numpad1") send({ action: "press", team: 1 });
         if (event.key === "2" || event.code === "Numpad2") send({ action: "press", team: 2 });
      }
      window.addEventListener("keydown", handler);
      return () => window.removeEventListener("keydown", handler);
   }, [wsReady, equipoActivo, ronda.activa, instruccionesVisibles, instructionsDismissed, send]);

   const onCloseInstructions = useCallback(() => setInstructionsDismissed(true), []);

   if (!roomCode || !wsReady) {
      return <LoadingScreen title="Conectando el tablero…" detail={`Recuperando la sala ${roomCode || "—"}`}
         error={wsError || (!roomCode ? "Falta el código de sala" : null)} onBack={() => navigate("/", { replace: true })} />;
   }

   return (
      <>
         <div className="fixed right-4 top-4 z-40 flex max-w-[calc(100%_-_2rem)] flex-wrap items-center gap-2 rounded-xl bg-black/80 px-3 py-2 text-sm font-bold text-white shadow-lg" aria-label={`Conexión activa. Sala ${roomCode}`}>
            <span className="h-2.5 w-2.5 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,.8)]" aria-hidden="true" />
            <span>EN LÍNEA</span><span className="text-warning">SALA {roomCode}</span>
            <VersionSistema className="whitespace-nowrap border-l border-white/30 pl-2 text-xs font-medium text-white/90" />
            <AudioToggle className="flex max-w-full flex-wrap items-center gap-2" />
         </div>
         {!juegoIniciado && (
            <p className="fixed left-4 top-4 z-40 rounded-full max-md:top-24 bg-black/80 px-3 py-2 text-sm font-bold text-white">
               Esperando que el conductor inicie el juego desde el panel
            </p>
         )}

         {instruccionesVisibles && !instructionsDismissed && <Instrucciones overlay onClose={onCloseInstructions} />}

         {celebracion && <Celebration key={celebracion.hasta} teamNumber={celebracion.team} tipo={celebracion.tipo} puntos={celebracion.puntos} />}

         {showSuddenDeath && <Letrero titulo="¡MUERTE SÚBITA!" mensaje="El que conteste primero la más popular gana el turno" />}

         {contadorActivo && (
            <div className="fixed top-10 left-1/2 transform -translate-x-1/2 z-50">
               <div className="bg-red-700 text-white text-6xl font-bold p-6 rounded-full shadow-xl border-4 border-yellow-400 animate-pulse">{tiempoRestante}s</div>
            </div>
         )}

         <div className="flex absolute top-[65%] left-0 justify-center gap-10 -translate-y-1/2 w-full z-40" style={{ zIndex: 100 }}>
            {animX.e1 && Array.from({ length: equipos[1].errores }).map((_, i) => <img key={i} src={images.x} alt="X" className="animate-fade" />)}
            {animX.e2 && Array.from({ length: equipos[2].errores }).map((_, i) => <img key={i} src={images.x} alt="X" className="animate-fade" />)}
            {animX.ind && <img src={images.x} alt="X" className="animate-fade" />}
         </div>

         <div className="tablero h-screen max-h-screen flex flex-col items-center w-full py-5 z-20">
            <div className="flex items-center justify-between w-4/12 p-8 pb-0 bg-warning border-8 border-warning-content border-b-warning rounded-t-full z-10">
               <div className="text-center bg-black rounded-2xl w-full p-3 rounded-t-full">
                  {mostrarPuntosSinAsignar && <p className="text-sm font-bold text-warning sm:text-lg">Puntos sin asignar</p>}
                  <output aria-label={mostrarPuntosSinAsignar ? "Puntos sin asignar" : "Puntaje acumulado de la ronda"} className="block text-success font-extrabold text-9xl">{acumuladoRonda}</output>
               </div>
            </div>

            <div className="flex flex-col items-center justify-between w-8/12 p-8 pb-2 bg-warning border-8 border-warning-content rounded-2xl -mt-2">
               <div className="text-center bg-black rounded-2xl w-full mb-3">
                  <div className="text-5xl text-success font-semibold mb-2 p-3">
                     {ronda.preguntaIdx == null ? "!!! A JUGAAARRR !!!" : PREGUNTAS[ronda.preguntaIdx]?.texto}
                  </div>
               </div>
               {(ronda.enRobo || ronda.muerteSubita) && (
                  <div className="absolute mt-21 card p-3 skeleton bg-red-700 text-center text-lg text-white font-semibold">
                     {ronda.enRobo ? (ronda.unoVsUno ? "ROBO DE TURNO" : "ROBO DE PUNTOS") : ""}
                     {ronda.muerteSubita ? "MUERTE SUBITA ACTIVADA" : ""}
                  </div>
               )}
            </div>

            <div className="flex items-center justify-between w-7/12 flex-1 p-8 bg-warning border-8 border-warning-content border-t-warning rounded-b-2xl -mt-2">
               <div className="card w-full h-full bg-black rounded-2xl shadow-lg mx-20 p-5">
                  <div className="grid h-full" style={{ alignContent: "space-around" }}>
                     {Array.from({ length: Math.max(5, PREGUNTAS[ronda.preguntaIdx]?.respuestas.length ?? 0) }).map((_, i) => {
                        const puntosDesde = ronda.reveladas[`${ronda.preguntaIdx}-${i}`];
                        const puntosVisibles = puntosDesde === true || (typeof puntosDesde === "number" && puntosDesde <= horaServidor);
                        const respuesta = ronda.preguntaIdx != null ? PREGUNTAS[ronda.preguntaIdx]?.respuestas[i] : null;
                        return <RespuestaCard key={i} index={i} preguntaIdx={ronda.preguntaIdx} revelada={Boolean(puntosDesde)} showPoints={puntosVisibles} respuesta={respuesta} />;
                     })}
                  </div>
               </div>
            </div>

            <div className="flex items-center justify-between w-6/12 h-8 p-2 px-5 bg-warning border-8 border-warning-content border-t-warning rounded-b-xl -mt-2">
               {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center justify-between h-4 w-4 bg-black rounded-full -mt-2"></div>
               ))}
            </div>
         </div>

         <EquipoPanel
            numero={1}
            nombre={equipos[1].nombre || "Equipo 1"}
            puntos={equipos[1].puntos}
            errores={equipos[1].errores}
            MAX_ERRORES={MAX_ERRORES}
            activo={equipoActivo === 1}
            bloqueado={equipoBloqueado === 1}
         />
         {equipoActivo === 1 && <BgEquipo numero={1} />}

         <EquipoPanel
            numero={2}
            nombre={equipos[2].nombre || "Equipo 2"}
            puntos={equipos[2].puntos}
            errores={equipos[2].errores}
            MAX_ERRORES={MAX_ERRORES}
            activo={equipoActivo === 2}
            bloqueado={equipoBloqueado === 2}
         />
         {equipoActivo === 2 && <BgEquipo numero={2} />}
      </>
   );
}
