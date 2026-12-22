import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import sounds from "../const/sounds";

const MAX_VOLUME = 100;
const audioPreferenceKey = (screen) => `mxdj:audio:${screen}`;
const volumePreferenceKey = (screen) => `mxdj:volume:${screen}`;

function readPreference(key) {
   try {
      return localStorage.getItem(key);
   } catch {
      return null;
   }
}

function writePreference(key, value) {
   try {
      localStorage.setItem(key, String(value));
   } catch {
      // La configuración sigue disponible en la pestaña actual.
   }
}

function readVolume(screen) {
   const saved = Number(readPreference(volumePreferenceKey(screen)) ?? MAX_VOLUME);
   return Number.isFinite(saved) && saved >= 0 && saved <= MAX_VOLUME ? saved : MAX_VOLUME;
}

async function decodeSound(context, url) {
   const response = await fetch(url);
   if (!response.ok) throw new Error("No se pudo cargar el sonido");
   return context.decodeAudioData(await response.arrayBuffer());
}

export default function useSound(role) {
   const screen = useRef(role);
   const contextRef = useRef(null);
   const outputRef = useRef(null);
   const gestureResume = useRef(null);
   const buffers = useRef(new Map());
   const playing = useRef(new Map());
   const [enabled, setEnabled] = useState(() => ({
      tablero: readPreference(audioPreferenceKey("tablero")) === "true",
      panel: readPreference(audioPreferenceKey("panel")) === "true"
   }));
   const preferences = useRef(enabled);
   const [volumes, setVolumes] = useState(() => ({ tablero: readVolume("tablero"), panel: readVolume("panel") }));
   const volume = Object.hasOwn(volumes, role) ? volumes[role] : MAX_VOLUME;
   const currentVolume = useRef(volume);
   const [starting, setStarting] = useState(false);

   const stop = useCallback((name) => {
      const sound = playing.current.get(name);
      playing.current.delete(name);
      sound?.source?.stop();
   }, []);

   const stopAll = useCallback(() => {
      for (const name of playing.current.keys()) stop(name);
   }, [stop]);

   useLayoutEffect(() => {
      screen.current = role;
      return stopAll;
   }, [role, stopAll]);

   useLayoutEffect(() => {
      currentVolume.current = volume;
      if (outputRef.current) outputRef.current.gain.value = volume / MAX_VOLUME;
   }, [volume]);

   useEffect(() => () => {
      const context = contextRef.current;
      contextRef.current = null;
      outputRef.current = null;
      buffers.current.clear();
      if (context) void context.close();
   }, []);

   const load = useCallback((context, name) => {
      if (!buffers.current.has(name)) {
         const pending = decodeSound(context, sounds[name]).catch((error) => {
            if (buffers.current.get(name) === pending) buffers.current.delete(name);
            throw error;
         });
         buffers.current.set(name, pending);
      }
      return buffers.current.get(name);
   }, []);

   const getContext = useCallback(() => {
      if (contextRef.current) return contextRef.current;

      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      const context = new AudioContext();
      const output = context.createGain();
      output.gain.value = currentVolume.current / MAX_VOLUME;
      output.connect(context.destination);
      contextRef.current = context;
      outputRef.current = output;
      return context;
   }, []);

   const audioEnabled = enabled[role] === true;
   useEffect(() => {
      if (!audioEnabled) return;

      let context;
      try {
         context = getContext();
      } catch {
         return;
      }

      function resumeFromGesture() {
         if (context.state === "running" || gestureResume.current) return;
         const pending = context.resume().catch(() => {});
         gestureResume.current = pending;
         void pending.then(() => {
            if (gestureResume.current === pending) gestureResume.current = null;
         });
      }

      if (context.state !== "running") void context.resume().catch(() => {});
      for (const name of Object.keys(sounds)) void load(context, name).catch(() => {});
      // Si el navegador pide interacción tras recargar, cualquier gesto puede reanudar el audio.
      window.addEventListener("click", resumeFromGesture, true);
      window.addEventListener("keydown", resumeFromGesture, true);
      return () => {
         gestureResume.current = null;
         window.removeEventListener("click", resumeFromGesture, true);
         window.removeEventListener("keydown", resumeFromGesture, true);
      };
   }, [audioEnabled, role, getContext, load]);

   const start = useCallback(async (name) => {
      const context = contextRef.current;
      if (!context || !Object.hasOwn(sounds, name)) return false;
      const pending = gestureResume.current;
      if (context.state !== "running" && !pending) return false;

      stop(name);
      const sound = {};
      playing.current.set(name, sound);
      try {
         if (context.state !== "running") await pending;
         if (playing.current.get(name) !== sound || context.state !== "running") return false;

         const buffer = await load(context, name);
         if (playing.current.get(name) !== sound || context.state !== "running") return false;

         const source = context.createBufferSource();
         source.buffer = buffer;
         source.connect(outputRef.current);
         source.onended = () => {
            source.disconnect();
            if (playing.current.get(name) === sound) playing.current.delete(name);
         };
         source.start();
         sound.source = source;
         return true;
      } catch {
         return false;
      } finally {
         if (!sound.source && playing.current.get(name) === sound) playing.current.delete(name);
      }
   }, [load, stop]);

   const play = useCallback((name) => {
      if (preferences.current[screen.current] === true) void start(name);
   }, [start]);

   function setScreenEnabled(target, value) {
      preferences.current = { ...preferences.current, [target]: value };
      setEnabled(preferences.current);
      writePreference(audioPreferenceKey(target), value);
   }

   function changeVolume(value) {
      const target = screen.current;
      if (!Object.hasOwn(volumes, target)) return;
      setVolumes((previous) => ({ ...previous, [target]: value }));
      writePreference(volumePreferenceKey(target), value);
   }

   async function toggle() {
      const target = screen.current;
      if (!Object.hasOwn(preferences.current, target) || starting) return;
      if (preferences.current[target]) {
         setScreenEnabled(target, false);
         stopAll();
         return;
      }

      setStarting(true);
      try {
         const context = getContext();
         await context.resume();
         if (screen.current !== target) return;
         if (!(await start("botonazo"))) return screen.current === target ? false : undefined;
         setScreenEnabled(target, true);
      } catch {
         return false;
      } finally {
         setStarting(false);
      }
   }

   return { enabled: audioEnabled, starting, volume, changeVolume, toggle, play, stop, stopAll };
}
