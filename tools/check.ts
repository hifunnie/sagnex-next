import { spawn } from "node:child_process";

/** 同时运行全部检查，任何一项没通过都算失败。 */
const JOBS = [
  "tsc -p packages/domain",
  "tsc -p packages/server",
  "tsc -p packages/mcp",
  "tsc -p packages/web",
  "tsc -p e2e",
  "npm run -s lint",
  "npm run -s lint:css",
  "npm run -s rules",
  "npm run -s test",
  "npm run -s e2e",
];

const run = (job: string) =>
  new Promise<boolean>((resolve) => {
    let output = "";
    const child = spawn("npx", ["--no-install", "-c", job], { stdio: ["ignore", "pipe", "pipe"] });
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (part: Buffer) => (output += part.toString()));
    child.on("close", (code) => {
      console.log(`${code === 0 ? "通过" : "没通过"}  ${job}`);
      if (code !== 0) console.log(output);
      resolve(code === 0);
    });
  });

const results = await Promise.all(JOBS.map(run));
if (results.includes(false)) process.exit(1);
