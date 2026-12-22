import { useJuegoContext } from "../contexts/JuegoContext";

export default function AudioToggle({ className }) {
   const { audioActivo, activandoAudio, cambiarAudio, volumenAudio, cambiarVolumen } = useJuegoContext();

   return (
      <div className={className}>
         <button type="button" className="btn btn-xs btn-neutral whitespace-nowrap" disabled={activandoAudio} onClick={cambiarAudio}>
            {activandoAudio ? "Activando audio…" : audioActivo ? "Desactivar audio" : "Activar audio"}
         </button>
         <label className="flex items-center gap-1.5 whitespace-nowrap rounded-md bg-black/80 px-2 py-0.5 text-xs font-medium text-white">
            <span>Volumen</span>
            <input
               type="range"
               min={0}
               max={100}
               value={volumenAudio}
               aria-label="Volumen"
               aria-valuetext={`${volumenAudio}%`}
               onChange={(event) => cambiarVolumen(event.target.valueAsNumber)}
               className="h-4 w-16 accent-yellow-400"
            />
            <span aria-hidden="true" className="w-8 text-right tabular-nums">{volumenAudio}%</span>
         </label>
      </div>
   );
}
