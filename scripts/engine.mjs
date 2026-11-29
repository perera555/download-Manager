// Starts the full local engine: browser-login support on, files also saved to ~/Downloads/Download Manager 3D
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const env = {
  ...process.env,
  ALLOW_BROWSER_COOKIES: process.env.ALLOW_BROWSER_COOKIES ?? "1",
  SAVE_DIR: process.env.SAVE_DIR ?? join(homedir(), "Downloads", "Download Manager 3D"),
  PORT: process.env.PORT ?? "3000",
};

console.log(`\n  ⬇  Download Manager 3D engine → http://localhost:${env.PORT}`);
console.log(`     Files are also saved to: ${env.SAVE_DIR}\n`);

const run = (args) =>
  new Promise((resolve, reject) => {
    const p = spawn("npx", ["next", ...args], { stdio: "inherit", env, shell: true });
    p.on("exit", (c) => (c === 0 ? resolve() : reject(new Error(`next ${args[0]} exited ${c}`))));
  });

await run(["build"]);
await run(["start", "-p", env.PORT]);
