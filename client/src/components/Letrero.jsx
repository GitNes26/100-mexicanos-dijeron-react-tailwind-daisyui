export default function Letrero({ titulo, mensaje }) {
   return (
      <div className="fixed inset-0 flex items-center justify-center z-[999] pointer-events-none">
         <div className="bg-red-700 text-white text-6xl font-black text-center rounded-2xl px-16 py-10 shadow-2xl animate-pulse border-8 border-yellow-400">
            {titulo}
            {mensaje && <div className="text-3xl font-normal mt-4">{mensaje}</div>}
         </div>
      </div>
   );
}
