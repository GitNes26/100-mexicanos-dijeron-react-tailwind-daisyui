import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useJuegoContext } from "../contexts/JuegoContext";
import { roomPath } from "../utils/roomPath";
import images from "../const/images";
import Icons from "../const/icons";
import Toast from "../utils/Toast";
import LoadingScreen from "../components/LoadingScreen";
import VersionSistema from "../components/VersionSistema";

export default function Lobby() {
   const { wsReady, crearSala, unirseaSala, roomCode, wsError, adminKey, resumePath } = useJuegoContext();
   const navigate = useNavigate();
   const [codigoInput, setCodigoInput] = useState("");
   const location = useLocation();
   const [request, setRequest] = useState(null);
   const modo = request?.locationKey === location.key ? request.mode : null;
   const setModo = (mode) => setRequest({ mode, locationKey: location.key });
   const [copiedRuta, setCopiedRuta] = useState(null);

   const handleCrear = () => {
      if (crearSala()) setModo("crear");
   };

   const handleUnirse = () => {
      if (codigoInput.length < 4 || !wsReady) return;
      unirseaSala(codigoInput.toUpperCase());
      setModo("unirse");
   };

   const pathFor = (ruta) => roomPath(ruta, roomCode, adminKey);
   const irA = (ruta) => navigate(pathFor(ruta));
   const getLink = (ruta) => `${window.location.origin}${window.location.pathname}#${pathFor(ruta)}`;

   const handleCopyLink = async (ruta) => {
      try {
         await navigator.clipboard.writeText(getLink(ruta));
         Toast.Success(ruta === "panel" ? "Enlace privado copiado" : "Enlace copiado");
         setCopiedRuta(ruta);
         setTimeout(() => setCopiedRuta(null), 2000);
      } catch { window.prompt("Copia este enlace", getLink(ruta)); }
   };

   const handleWhatsApp = (ruta) => {
      Toast.Success("Link compartido por WhatsApp");
      window.open(`https://wa.me/?text=${encodeURIComponent(`¡Juguemos "100 Mexicanos Dijeron"!\n\nAbre esta pantalla: ${getLink(ruta)}`)}`, "_blank");
   };

   const opciones = [
      { emoji: "🖥️", label: "Tablero", ruta: "tablero", color: "#4FC3F7" },
      { emoji: "🔴", label: "Control E1", ruta: "control/1", color: "#EF9A9A" },
      { emoji: "🔵", label: "Control E2", ruta: "control/2", color: "#90CAF9" }
   ];

   const SharedButtons = ({ goTo = "tablero" }) => (
      <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 6 }}>
         <button
            onClick={() => handleCopyLink(goTo)}
            className="transition-all ease-in-out hover:scale-95 active:scale-105"
            style={shareBtnStyle}
            title="Copiar enlace"
         >
            {copiedRuta === goTo ? <Icons.fa.FaCheckCircle className="text-green-400" /> : <Icons.fa.FaRegCopy />}
         </button>
         <button
            onClick={() => handleWhatsApp(goTo)}
            className="transition-all ease-in-out hover:scale-95 active:scale-105"
            style={shareBtnStyle}
            title="Compartir en WhatsApp"
         >
            <img src={images.whats} alt="compartir por WhatsApp" className="object-cover w-5" />
         </button>
      </div>
   );

   // ─── ESTADO: esperando / error ───────────────────────────────────────────
   if ((modo === "crear" || modo === "unirse") && !roomCode && !wsError) {
      return <LoadingScreen title={modo === "crear" ? "Creando tu sala…" : "Buscando la sala…"} detail="Sincronizando todos los dispositivos" />;
   }

   // ─── ESTADO: error ───────────────────────────────────────────────────────
   if ((modo === "crear" || modo === "unirse") && wsError) {
      return <LoadingScreen error={wsError} onBack={() => setModo(null)} />;
   }

   // ─── ESTADO: sala creada ─────────────────────────────────────────────────
   if (roomCode && modo === "crear") {
      return (
         <div className="lobby-page min-h-screen w-full flex items-center justify-center overflow-x-hidden overflow-y-auto" style={bgStyle}>
            <Confetti />
            <div style={{ ...glassCard, maxWidth: 560, width: "100%" }} className="lobby-card px-10 py-12">
               {/* Botón volver */}
               <button
                  className="transition-all ease-in-out hover:scale-95 active:scale-105"
                  onClick={() => setModo(null)}
                  style={btnBack}
                  onMouseEnter={(e) => Object.assign(e.currentTarget.style, { ...btnBack, opacity: 0.8 })}
                  onMouseLeave={(e) => Object.assign(e.currentTarget.style, btnBack)}
               >
                  ← Volver
               </button>

               <div style={{ textAlign: "center", marginBottom: 28 }}>
                  <div style={{ fontSize: 40, marginBottom: 4 }}>🎉</div>
                  <h1 style={{ ...titleFont, fontSize: 32, color: "#FFD700" }}>¡Sala Lista!</h1>
                  <p style={{ color: "rgba(255,255,255,0.6)", marginTop: 6, fontSize: 15 }}>Comparte este código con tus amigos</p>
                  <VersionSistema className="mt-2 block text-xs text-white/70" />
               </div>

               {/* Código de sala */}
               <div style={codeBox}>
                  <p style={{ fontSize: 11, letterSpacing: "0.2em", color: "rgba(255,215,0,0.6)", marginBottom: 6 }}>CÓDIGO DE SALA</p>
                  <div style={codeText}>{roomCode}</div>
                  <div className="tooltip tooltip-warning tooltip-right" data-tip="Generar nuevo código">
                     <button
                        className="transition-all ease-in-out hover:scale-95 active:scale-105"
                        onClick={handleCrear}
                        style={{
                           background: "rgba(255,255,255,0.06)",
                           border: "1px solid rgba(255,255,255,0.12)",
                           borderRadius: 15,
                           cursor: "pointer",
                           padding: "5px",
                           fontSize: 13,
                           color: "rgba(255,255,255,0.5)",
                           marginTop: 8,
                           transition: "color 0.15s, background 0.15s"
                        }}
                        onMouseEnter={(e) => Object.assign(e.currentTarget.style, { color: "#FFD700", background: "rgba(255,215,0,0.1)" })}
                        onMouseLeave={(e) => Object.assign(e.currentTarget.style, { color: "rgba(255,255,255,0.5)", background: "rgba(255,255,255,0.06)" })}
                     >
                        <Icons.fa.FaSyncAlt size={20} className="transition-all ease-in-out rotate-0 active:rotate-[1800deg]" />
                     </button>
                  </div>
               </div>

               {/* Separador */}
               <div style={divider}>
                  <span style={dividerLabel}>Elige tu pantalla</span>
               </div>

               {/* Botón admin */}
               <div style={{ marginBottom: 10 }}>
                  <button
                     style={btnPrimary}
                     className="w-full"
                     onClick={() => irA("panel")}
                     onMouseEnter={(e) =>
                        Object.assign(e.currentTarget.style, { ...btnPrimary, transform: "translateY(-2px)", boxShadow: "0 8px 32px rgba(255,215,0,0.4)" })
                     }
                     onMouseLeave={(e) => Object.assign(e.currentTarget.style, btnPrimary)}
                  >
                     🎮 Panel de Control <span style={{ opacity: 0.7, fontSize: 13, marginLeft: 6 }}>(Admin)</span>
                  </button>
                  <SharedButtons goTo="panel" />
                  <p className="text-xs text-center text-amber-200 mt-2">Guarda el enlace privado para retomar el panel en otro dispositivo.</p>
               </div>

               {/* Botones secundarios con compartir */}
               <div className="lobby-options" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 10 }}>
                  {opciones.map(({ emoji, label, ruta, color }) => (
                     <div key={ruta} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <button
                           onClick={() => irA(ruta)}
                           style={{ ...btnOutline, borderColor: color, color }}
                           onMouseEnter={(e) =>
                              Object.assign(e.currentTarget.style, {
                                 ...btnOutline,
                                 borderColor: color,
                                 color,
                                 background: `${color}22`,
                                 transform: "translateY(-2px)"
                              })
                           }
                           onMouseLeave={(e) => Object.assign(e.currentTarget.style, { ...btnOutline, borderColor: color, color })}
                        >
                           <span style={{ display: "block", fontSize: 20, marginBottom: 2 }}>{emoji}</span>
                           <span style={{ fontSize: 12, display: "block" }}>{label}</span>
                        </button>
                        <SharedButtons goTo={ruta} />
                     </div>
                  ))}
               </div>
            </div>
         </div>
      );
   }

   // ─── ESTADO: unido a sala ────────────────────────────────────────────────
   if (roomCode && modo === "unirse") {
      return (
         <div className="lobby-page min-h-screen w-full flex items-center justify-center overflow-x-hidden overflow-y-auto" style={bgStyle}>
            <Confetti />
            <div style={{ ...glassCard, maxWidth: 560, width: "100%" }} className="lobby-card px-10 py-12">
               <div style={{ textAlign: "center", marginBottom: 28 }}>
                  <div style={{ fontSize: 40, marginBottom: 4 }}>🙌</div>
                  <h1 style={{ ...titleFont, fontSize: 32, color: "#FFD700" }}>¡Estás dentro!</h1>
                  <p style={{ color: "rgba(255,255,255,0.6)", marginTop: 6, fontSize: 15 }}>
                     Sala: <span style={{ color: "#FFD700", fontWeight: 900, letterSpacing: "0.25em", fontSize: 20 }}>{roomCode}</span>
                  </p>
                  <VersionSistema className="mt-2 block text-xs text-white/70" />
               </div>

               <div style={divider}>
                  <span style={dividerLabel}>Elige tu pantalla</span>
               </div>

               {adminKey && (
                  <div style={{ marginBottom: 10 }}>
                     <button
                        style={btnPrimary}
                        className="w-full"
                        onClick={() => irA("panel")}
                        onMouseEnter={(e) =>
                           Object.assign(e.currentTarget.style, { ...btnPrimary, transform: "translateY(-2px)", boxShadow: "0 8px 32px rgba(255,215,0,0.4)" })
                        }
                        onMouseLeave={(e) => Object.assign(e.currentTarget.style, btnPrimary)}
                     >
                        🎮 Panel de Control <span style={{ opacity: 0.7, fontSize: 13, marginLeft: 6 }}>(Admin)</span>
                     </button>
                     <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 6 }}>
                        <button onClick={() => handleCopyLink("panel")} style={shareBtnStyle} title="Copiar enlace">
                           {copiedRuta === "panel" ? "✅" : "📋"}
                        </button>
                        <button onClick={() => handleWhatsApp("panel")} style={shareBtnStyle} title="Compartir en WhatsApp">
                           💬
                        </button>
                     </div>
                  </div>
               )}

               <div className="lobby-options" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 10 }}>
                  {opciones.map(({ emoji, label, ruta, color }) => (
                     <div key={ruta} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <button
                           onClick={() => irA(ruta)}
                           style={{ ...btnOutline, borderColor: color, color }}
                           onMouseEnter={(e) =>
                              Object.assign(e.currentTarget.style, {
                                 ...btnOutline,
                                 borderColor: color,
                                 color,
                                 background: `${color}22`,
                                 transform: "translateY(-2px)"
                              })
                           }
                           onMouseLeave={(e) => Object.assign(e.currentTarget.style, { ...btnOutline, borderColor: color, color })}
                        >
                           <span style={{ display: "block", fontSize: 20, marginBottom: 2 }}>{emoji}</span>
                           <span style={{ fontSize: 12, display: "block" }}>{label}</span>
                        </button>
                        <div style={{ display: "flex", gap: 4, justifyContent: "center" }}>
                           <button onClick={() => handleCopyLink(ruta)} style={shareBtnStyle} title="Copiar enlace">
                              {copiedRuta === ruta ? "✅" : "📋"}
                           </button>
                           <button onClick={() => handleWhatsApp(ruta)} style={shareBtnStyle} title="Compartir en WhatsApp">
                              💬
                           </button>
                        </div>
                     </div>
                  ))}
               </div>
            </div>
         </div>
      );
   }

   // ─── PANTALLA PRINCIPAL ──────────────────────────────────────────────────
   return (
      <div className="lobby-page min-h-screen w-full flex items-center justify-center overflow-x-hidden overflow-y-auto" style={bgStyle}>
         <Confetti />
         <style>{cssAnimations}</style>
         <button type="button" className="fixed right-4 top-4 z-20 btn btn-sm btn-warning font-bold" onClick={() => navigate("/instrucciones")}>¿Cómo jugar?</button>

         <div style={{ ...glassCard, maxWidth: 460, width: "100%" }} className="lobby-card px-10 py-12">
            {/* Logo / título */}
            <div style={{ textAlign: "center", marginBottom: 36 }}>
               <div style={{ display: "flex", justifyContent: "center", alignItems: "baseline", gap: 4, marginBottom: 2 }}>
                  <span style={{ ...titleFont, fontSize: 88, color: "#FFD700", lineHeight: 1, animation: "popIn 0.6s cubic-bezier(0.22,1,0.36,1)" }}>
                     100
                  </span>
               </div>
               <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>
                  <span style={{ ...titleFont, fontSize: 30, color: "#FFFFFF", letterSpacing: "0.18em", animation: "fadeSlideUp 0.5s 0.2s both" }}>MEXICANOS</span>
                  <span style={{ ...titleFont, fontSize: 30, color: "#FFFFFF", letterSpacing: "0.18em", animation: "fadeSlideUp 0.5s 0.35s both" }}>DIJERON</span>
               </div>
               <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 12, animation: "fadeSlideUp 0.5s 0.5s both" }}>
                  {["🇲🇽", "🎶", "🎉"].map((e, i) => (
                     <span key={i} style={{ fontSize: 20 }}>
                        {e}
                     </span>
                  ))}
               </div>
               <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 13, marginTop: 10, letterSpacing: "0.06em", animation: "fadeSlideUp 0.5s 0.6s both" }}>
                  Juego multijugador en tiempo real
               </p>
               <VersionSistema className="mt-2 block text-xs text-white/70" />
            </div>

            {location.state?.closedRoom && (
               <p role="status" className="mb-4 text-sm text-center text-amber-200">El panel cerró la sala {location.state.closedRoom}.</p>
            )}
            {resumePath && (
               <button type="button" className="btn btn-outline btn-warning w-full mb-4" onClick={() => navigate(resumePath)}>
                  Retomar sala {new URLSearchParams(resumePath.split("?")[1]).get("room")}
               </button>
            )}
            {/* Botón crear sala */}
            <div style={{ animation: "fadeSlideUp 0.5s 0.7s both" }}>
               <button
                  style={{ ...btnPrimary, opacity: !wsReady ? 0.5 : 1, cursor: !wsReady ? "not-allowed" : "pointer" }}
                  className="w-full"
                  onClick={handleCrear}
                  disabled={!wsReady}
                  onMouseEnter={(e) =>
                     wsReady && Object.assign(e.currentTarget.style, { ...btnPrimary, transform: "translateY(-2px)", boxShadow: "0 8px 32px rgba(255,215,0,0.45)" })
                  }
                  onMouseLeave={(e) => Object.assign(e.currentTarget.style, { ...btnPrimary, opacity: !wsReady ? 0.5 : 1 })}
               >
                  ✦ Crear Sala Nueva
               </button>
            </div>

            {/* Divider */}
            <div style={{ ...divider, margin: "24px 0", animation: "fadeSlideUp 0.5s 0.8s both" }}>
               <span style={dividerLabel}>o únete con un código</span>
            </div>

            {/* Input + botón unirse */}
            <div style={{ display: "flex", gap: 10, animation: "fadeSlideUp 0.5s 0.9s both" }}>
               <input
                  type="text"
                  maxLength={4}
                  value={codigoInput}
                  onChange={(e) => setCodigoInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === "Enter" && handleUnirse()}
                  placeholder="XXXX"
                  style={codeInput}
               />
               <button
                  onClick={handleUnirse}
                  disabled={codigoInput.length < 4 || !wsReady}
                  style={{
                     ...btnJoin,
                     opacity: codigoInput.length < 4 || !wsReady ? 0.45 : 1,
                     cursor: codigoInput.length < 4 || !wsReady ? "not-allowed" : "pointer"
                  }}
                  onMouseEnter={(e) =>
                     codigoInput.length >= 4 && wsReady && Object.assign(e.currentTarget.style, { ...btnJoin, background: "#7C4DFF", transform: "translateY(-2px)" })
                  }
                  onMouseLeave={(e) => Object.assign(e.currentTarget.style, { ...btnJoin, opacity: codigoInput.length < 4 || !wsReady ? 0.45 : 1 })}
               >
                  Unirse →
               </button>
            </div>

            {/* Indicador de conexión */}
            <div style={{ textAlign: "center", marginTop: 24, animation: "fadeSlideUp 0.5s 1s both" }}>
               <span
                  style={{
                     display: "inline-flex",
                     alignItems: "center",
                     gap: 6,
                     fontSize: 12,
                     color: wsReady ? "rgba(100,255,160,0.8)" : "rgba(255,140,100,0.8)"
                  }}
               >
                  <span
                     style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: wsReady ? "#64FFA0" : "#FF8C64",
                        display: "inline-block",
                        animation: wsReady ? "pulse 2s infinite" : "none"
                     }}
                  />
                  {wsReady ? "Servidor conectado" : "Conectando al servidor…"}
               </span>
            </div>
         </div>
      </div>
   );
}

// ─── Decoración de confeti / burbujas animadas ───────────────────────────────
function Confetti() {
   const items = [
      { top: "8%", left: "6%", size: 18, delay: "0s", color: "#FFD700", shape: "circle" },
      { top: "15%", left: "88%", size: 14, delay: "0.4s", color: "#FF6B9D", shape: "square" },
      { top: "72%", left: "5%", size: 12, delay: "0.8s", color: "#4FC3F7", shape: "circle" },
      { top: "80%", left: "92%", size: 16, delay: "0.2s", color: "#AED581", shape: "circle" },
      { top: "45%", left: "3%", size: 10, delay: "1.2s", color: "#FFD700", shape: "square" },
      { top: "30%", left: "95%", size: 11, delay: "0.6s", color: "#FF8A65", shape: "circle" },
      { top: "90%", left: "50%", size: 8, delay: "0.9s", color: "#CE93D8", shape: "square" },
      { top: "5%", left: "50%", size: 9, delay: "1.5s", color: "#80DEEA", shape: "circle" }
   ];
   return (
      <>
         {items.map((item, i) => (
            <div
               key={i}
               style={{
                  position: "fixed",
                  top: item.top,
                  left: item.left,
                  width: item.size,
                  height: item.size,
                  borderRadius: item.shape === "circle" ? "50%" : 3,
                  background: item.color,
                  opacity: 0.35,
                  animation: `float 4s ${item.delay} ease-in-out infinite`,
                  pointerEvents: "none"
               }}
            />
         ))}
      </>
   );
}

// ─── Estilos ─────────────────────────────────────────────────────────────────
const bgStyle = {
   background: "linear-gradient(135deg, #0D0D1A 0%, #1A0533 40%, #0D1A33 100%)",
   position: "relative"
};

const glassCard = {
   background: "rgba(255,255,255,0.06)",
   backdropFilter: "blur(20px)",
   WebkitBackdropFilter: "blur(20px)",
   border: "1px solid rgba(255,255,255,0.12)",
   borderRadius: 28,
   boxShadow: "0 24px 80px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)"
};

const titleFont = {
   fontFamily: "'Bebas Neue', 'Impact', 'Arial Black', sans-serif",
   fontWeight: 900,
   lineHeight: 1
};

const codeBox = {
   background: "rgba(0,0,0,0.35)",
   border: "2px dashed rgba(255,215,0,0.4)",
   borderRadius: 20,
   padding: "20px 0",
   textAlign: "center",
   marginBottom: 24
};

const codeText = {
   fontFamily: "'Bebas Neue', 'Courier New', monospace",
   fontSize: 72,
   fontWeight: 900,
   color: "#FFD700",
   letterSpacing: "0.3em",
   lineHeight: 1,
   textShadow: "0 0 30px rgba(255,215,0,0.4)"
};

const divider = {
   display: "flex",
   alignItems: "center",
   gap: 12,
   margin: "20px 0"
};

const dividerLabel = {
   color: "rgba(255,255,255,0.35)",
   fontSize: 12,
   letterSpacing: "0.08em",
   whiteSpace: "nowrap",
   flex: "0 0 auto",
   padding: "0 4px",
   textTransform: "uppercase",
   background: "transparent"
};

const btnPrimary = {
   display: "block",
   width: "100%",
   padding: "16px 24px",
   background: "linear-gradient(135deg, #FFD700 0%, #FFA000 100%)",
   color: "#1A0533",
   fontWeight: 900,
   fontSize: 17,
   letterSpacing: "0.04em",
   border: "none",
   borderRadius: 16,
   cursor: "pointer",
   transition: "transform 0.2s, box-shadow 0.2s",
   boxShadow: "0 4px 20px rgba(255,215,0,0.25)"
};

const btnOutline = {
   padding: "14px 8px",
   background: "rgba(255,255,255,0.04)",
   border: "1px solid",
   borderRadius: 14,
   cursor: "pointer",
   transition: "transform 0.2s, background 0.2s",
   textAlign: "center",
   fontWeight: 700,
   fontSize: 13
};

const codeInput = {
   flex: 1,
   background: "rgba(255,255,255,0.08)",
   border: "1.5px solid rgba(255,255,255,0.2)",
   borderRadius: 14,
   color: "#FFFFFF",
   fontSize: 28,
   fontWeight: 900,
   letterSpacing: "0.35em",
   textAlign: "center",
   padding: "14px 8px",
   outline: "none",
   transition: "border-color 0.2s",
   fontFamily: "'Bebas Neue', 'Courier New', monospace"
};

const btnJoin = {
   padding: "14px 20px",
   background: "#6200EA",
   color: "#FFFFFF",
   fontWeight: 800,
   fontSize: 15,
   border: "none",
   borderRadius: 14,
   cursor: "pointer",
   transition: "transform 0.2s, background 0.2s",
   whiteSpace: "nowrap",
   letterSpacing: "0.03em"
};

const btnBack = {
   background: "transparent",
   border: "1px solid rgba(255,255,255,0.15)",
   borderRadius: 12,
   cursor: "pointer",
   padding: "6px 16px",
   fontSize: 13,
   color: "rgba(255,255,255,0.6)",
   transition: "opacity 0.15s",
   marginBottom: 4
};

const shareBtnStyle = {
   background: "rgba(255,255,255,0.08)",
   border: "1px solid rgba(255,255,255,0.12)",
   borderRadius: 8,
   cursor: "pointer",
   padding: "2px 8px",
   fontSize: 15,
   lineHeight: "22px",
   transition: "background 0.15s",
   color: "rgba(255,255,255,0.7)"
};

const cssAnimations = `
   @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap');

   @keyframes popIn {
      from { transform: scale(0.5); opacity: 0; }
      to   { transform: scale(1);   opacity: 1; }
   }
   @keyframes fadeSlideUp {
      from { transform: translateY(18px); opacity: 0; }
      to   { transform: translateY(0);    opacity: 1; }
   }
   @keyframes float {
      0%,100% { transform: translateY(0px) rotate(0deg); }
      50%      { transform: translateY(-14px) rotate(10deg); }
   }
   @keyframes pulse {
      0%,100% { opacity: 1; transform: scale(1); }
      50%      { opacity: 0.5; transform: scale(1.4); }
   }
   .lobby-page { padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
   @media (max-width: 600px) {
      .lobby-card { padding: 28px 20px !important; border-radius: 22px !important; }
      .lobby-options { grid-template-columns: 1fr !important; }
   }
`;
