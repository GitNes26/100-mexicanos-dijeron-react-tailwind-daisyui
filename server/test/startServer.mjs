import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export async function startServer(directory, { port = 0, heartbeat = 5000 } = {}) {
   const processServer = spawn(process.execPath, [fileURLToPath(new URL("../server.js", import.meta.url))], {
      env: { ...process.env, PORT: String(port), MXDJ_ROOMS_DIR: directory, MXDJ_HEARTBEAT_MS: String(heartbeat) },
      stdio: ["ignore", "pipe", "inherit"]
   });
   const lines = createInterface({ input: processServer.stdout });
   const [line] = await Promise.race([
      once(lines, "line"),
      once(processServer, "exit").then(([code]) => { throw new Error(`El servidor terminó con código ${code}`); })
   ]);
   const listeningPort = Number(line.match(/\d+$/)?.[0]);
   return {
      url: `ws://127.0.0.1:${listeningPort}`,
      port: listeningPort,
      async stop() {
         if (processServer.exitCode !== null || processServer.signalCode !== null) return;
         const exit = once(processServer, "exit");
         processServer.kill();
         await exit;
      }
   };
}
