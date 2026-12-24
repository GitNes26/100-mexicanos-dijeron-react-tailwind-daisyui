import { useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useJuegoContext } from "../contexts/JuegoContext.jsx";
import LoadingScreen from "../components/LoadingScreen";
import AudioToggle from "../components/AudioToggle";
import VersionSistema from "../components/VersionSistema";
import icons from "../const/icons.js";
import Swal from "sweetalert2";
import { PREGUNTAS as PREGUNTAS_ANTERIORES } from "../data_v2";

const Icons = icons;

function TeamInput({ value, onChange, ...props }) {
   const [draft, setDraft] = useState(null);
   return (
      <input
         {...props}
         className="input"
         value={draft ?? value}
         onBlur={() => setDraft(null)}
         onChange={(event) => {
            const text = event.target.value.toUpperCase();
            setDraft(text);
            onChange(text);
         }}
      />
   );
}

const jsonBanks = import.meta.glob("../data/question-banks/*.json", { eager: true, import: "default" });

export default function Panel() {
   const [searchParams] = useSearchParams();
   const navigate = useNavigate();
   const roomCode = searchParams.get("room");

   const {
      PREGUNTAS,
      wsReady,
      send,
      wsError,
      banco,
      equipos,
      ronda,
      equipoActivo,
      equipoBloqueado,
      preguntasEnviadas,
      contadorActivo,
      tiempoRestante,
      juegoIniciado,
      instruccionesVisibles,
      celebrandoRonda,
      acumuladoRonda,
      mostrarPuntosSinAsignar
   } = useJuegoContext();

   const [search, setSearch] = useState("");
   const [preview, setPreview] = useState(null);
   const preguntaPreview =
      preview?.ronda === ronda.preguntaIdx && preview?.banco === PREGUNTAS && preview?.jugadas === ronda.jugadas ? preview.idx : ronda.preguntaIdx;
   const preguntaSeleccionada = PREGUNTAS[preguntaPreview];
   const puedeDestapar = preguntaSeleccionada != null && preguntaPreview === ronda.preguntaIdx;
   const hayRespuestasPendientes = puedeDestapar &&
      preguntaSeleccionada.respuestas.some((_, index) => !ronda.reveladas[`${preguntaPreview}-${index}`]);
   const referenciasBiblicas =
      preguntaSeleccionada?.categoria === "Biblia" && Array.isArray(preguntaSeleccionada.referencias)
         ? preguntaSeleccionada.referencias.filter((referencia) => typeof referencia === "string" && referencia.trim())
         : [];
   const [previewWidth, setPreviewWidth] = useState(60);
   const [catalogHeight, setCatalogHeight] = useState(192);
   const bodyRef = useRef(null);
   const layoutRef = useRef(null);
   const archivoBancoRef = useRef(null);
   const bancosJson = [
      ...Object.entries(jsonBanks).map(([path, data]) => ({
         id: path
            .split("/")
            .pop()
            .replace(/\.json$/, ""),
         nombre: data?.nombre || path.split("/").pop(),
         preguntas: data?.preguntas || []
      })),
      ...(banco?.id.startsWith("archivo-") ? [{ ...banco, preguntas: PREGUNTAS }] : [])
   ];
   const categorias = Array.from(new Set(PREGUNTAS.map((p) => p.categoria).filter(Boolean))).sort((a, b) =>
      String(a).localeCompare(String(b), "es-MX", { sensitivity: "base" })
   );
   const [categoriaSeleccionada, setCategoriaSeleccionada] = useState("");
   const preguntasFiltradas = PREGUNTAS.map((pregunta, idx) => ({ pregunta, idx })).filter(
      ({ pregunta: p }) => (!search || p.texto.toLowerCase().includes(search.toLowerCase())) && (!categoriaSeleccionada || p.categoria === categoriaSeleccionada)
   );

   const preguntasAleatorias = preguntasFiltradas.filter(({ idx }) => !preguntasEnviadas.includes(idx));
   const puedeQuitarEquipo = ronda.activa && equipoActivo !== null && (ronda.muerteSubita || (ronda.unoVsUno && !ronda.enRobo));

   function cargarBanco(id) {
      const seleccionado =
         id === "integrado" ? { id, nombre: "Banco anterior (data_v2)", preguntas: PREGUNTAS_ANTERIORES } : bancosJson.find((item) => item.id === id);
      if (!seleccionado?.preguntas.length) return;
      const { preguntas, ...metadata } = seleccionado;
      send({ action: "updateQuestions", preguntas, banco: metadata });
   }

   function validarBanco(data) {
      if (!data || !Array.isArray(data.preguntas) || !data.preguntas.length) return "El JSON debe incluir un arreglo preguntas con al menos una pregunta.";
      const valido = data.preguntas.every(
         (p) =>
            typeof p.texto === "string" &&
            p.texto.trim() &&
            Array.isArray(p.respuestas) &&
            p.respuestas.length > 0 &&
            p.respuestas.every((r) => typeof r.texto === "string" && Number.isFinite(Number(r.puntos)))
      );
      return valido ? null : "Cada pregunta debe tener texto y respuestas con texto y puntos numéricos.";
   }

   function importarBanco(event) {
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
         try {
            const data = JSON.parse(reader.result);
            const error = validarBanco(data);
            if (error) return Swal.fire({ title: "JSON no válido", text: error, icon: "error" });
            const id = `archivo-${Date.now()}`;
            send({ action: "updateQuestions", preguntas: data.preguntas, banco: { id, nombre: data.nombre || file.name } });
         } catch {
            Swal.fire({ title: "No se pudo leer el archivo", text: "Selecciona un JSON válido.", icon: "error" });
         }
      };
      reader.readAsText(file);
      event.target.value = "";
   }

   function setPregunta(idx) {
      setPreview({ idx, ronda: ronda.preguntaIdx, jugadas: ronda.jugadas, banco: PREGUNTAS });
   }

   function destaparRespuesta(answerIdx) {
      if (!puedeDestapar) return;
      send({ action: "setAnswer", questionIdx: preguntaPreview, answerIdx });
   }

   const equiposListos = Boolean(equipos[1].nombre.trim() && equipos[2].nombre.trim());

   function iniciarRedimension(event, orientation) {
      event.preventDefault();
      const onMove = (moveEvent) => {
         if (orientation === "vertical" && bodyRef.current) {
            const rect = bodyRef.current.getBoundingClientRect();
            setPreviewWidth(Math.min(72, Math.max(32, ((moveEvent.clientX - rect.left) / rect.width) * 100)));
         }
         if (orientation === "horizontal" && layoutRef.current) {
            const rect = layoutRef.current.getBoundingClientRect();
            setCatalogHeight(Math.min(420, Math.max(128, rect.bottom - moveEvent.clientY)));
         }
      };
      const onUp = () => {
         document.body.style.userSelect = "";
         window.removeEventListener("pointermove", onMove);
         window.removeEventListener("pointerup", onUp);
      };
      document.body.style.userSelect = "none";
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp, { once: true });
   }

   function ajustarConTeclado(event, orientation) {
      if (orientation === "vertical" && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
         event.preventDefault();
         setPreviewWidth((value) => Math.min(72, Math.max(32, value + (event.key === "ArrowRight" ? 3 : -3))));
      }
      if (orientation === "horizontal" && ["ArrowUp", "ArrowDown"].includes(event.key)) {
         event.preventDefault();
         setCatalogHeight((value) => Math.min(420, Math.max(128, value + (event.key === "ArrowUp" ? 24 : -24))));
      }
   }

   async function handleReset() {
      const result = await Swal.fire({
         title: "¿Reiniciar la partida?",
         text: "Se borrarán los puntos, los nombres y el historial de rondas de esta sala.",
         icon: "warning",
         showCancelButton: true,
         confirmButtonText: "Sí, reiniciar",
         cancelButtonText: "Cancelar"
      });
      if (result.isConfirmed) send({ action: "reset" });
   }

   const handleCloseRoom = () => {
      Swal.fire({
         title: "¿Cerrar sala?",
         text: "Todos los jugadores de esta sala serán redirigidos al lobby",
         icon: "warning",
         showCancelButton: true,
         confirmButtonColor: "#dc2626",
         cancelButtonColor: "#6b7280",
         confirmButtonText: "Sí, cerrar sala",
         cancelButtonText: "Cancelar"
      }).then((result) => {
         if (result.isConfirmed) send({ action: "closeRoom" });
      });
   };

   if (!wsReady || !roomCode) {
      return (
         <LoadingScreen
            title="Conectando el panel…"
            detail={`Recuperando la sala ${roomCode || "—"}`}
            error={wsError || (!roomCode ? "Falta el código de sala" : null)}
            onBack={() => navigate("/", { replace: true })}
         />
      );
   }

   return (
      <div ref={layoutRef} className="flex flex-col h-screen w-full bg-gray-900 text-white p-2 gap-2">
         {/* HEADER */}
         <div className="card bg-orange-500 h-16 flex-shrink-0">
            <div className="flex justify-between items-center h-full">
               <h1 className="flex text-center items-center text-xl font-bold bg-warning-content rounded-l-lg px-2 h-full">
                  🕹️ <br /> Panel de Control
               </h1>
               <div className="flex gap-6 text-sm font-bold">
                  <span>
                     Rondas: <span className="bg-warning-content px-1 rounded">{ronda.jugadas}</span>
                  </span>
                  <span>
                     Equipo: <span className="bg-warning-content px-1 rounded">{equipoActivo ?? "-"}</span>
                  </span>
                  <span>
                     Ronda Activa: <span className="bg-warning-content px-1 rounded">{ronda.activa ? "SI" : "NO"}</span>
                  </span>
                  <span>
                     1 vs 1: <span className="bg-warning-content px-1 rounded">{ronda.unoVsUno ? "SI" : "NO"}</span>
                  </span>
                  <span>
                     Robo: <span className="bg-warning-content px-1 rounded">{ronda.enRobo ? "SI" : "NO"}</span>
                  </span>
                  <span>
                     Muerte Subita: <span className="bg-warning-content px-1 rounded">{ronda.muerteSubita ? "SI" : "NO"}</span>
                  </span>
               </div>
               <div className="flex flex-col items-end gap-1 px-2 text-xs font-bold">
                  <span className={`badge ${wsReady ? "badge-success" : "badge-warning"}`}>
                     <span aria-hidden="true">●</span> {wsReady ? "En línea" : "Reconectando"}
                  </span>
                  <span className="badge badge-neutral">Sala {roomCode}</span>
               </div>
               <div className="flex flex-col items-center gap-1 px-1">
                  <VersionSistema className="whitespace-nowrap text-xs leading-none text-gray-950" />
                  <AudioToggle className="flex flex-col items-center gap-0.5" />
               </div>
               <button onClick={handleReset} className="btn btn-soft">
                  Reset Juego
               </button>
               <button type="button" onClick={() => send({ action: "showInstructions", visible: !instruccionesVisibles })} className="btn btn-info font-bold">
                  {instruccionesVisibles ? "Ocultar instrucciones" : "Ver instrucciones"}
               </button>
               <button type="button" onClick={() => send({ action: "startGame" })} className="btn btn-success font-bold" disabled={!equiposListos || juegoIniciado}>
                  {juegoIniciado ? "Juego iniciado ✓" : "▶ Iniciar juego"}
               </button>
               <button onClick={handleCloseRoom} className="btn btn-error text-white font-bold h-full">
                  Cerrar Sala
               </button>
            </div>
         </div>

         {/* CUERPO */}
         <div ref={bodyRef} className="flex-grow flex min-h-0">
            {/* VISTA PREVIA */}
            <div className="card bg-gray-800 p-4 overflow-y-auto min-h-0" style={{ flex: `0 0 calc(${previewWidth}% - 5px)` }}>
               <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-gray-700 p-3">
                  <label htmlFor="banco-preguntas" className="font-bold">
                     Banco de preguntas:
                  </label>
                  <select
                     id="banco-preguntas"
                     className="select select-bordered min-w-56"
                     value={banco?.id ?? ""}
                     onChange={(e) => cargarBanco(e.target.value)}
                     disabled={ronda.activa || celebrandoRonda}
                  >
                     <option value="integrado">Banco anterior (data_v2)</option>
                     {bancosJson.map((banco) => (
                        <option key={banco.id} value={banco.id}>
                           {banco.nombre} ({banco.preguntas.length})
                        </option>
                     ))}
                  </select>
                  <input ref={archivoBancoRef} type="file" accept="application/json,.json" className="hidden" onChange={importarBanco} />
                  <button
                     type="button"
                     className="btn btn-sm btn-outline btn-warning"
                     onClick={() => archivoBancoRef.current?.click()}
                     disabled={ronda.activa || celebrandoRonda}
                  >
                     Cargar JSON
                  </button>
                  <span className="text-xs opacity-70">Selecciona antes de enviar la primera pregunta.</span>
               </div>
               <section aria-label="Vista previa de la pregunta" className="bg-gray-700 p-2 rounded-lg mb-4">
                  <h2 className="text-3xl font-semibold text-center mb-2">{preguntaSeleccionada?.texto ?? "Selecciona una pregunta"}</h2>
                  {referenciasBiblicas.length > 0 && (
                     <div className="mb-4 rounded-lg border border-warning/30 bg-gray-800 px-3 py-2 text-sm">
                        <h3 className="mb-1 font-bold text-warning">Referencias bíblicas</h3>
                        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-gray-200">
                           {Array.from(new Set(referenciasBiblicas), (referencia) => (
                              <li key={referencia}>{referencia}</li>
                           ))}
                        </ul>
                     </div>
                  )}
                  {hayRespuestasPendientes && !ronda.activa && (
                     <p className="mb-3 text-sm font-semibold text-warning">Las respuestas pendientes suman al tablero. Sus puntos quedan sin asignar.</p>
                  )}
                  <ul className="pl-4">
                     {preguntaPreview !== null
                        ? PREGUNTAS[preguntaPreview]?.respuestas.map((r, i) => (
                             <li
                                key={`key-respuesta-${i}`}
                                className={`mb-5 text-3xl font-semibold transition-all btn w-full ${
                                   ronda.reveladas[`${preguntaPreview}-${i}`] ? "text-green-400 opacity-75" : "cursor-pointer hover:font-black"
                                }`}
                                onClick={() => (ronda.reveladas[`${preguntaPreview}-${i}`] ? null : destaparRespuesta(i))}
                             >
                                {i + 1}. {r.texto} <span className="text-yellow-400 font-bold">{r.puntos}</span>
                             </li>
                          ))
                        : Array.from({ length: 5 }).map((_, i) => (
                             <li key={i} className="mb-5 text-3xl font-semibold btn w-full" disabled>
                                <span className="font-semibold">{i + 1}.</span> {"....."} <span className="text-yellow-400 font-bold">{"..."}</span>
                             </li>
                          ))}
                  </ul>
                  <div className="flex justify-between items-center">
                     {preguntaPreview !== null ? (
                        <>
                           <button
                              className="btn btn-info px-4 py-2 rounded font-bold"
                              onClick={() => send({ action: "setQuestion", questionIdx: preguntaPreview })}
                              disabled={celebrandoRonda || preguntasEnviadas.includes(preguntaPreview)}
                           >
                              <Icons.md.MdConnectedTv size={20} />
                              {preguntasEnviadas.includes(preguntaPreview) ? "Ya enviada" : celebrandoRonda ? "Celebrando ronda…" : "Enviar al tablero"}
                           </button>
                           <div className="flex justify-between w-6/12 font-bold">
                              <span className="badge badge-soft badge-warning">{preguntaPreview}</span>
                              <span className="badge badge-soft badge-warning">
                                 {PREGUNTAS[preguntaPreview].respuestas.reduce((total, r) => total + r.puntos, 0)} Pts.
                              </span>
                              <span className="badge badge-soft badge-warning">{PREGUNTAS[preguntaPreview].categoria}</span>
                           </div>
                        </>
                     ) : (
                        <button className="btn" disabled>
                           Selecciona una pregunta
                        </button>
                     )}
                     <button
                        className="btn btn-soft"
                        onClick={() => {
                           const seleccionada = preguntasAleatorias[Math.floor(Math.random() * preguntasAleatorias.length)];
                           if (seleccionada) setPregunta(seleccionada.idx);
                        }}
                        disabled={preguntasAleatorias.length === 0}
                        title={preguntasAleatorias.length === 0 ? "No quedan preguntas sin enviar con estos filtros" : undefined}
                     >
                        {<Icons.fa.FaRandom />} Pregunta Random
                     </button>
                  </div>
               </section>

               <div className="divider divider-warning font-bold text-2xl sm:text-base">FILTROS DE BUSQUEDA PREGUNTAS</div>
               <div className="flex gap-2 w-full justify-center items-center bg-gray-700 p-4 rounded-lg">
                  <fieldset className="fieldset w-full">
                     <legend className="fieldset-legend">Buscador General</legend>
                     <input type="text" className="input w-full" placeholder="Ingresa tu busqueda..." value={search} onChange={(e) => setSearch(e.target.value)} />
                  </fieldset>
                  <fieldset className="fieldset w-full">
                     <legend className="fieldset-legend">Categorías</legend>
                     <select
                        aria-label="Categorías"
                        className="select w-full"
                        value={categoriaSeleccionada}
                        onChange={(e) => setCategoriaSeleccionada(e.target.value)}
                     >
                        <option value="">Todas las categorías</option>
                        {categorias.map((cat) => (
                           <option key={cat} value={cat}>
                              {cat}
                           </option>
                        ))}
                     </select>
                  </fieldset>
               </div>
            </div>

            <div
               role="separator"
               aria-label="Redimensionar vista previa y controles"
               aria-orientation="vertical"
               aria-valuemin={32}
               aria-valuemax={72}
               aria-valuenow={Math.round(previewWidth)}
               tabIndex={0}
               className="panel-resizer panel-resizer--vertical"
               onPointerDown={(event) => iniciarRedimension(event, "vertical")}
               onKeyDown={(event) => ajustarConTeclado(event, "vertical")}
            />

            {/* CONTROLES */}
            <div className="card bg-gray-800 p-4 overflow-y-auto min-h-0" style={{ flex: "1 1 0" }}>
               <h2 className="text-lg font-bold text-center mb-2">MARCADOR</h2>
               <div className="bg-gray-700 p-2 rounded-lg mb-4">
                  <div className="flex gap-2 w-full">
                     {/* EQUIPO 1 */}
                     <div className={`flex-grow flex justify-center items-center card card-body gap-2 bg-red-500 ${equipoActivo === 1 ? "skeleton" : "opacity-75"}`}>
                        <div className="font-medium text-lg">
                           Equipo 1
                           <button
                              onClick={() => send({ action: "activateTeam", team: 1 })}
                              disabled={equipoBloqueado === 1 || equipoActivo !== null}
                              className="btn btn-sm ml-3 bg-red-600 font-bold"
                              style={{ opacity: equipoBloqueado === 1 ? 0.4 : equipoActivo === 1 ? 0.5 : 1 }}
                           >
                              ACTIVAR
                           </button>
                        </div>
                        <div className="flex gap-2">
                           <TeamInput
                              type="search"
                              placeholder="Nombre"
                              value={equipos[1].nombre}
                              onChange={(value) => send({ action: "updateTeamName", team: "e1", name: value })}
                           />
                           <TeamInput
                              type="number"
                              placeholder="Ptos"
                              value={equipos[1].puntos}
                              onChange={(value) => send({ action: "updateTeamScore", team: "e1", score: parseInt(value, 10) || 0 })}
                           />
                        </div>
                        <button className="btn btn-wide" type="button" onClick={() => send({ action: "darVictoria", team: 1 })}>
                           DAR VICTORIA 🎉
                        </button>
                     </div>
                     {/* PUNTOS ACUMULADOS */}
                     <div className="flex-grow flex justify-center items-center card card-body gap-2 bg-black text-success font-black">
                        <span>{mostrarPuntosSinAsignar ? "Puntos sin asignar" : "Puntaje"}</span>
                        <output aria-label={mostrarPuntosSinAsignar ? "Puntos sin asignar" : "Puntaje acumulado de la ronda"} className="text-5xl">
                           {acumuladoRonda}
                        </output>
                     </div>
                     {/* EQUIPO 2 */}
                     <div className={`flex-grow flex justify-center items-center card card-body gap-2 bg-blue-500 ${equipoActivo === 2 ? "skeleton" : "opacity-75"}`}>
                        <div className="font-medium text-lg">
                           Equipo 2
                           <button
                              onClick={() => send({ action: "activateTeam", team: 2 })}
                              disabled={equipoBloqueado === 2 || equipoActivo !== null}
                              className="btn btn-sm ml-3 bg-blue-600 font-bold"
                              style={{ opacity: equipoBloqueado === 2 ? 0.4 : equipoActivo === 2 ? 0.5 : 1 }}
                           >
                              ACTIVAR
                           </button>
                        </div>
                        <div className="flex gap-2">
                           <TeamInput
                              type="search"
                              placeholder="Nombre"
                              value={equipos[2].nombre}
                              onChange={(value) => send({ action: "updateTeamName", team: "e2", name: value })}
                           />
                           <TeamInput
                              type="number"
                              placeholder="Ptos"
                              value={equipos[2].puntos}
                              onChange={(value) => send({ action: "updateTeamScore", team: "e2", score: parseInt(value, 10) || 0 })}
                           />
                        </div>
                        <button className="btn btn-wide" type="button" onClick={() => send({ action: "darVictoria", team: 2 })}>
                           DAR VICTORIA 🎉
                        </button>
                     </div>
                  </div>
               </div>

               <h2 className="text-lg font-bold text-center mb-2">CONTROLES</h2>
               <div className="mt-4 flex gap-4 flex-wrap">
                  <div className="flex flex-col flex-grow gap-2 justify-center items-center bg-gray-700 p-4 rounded-lg">
                     <p className="font-medium text-2xl sm:text-base">Marcar Errores</p>
                     <div className="flex gap-2">
                        {Array.from({ length: 3 }).map((_, i) => (
                           <button
                              key={`btn-error-${i + 1}`}
                              onClick={() => send({ action: "markError", slot: i + 1 })}
                              className="btn btn-error btn-circle font-black btn-xl sm:btn-md"
                              disabled={
                                 equipos[1].errores >= i + 1 || equipos[2].errores >= i + 1 || ronda.unoVsUno || ronda.enRobo || ronda.muerteSubita || !ronda.activa
                              }
                           >
                              {i + 1}
                           </button>
                        ))}
                     </div>
                  </div>
                  <div className="flex flex-col flex-grow gap-2 justify-center items-center bg-gray-700 p-4 rounded-lg">
                     <p className="font-medium text-2xl sm:text-base">Activar Equipo</p>
                     <div className="flex gap-2">
                        {Array.from({ length: 2 }).map((_, i) => (
                           <button
                              key={`btn-activar-equipo-${i}`}
                              onClick={() => send({ action: "activateTeam", team: i + 1 })}
                              disabled={equipoBloqueado === i + 1 || equipoActivo !== null}
                              className="btn btn-soft btn-xl sm:btn-md font-bold"
                              style={{ backgroundColor: i === 0 ? "#ef4444" : "#3b82f6", opacity: equipoBloqueado === i + 1 ? 0.4 : equipoActivo === i + 1 ? 0.5 : 1 }}
                           >
                              E{i + 1} <kbd className="kbd">{i + 1}</kbd>
                           </button>
                        ))}
                     </div>
                     <button
                        type="button"
                        className="btn btn-outline btn-warning"
                        disabled={!puedeQuitarEquipo}
                        onClick={() => send({ action: "clearActiveTeam", team: equipoActivo })}
                     >
                        Quitar equipo activo
                     </button>
                  </div>
                  <div className="flex flex-col flex-grow gap-2 justify-center items-center bg-gray-700 p-4 rounded-lg">
                     <p className="font-medium text-2xl sm:text-base">Contador (10 seg)</p>
                     <button
                        className={`btn btn-warning ${contadorActivo ? "btn-outline" : ""}`}
                        onClick={() => send({ action: "contador", activar: !contadorActivo })}
                     >
                        {contadorActivo ? `Desactivar (${tiempoRestante}s)` : "Activar Contador"}
                     </button>
                  </div>
                  <div className="flex flex-col flex-grow gap-2 justify-center items-center bg-gray-700 p-4 rounded-lg">
                     <p className="font-medium text-2xl sm:text-base">Repetir Resp.</p>
                     <button className="btn btn-warning btn-xl sm:btn-md text-lg font-bold px-6 py-2 rounded-xl shadow" onClick={() => send({ action: "repetida" })}>
                        R/E
                     </button>
                  </div>
                  <div className="flex flex-col flex-grow gap-2 justify-center items-center bg-gray-700 p-4 rounded-lg">
                     <p className="font-medium text-2xl sm:text-base">Muerte Subita</p>
                     <button
                        onClick={() => send({ action: "activarMuerteSubita" })}
                        className="btn btn-error btn-xl sm:btn-md text-white text-lg font-bold px-6 py-2 rounded-xl shadow"
                     >
                        Activar
                     </button>
                  </div>
                  <div className="flex flex-col flex-grow gap-2 justify-center items-center bg-gray-700 p-4 rounded-lg">
                     <p className="font-medium text-2xl sm:text-base">Mostrar X</p>
                     <button
                        className="btn btn-error btn-xl sm:btn-md text-white text-lg font-bold px-6 py-2 rounded-xl shadow"
                        onClick={() => send({ action: "markError", slot: 0 })}
                     >
                        X
                     </button>
                  </div>
               </div>
            </div>
         </div>

         <div
            role="separator"
            aria-label="Redimensionar cuerpo y catálogo de preguntas"
            aria-orientation="horizontal"
            aria-valuemin={128}
            aria-valuemax={420}
            aria-valuenow={Math.round(catalogHeight)}
            tabIndex={0}
            className="panel-resizer panel-resizer--horizontal"
            onPointerDown={(event) => iniciarRedimension(event, "horizontal")}
            onKeyDown={(event) => ajustarConTeclado(event, "horizontal")}
         />

         {/* CATALOGO DE PREGUNTAS */}
         <div className="card bg-gray-800 p-4 flex-shrink-0 overflow-y-auto" style={{ height: catalogHeight }}>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
               {preguntasFiltradas.map(({ pregunta, idx }) => (
                  <div
                     key={idx}
                     className={`p-2 rounded-lg border cursor-pointer transition-all
                     ${preguntasEnviadas.includes(idx) ? "bg-green-700 border-green-400 opacity-70" : "bg-gray-800 border-gray-600 hover:bg-blue-800"}
                     ${preguntaPreview === idx ? "ring-4 ring-blue-400" : ""}`}
                     onClick={() => setPregunta(idx)}
                  >
                     <div className="flex justify-between w-full">
                        <span className="badge badge-soft badge-warning">{idx}</span>
                        <div className="flex items-center">
                           <span className="badge badge-soft badge-warning">{pregunta.respuestas.reduce((total, r) => total + r.puntos, 0)} Pts.</span>
                           <span className="badge badge-soft badge-warning">{pregunta.categoria}</span>
                        </div>
                     </div>
                     <div className="flex gap-1 items-center">
                        <span className="font-bold text-lg">{pregunta.texto}</span>
                        {preguntasEnviadas.includes(idx) && (
                           <span className="ml-2 text-green-300 font-bold">{<Icons.io.IoMdCheckmarkCircleOutline size={30} color="white" />}</span>
                        )}
                     </div>
                     <ul className="text-sm pl-4">
                        {pregunta.respuestas.map((r, i) => (
                           <li key={i} className="mb-1">
                              <span className="font-semibold">{i + 1}.</span> {r.texto} <span className="text-yellow-400 font-bold">{r.puntos}</span>
                           </li>
                        ))}
                     </ul>
                  </div>
               ))}
            </div>
         </div>
      </div>
   );
}
