import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { FaHandPointer, FaWifi } from "react-icons/fa";
import { useJuegoContext } from "../contexts/JuegoContext";
import LoadingScreen from "../components/LoadingScreen";
import VersionSistema from "../components/VersionSistema";

export default function Control() {
   const { team } = useParams();
   const [params] = useSearchParams();
   const navigate = useNavigate();
   const code = params.get("room");
   const teamNum = Number(team);
   const { send, equipos, ronda, equipoActivo, wsReady, wsError } = useJuegoContext();
   const [celebrating, setCelebrating] = useState(false);
   const lastPress = useRef(0);
   const teamData = equipos[teamNum];
   const isWinner = equipoActivo === teamNum;
   const canPress = wsReady && ronda.activa && equipoActivo === null;

   useEffect(() => {
      if (!isWinner || !wsReady) return;
      const start = requestAnimationFrame(() => setCelebrating(true));
      const end = setTimeout(() => setCelebrating(false), 2200);
      return () => {
         cancelAnimationFrame(start);
         clearTimeout(end);
         setCelebrating(false);
      };
   }, [isWinner, wsReady]);

   useEffect(() => {
      const viewport = document.querySelector('meta[name="viewport"]');
      if (!viewport) return;
      const original = viewport.content;
      viewport.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
      return () => { viewport.content = original; };
   }, []);

   if (!wsReady || !teamData) {
      const invalid = !code || !teamData;
      return <LoadingScreen title="Conectando tu pulsador…" detail={`Equipo ${teamNum} · Sala ${code || "—"}`}
         error={wsError || (invalid ? "Enlace de pulsador inválido" : null)} onBack={() => navigate("/", { replace: true })} />;
   }

   const status = !ronda.activa ? "ESPERANDO PREGUNTA" : isWinner ? "¡GANASTE EL TURNO!" : canPress ? "¡PRESIONA AHORA!" : "OTRO EQUIPO GANÓ EL TURNO";
   const name = teamData.nombre || (teamNum === 1 ? "ROJOS" : "AZULES");

   function press() {
      const now = Date.now();
      if (!canPress || now - lastPress.current < 450) return;
      lastPress.current = now;
      send({ action: "press", team: teamNum });
   }

   return (
      <main className={`buzzer-screen buzzer-team-${teamNum} ${canPress ? "is-ready" : "is-locked"} ${isWinner ? "is-winner" : ""} ${celebrating ? "is-celebrating" : ""}`}>
         <button type="button" className="buzzer" onClick={press} disabled={!canPress} aria-label={`${name}: ${status}`}>
            <span className="buzzer__room"><FaWifi aria-hidden="true" /> SALA {code}</span>
            <FaHandPointer className="buzzer__hand" aria-hidden="true" />
            <strong className="buzzer__name">{name.toUpperCase()}</strong>
            <span className="buzzer__status" role="status">{status}</span>
         </button>
         <VersionSistema className="pointer-events-none absolute right-[max(0.75rem,env(safe-area-inset-right))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] rounded-full bg-black/60 px-2 py-1 text-xs font-semibold text-white" />
      </main>
   );
}
