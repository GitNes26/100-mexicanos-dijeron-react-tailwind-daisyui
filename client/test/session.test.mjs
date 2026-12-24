import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import packageInfo from "../package.json" with { type: "json" };
import defaultBank from "../src/data/question-banks/data-torreon-90-2026.json" with { type: "json" };
import { createServer } from "vite";
import { startServer } from "../../server/test/startServer.mjs";

test("Las cuatro pantallas se recuperan de cortes, suspensión, recargas y cambio de dispositivo", { timeout: 120000 }, async () => {
   const directory = await mkdtemp(join(tmpdir(), "mxdj-browser-"));
   let server;
   let vite;
   let browser;
   try {
      server = await startServer(directory);
      process.env.VITE_WS_URL = server.url;
      vite = await createServer({
         root: fileURLToPath(new URL("../", import.meta.url)),
         server: { host: "127.0.0.1", port: 0, hmr: false }
      });
      await vite.listen();
      const origin = `http://127.0.0.1:${vite.httpServer.address().port}/`;
      browser = await chromium.launch({ channel: process.env.MXDJ_BROWSER_CHANNEL || "chrome", headless: true });
      const failures = [];
      async function device(mobile = false) {
         const context = await browser.newContext({
            viewport: mobile ? { width: 430, height: 850 } : { width: 1600, height: 950 },
            isMobile: mobile,
            hasTouch: mobile
         });
         await context.addInitScript(() => {
            window.soundsStarted = 0;
            const createGain = AudioContext.prototype.createGain;
            AudioContext.prototype.createGain = function () {
               const output = createGain.call(this);
               window.audioOutput = output;
               return output;
            };
            const original = AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start = function (...args) {
               original.apply(this, args);
               window.soundsStarted++;
            };
         });
         const page = await context.newPage();
         page.setDefaultTimeout(15000);
         page.on("pageerror", (err) => failures.push(err.message));
         return { context, page };
      }

      const panel = await device();
      const versionLabel = `Versión ${packageInfo.version}`;
      const versionOn = ({ page }) => page.getByText(versionLabel, { exact: true }).waitFor();
      await panel.page.goto(origin);
      await versionOn(panel);
      await panel.page.getByRole("button", { name: /Crear Sala Nueva/ }).click();
      await panel.page.getByRole("heading", { name: "¡Sala Lista!" }).waitFor();
      await versionOn(panel);
      await panel.page.getByRole("button", { name: /Panel de Control/ }).click();
      await panel.page.getByRole("button", { name: "Cerrar Sala" }).waitFor();
      await versionOn(panel);
      const privateLink = panel.page.url();
      const [room] = privateLink.match(/(?<=room=)[A-Z0-9]{4}/);
      assert.match(privateLink, /&key=[a-f0-9]{64}$/);
      const [board, red, blue] = await Promise.all([device(), device(true), device(true)]);
      const paths = ["tablero", "control/1", "control/2"].map((path) => `${origin}#/${path}?room=${room}`);
      await Promise.all([board, red, blue].map(({ page }, index) => page.goto(paths[index])));
      await board.page.getByText("EN LÍNEA", { exact: true }).waitFor();
      await board.page.getByLabel(`Conexión activa. Sala ${room}`).getByText(versionLabel, { exact: true }).waitFor();
      await red.page.getByText("ESPERANDO PREGUNTA").waitFor();
      await blue.page.getByText("ESPERANDO PREGUNTA").waitFor();
      await Promise.all([versionOn(red), versionOn(blue)]);

      const activateAudio = ({ page }) => page.getByRole("button", { name: "Activar audio", exact: true });
      const deactivateAudio = ({ page }) => page.getByRole("button", { name: "Desactivar audio", exact: true });
      const soundsStarted = ({ page }) => page.evaluate(() => window.soundsStarted);
      const waitForAudio = ({ page }, count) => page.waitForFunction((expected) => window.soundsStarted === expected, count);
      const repeatAnswer = panel.page.getByRole("button", { name: "R/E", exact: true });
      const volume = ({ page }) => page.getByRole("slider", { name: "Volumen" });
      const outputVolume = ({ page }) => page.evaluate(() => Math.round(window.audioOutput.gain.value * 100));
      assert.equal(await volume(board).inputValue(), "100");
      await volume(board).press("Home");
      await volume(board).press("ArrowRight");
      assert.equal(await volume(panel).inputValue(), "100");
      await activateAudio(board).click();
      await waitForAudio(board, 1);
      assert.equal(await outputVolume(board), 1);
      await activateAudio(panel).waitFor();
      await repeatAnswer.click();
      await waitForAudio(board, 2);
      assert.equal(await soundsStarted(panel), 0);

      await activateAudio(panel).click();
      await waitForAudio(panel, 1);
      await volume(panel).press("End");
      await volume(panel).press("ArrowLeft");
      assert.equal(await outputVolume(panel), 99);
      assert.equal(await outputVolume(board), 1);
      await repeatAnswer.click();
      await Promise.all([waitForAudio(board, 3), waitForAudio(panel, 2)]);

      await deactivateAudio(board).click();
      await repeatAnswer.click();
      await waitForAudio(panel, 3);
      assert.equal(await soundsStarted(board), 3);

      const sameBrowserBoard = await panel.context.newPage();
      await sameBrowserBoard.goto(paths[0]);
      await activateAudio({ page: sameBrowserBoard }).waitFor();
      assert.equal(await volume({ page: sameBrowserBoard }).inputValue(), "100");
      await sameBrowserBoard.close();

      await Promise.all([panel.page.reload(), board.page.reload()]);
      await Promise.all([deactivateAudio(panel).waitFor(), activateAudio(board).waitFor()]);
      assert.equal(await volume(board).inputValue(), "1");
      assert.equal(await volume(panel).inputValue(), "99");
      assert.equal(await soundsStarted(panel), 0);
      await repeatAnswer.click();
      await waitForAudio(panel, 1);
      assert.equal(await outputVolume(panel), 99);
      assert.equal(await soundsStarted(board), 0);
      await deactivateAudio(panel).click();

      const names = panel.page.getByPlaceholder("Nombre", { exact: true });
      await names.nth(0).fill("Truenos");
      await names.nth(1).fill("Cometas");
      await panel.page.getByPlaceholder("Ptos", { exact: true }).first().fill("42");
      await panel.page.getByRole("button", { name: /Iniciar juego/ }).click();
      const question = "Menciona un lugar emblemático de Torreón";
      const answer = "Cristo de las Noas";
      const random = panel.page.getByRole("button", { name: "Pregunta Random" });
      const category = panel.page.getByLabel("Categorías", { exact: true });
      const search = panel.page.getByPlaceholder("Ingresa tu busqueda...");
      const preview = panel.page.getByRole("region", { name: "Vista previa de la pregunta" }).getByRole("heading");
      await category.selectOption("comida");
      await random.click();
      const previewText = await preview.textContent();
      assert.ok(defaultBank.preguntas.some(({ texto, categoria }) => texto === previewText && categoria === "comida"));
      await search.fill(question);
      assert.equal(await random.isDisabled(), true);
      await category.selectOption("");
      await random.click();
      assert.equal(await preview.textContent(), question);
      await category.selectOption("cultura local");
      await random.click();
      assert.equal(await preview.textContent(), question);
      await panel.page.getByRole("button", { name: "Enviar al tablero" }).click();

      const clearTeam = panel.page.getByRole("button", { name: "Quitar equipo activo" });
      const redBuzzer = red.page.getByRole("button", { name: /PRESIONA AHORA/ });
      await redBuzzer.waitFor();
      assert.equal(await random.isDisabled(), true);
      await clearTeam.and(panel.page.locator(":disabled")).waitFor();
      await redBuzzer.tap({ force: true });
      await red.page.getByText("¡GANASTE EL TURNO!").waitFor();
      await clearTeam.click();
      await redBuzzer.waitFor();
      await blue.page.getByRole("button", { name: /PRESIONA AHORA/ }).waitFor();
      await clearTeam.and(panel.page.locator(":disabled")).waitFor();

      const suddenDeath = panel.page.getByText(/^Muerte Subita:/);
      await panel.page.getByText("Muerte Subita", { exact: true }).locator("..")
         .getByRole("button", { name: "Activar", exact: true }).click();
      await suddenDeath.filter({ hasText: "SI" }).waitFor();
      await board.page.getByText("MUERTE SUBITA ACTIVADA", { exact: true }).waitFor();
      await activateAudio(board).click();
      await waitForAudio(board, 1);
      await board.page.keyboard.press("1");
      await red.page.getByText("¡GANASTE EL TURNO!").waitFor();
      await waitForAudio(board, 2);
      await clearTeam.click();
      await redBuzzer.waitFor();

      await panel.page.getByRole("button", { name: "ACTIVAR", exact: true }).nth(1).click();
      await blue.page.getByText("¡GANASTE EL TURNO!").waitFor();
      await waitForAudio(board, 3);
      await deactivateAudio(board).click();
      await clearTeam.click();
      await redBuzzer.waitFor();
      await blue.page.getByRole("button", { name: /PRESIONA AHORA/ }).waitFor();
      await clearTeam.and(panel.page.locator(":disabled")).waitFor();
      assert.match(await suddenDeath.textContent(), /SI$/);
      await board.page.getByText(question, { exact: true }).waitFor();

      const lifecycle = await board.context.newCDPSession(board.page);
      await lifecycle.send("Page.setWebLifecycleState", { state: "frozen" });
      await red.context.setOffline(true);
      await red.page.getByRole("heading", { name: "Conectando tu pulsador…" }).waitFor();
      await panel.context.setOffline(true);
      await panel.page.getByRole("heading", { name: "Conectando el panel…" }).waitFor();
      await blue.page.getByRole("button", { name: /PRESIONA AHORA/ }).tap({ force: true });
      await blue.page.getByText("¡GANASTE EL TURNO!").waitFor();
      await panel.context.setOffline(false);
      await panel.page.getByRole("button", { name: "Cerrar Sala" }).waitFor();
      assert.match(await panel.page.getByText(/^Equipo:/).textContent(), /Equipo:\s*2/);
      await panel.page.locator("li").filter({ hasText: answer }).filter({ hasText: /^1\./ }).first().click();
      await panel.page.locator("li.text-green-400").filter({ hasText: answer }).waitFor();
      await panel.page.getByRole("button", { name: "1", exact: true }).click();
      await panel.page.getByRole("button", { name: "2", exact: true }).waitFor();
      await panel.page.getByRole("button", { name: "Activar Contador" }).click();
      await panel.page.getByRole("button", { name: /Desactivar \(\d+s\)/ }).waitFor();

      await red.context.setOffline(false);
      await red.page.getByText("OTRO EQUIPO GANÓ EL TURNO").waitFor();
      await lifecycle.send("Page.setWebLifecycleState", { state: "active" });
      await board.page.getByText(answer, { exact: false }).waitFor();
      await board.page.reload();
      await board.page.getByText(answer, { exact: false }).waitFor();

      // Todos los dispositivos salen. Un navegador nuevo abre cada enlace sin almacenamiento previo.
      await Promise.all([panel, board, red, blue].map(async ({ context }) => {
         await context.setOffline(true);
         await context.close();
      }));
      const [newPanel, newBoard, newRed, newBlue] = await Promise.all([device(), device(), device(true), device(true)]);
      await Promise.all([newPanel, newBoard, newRed, newBlue].map(({ page }, index) =>
         page.goto([privateLink, ...paths][index])));
      await newPanel.page.getByRole("button", { name: "Cerrar Sala" }).waitFor();
      await newPanel.page.locator("li.text-green-400").filter({ hasText: answer }).waitFor();
      assert.equal(await newPanel.page.getByPlaceholder("Ptos", { exact: true }).first().inputValue(), "42");
      assert.equal(await newPanel.page.getByRole("button", { name: "1", exact: true }).isDisabled(), true);
      assert.equal(await newPanel.page.getByRole("button", { name: "2", exact: true }).isEnabled(), true);
      await newBoard.page.getByText(answer, { exact: false }).waitFor();
      await newRed.page.getByText("OTRO EQUIPO GANÓ EL TURNO").waitFor();
      await newBlue.page.getByText("¡GANASTE EL TURNO!").waitFor();

      await newPanel.page.goto(origin);
      await newPanel.page.getByRole("button", { name: `Retomar sala ${room}` }).click();
      await newPanel.page.locator("li.text-green-400").filter({ hasText: answer }).waitFor();

      const guest = await device();
      await guest.page.goto(origin);
      await guest.page.getByPlaceholder("XXXX").fill(room);
      await guest.page.getByRole("button", { name: /Unirse/ }).click();
      await guest.page.getByRole("heading", { name: "¡Estás dentro!" }).waitFor();
      await versionOn(guest);
      await guest.page.goto(`${origin}#/panel?room=${room}`);
      await guest.page.getByRole("heading", { name: /Abre el enlace privado del panel/ }).waitFor();

      // Tras un reinicio inesperado del proceso, las páginas abiertas vuelven a la misma ronda.
      const port = server.port;
      await server.stop();
      await Promise.all([
         newPanel.page.getByRole("heading", { name: "Conectando el panel…" }).waitFor(),
         newBoard.page.getByRole("heading", { name: "Conectando el tablero…" }).waitFor(),
         newBlue.page.getByRole("heading", { name: "Conectando tu pulsador…" }).waitFor()
      ]);
      server = await startServer(directory, { port });
      await newPanel.page.locator("li.text-green-400").filter({ hasText: answer }).waitFor();
      await newBoard.page.getByText(answer, { exact: false }).waitFor();
      await newBlue.page.getByText("¡GANASTE EL TURNO!").waitFor();

      await newPanel.page.getByRole("button", { name: "2", exact: true }).click();
      await newPanel.page.getByRole("button", { name: "3", exact: true }).click();
      await newRed.page.getByText("¡GANASTE EL TURNO!").waitFor();

      const boardRoundScore = newBoard.page.getByLabel("Puntaje acumulado de la ronda");
      const panelRoundScore = newPanel.page.getByLabel("Puntaje acumulado de la ronda");
      const decisiveAnswer = newBoard.page.getByText("2. Plaza Mayor", { exact: true });
      const celebration = newBoard.page.getByRole("dialog", { name: /Ronda para el equipo 1/ });
      await newPanel.page.locator("li").filter({ hasText: /^2\. Plaza Mayor/ }).first().click();
      await decisiveAnswer.waitFor();
      await boardRoundScore.filter({ hasText: /^60$/ }).waitFor();
      assert.equal(await celebration.count(), 0);
      await decisiveAnswer.locator("..").getByText("25", { exact: true }).waitFor();
      assert.equal(await celebration.count(), 0);
      await celebration.getByText("60 PUNTOS DE LA RONDA", { exact: true }).waitFor();
      assert.equal(await boardRoundScore.textContent(), "60");
      assert.equal(await panelRoundScore.textContent(), "60");
      assert.equal(await newPanel.page.getByPlaceholder("Ptos", { exact: true }).first().inputValue(), "102");
      await celebration.waitFor({ state: "detached" });
      await boardRoundScore.filter({ hasText: /^0$/ }).waitFor();
      await panelRoundScore.filter({ hasText: /^0$/ }).waitFor();
      assert.equal(await newPanel.page.getByPlaceholder("Ptos", { exact: true }).first().inputValue(), "102");

      await newPanel.page.getByText("Las respuestas pendientes suman al tablero. Sus puntos quedan sin asignar.", { exact: true }).waitFor();
      await activateAudio(newBoard).click();
      await waitForAudio(newBoard, 1);
      const unassignedBoardScore = newBoard.page.getByLabel("Puntos sin asignar", { exact: true });
      const unassignedPanelScore = newPanel.page.getByLabel("Puntos sin asignar", { exact: true });
      for (const [index, answer, points, total] of [
         [3, "Canal de la Perla", 18, 18],
         [4, "Bosque Venustiano Carranza", 13, 31],
         [5, "Teatro Isauro Martínez", 9, 40]
      ]) {
         const answerLabel = `${index}. ${answer}`;
         await newPanel.page.getByRole("region", { name: "Vista previa de la pregunta" })
            .locator("li").filter({ hasText: answerLabel }).click();
         await waitForAudio(newBoard, index - 1);
         const visibleAnswer = newBoard.page.getByText(answerLabel, { exact: true });
         await visibleAnswer.locator("..").getByText(String(points), { exact: true }).waitFor();
         assert.equal(await unassignedBoardScore.textContent(), String(total));
         assert.equal(await unassignedPanelScore.textContent(), String(total));
      }
      await deactivateAudio(newBoard).click();
      await newBoard.page.reload();
      await unassignedBoardScore.waitFor();
      assert.equal(await unassignedBoardScore.textContent(), "40");
      assert.deepEqual(await newPanel.page.getByPlaceholder("Ptos", { exact: true }).evaluateAll((inputs) => inputs.map((input) => input.value)), ["102", "0"]);
      assert.equal(await celebration.count(), 0);

      const bibleQuestion = defaultBank.preguntas.find(({ categoria }) => categoria === "Biblia");
      const biblePreview = newPanel.page.getByRole("region", { name: "Vista previa de la pregunta" });
      const bibleReferences = biblePreview.getByRole("heading", { name: "Referencias bíblicas" });
      assert.equal(await bibleReferences.count(), 0);
      await newPanel.page.getByLabel("Categorías", { exact: true }).selectOption("Biblia");
      await newPanel.page.getByPlaceholder("Ingresa tu busqueda...").fill(bibleQuestion.texto);
      await newPanel.page.getByText(bibleQuestion.texto, { exact: true }).click();
      await bibleReferences.waitFor();
      for (const reference of bibleQuestion.referencias) {
         await biblePreview.getByText(reference, { exact: true }).waitFor();
      }
      await newPanel.page.getByRole("button", { name: "Enviar al tablero" }).click();
      await newBoard.page.getByText(bibleQuestion.texto, { exact: true }).waitFor();
      assert.equal(await boardRoundScore.textContent(), "0");
      await newRed.page.getByText("¡PRESIONA AHORA!", { exact: true }).waitFor();
      await newBlue.page.getByText("¡PRESIONA AHORA!", { exact: true }).waitFor();
      for (const { page } of [newBoard, newRed, newBlue]) {
         assert.equal(await page.getByText("Referencias bíblicas", { exact: true }).count(), 0);
         assert.equal(await page.getByText(bibleQuestion.referencias[0], { exact: true }).count(), 0);
      }

      await newRed.context.setOffline(true);
      await newRed.page.getByRole("heading", { name: "Conectando tu pulsador…" }).waitFor();
      await newPanel.page.getByRole("button", { name: "Cerrar Sala" }).click();
      await newPanel.page.getByRole("button", { name: "Sí, cerrar sala" }).click();
      for (const { page } of [newPanel, newBoard, newBlue]) {
         await page.getByRole("button", { name: /Crear Sala Nueva/ }).waitFor();
      }
      await newRed.context.setOffline(false);
      await newRed.page.getByRole("button", { name: /Crear Sala Nueva/ }).waitFor();
      assert.deepEqual(failures, []);
   } finally {
      await browser?.close();
      await vite?.close();
      await server?.stop();
      await rm(directory, { recursive: true, force: true });
   }
});
