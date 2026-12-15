import { AnimatePresence, motion as Motion } from "framer-motion";

export default function RespuestaCard({ index, preguntaIdx, revelada, showPoints, respuesta }) {
   return (
      <Motion.div
         layout
         className={`relative w-full p-3 rounded-md bg-black text-success overflow-hidden`}
      >
         <AnimatePresence mode="popLayout">
            {!revelada ? (
               <Motion.div
                  key={`placeholder-preguntaIdx-${preguntaIdx}`}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.6 }}
                  className="flex justify-between items-center"
               >
                  <div className="text-3xl font-semibold">{index + 1}. .....................................................................................</div>
                  <div className="text-3xl font-semibold">....</div>
               </Motion.div>
            ) : (
               <Motion.div
                  key={`respuesta-${preguntaIdx}`}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.6 }}
                  className="flex justify-between items-center"
               >
                  <div className="text-3xl font-bold">
                     {index + 1}. {respuesta?.texto}
                  </div>
                  {showPoints ? (
                     <Motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="text-3xl font-bold">
                        {respuesta?.puntos}
                     </Motion.div>
                  ) : (
                     <div className="text-3xl font-semibold">....</div>
                  )}
               </Motion.div>
            )}
         </AnimatePresence>
      </Motion.div>
   );
}
