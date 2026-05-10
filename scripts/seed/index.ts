// Orchestrator — runs each seed in sequence. Each step is idempotent.
// Topics seed exits with code 2 if content/topic_taxonomy.json is absent;
// the orchestrator treats that as a soft skip rather than a failure so the
// other seeds still complete.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const steps = [
  { name: "courses", script: "scripts/seed/seed-courses.ts", required: true },
  { name: "schools", script: "scripts/seed/seed-schools.ts", required: true },
  { name: "topics", script: "scripts/seed/seed-topics.ts", required: false },
];

let hadFailure = false;
for (const step of steps) {
  if (step.name === "topics" && !existsSync("content/topic_taxonomy.json")) {
    console.log(`[skip] topics — content/topic_taxonomy.json not yet provided`);
    continue;
  }
  console.log(`\n[run] ${step.name}`);
  const res = spawnSync("tsx", [step.script], { stdio: "inherit" });
  if (res.status !== 0) {
    if (step.required) {
      console.error(`[fail] ${step.name} (exit ${res.status})`);
      hadFailure = true;
    } else {
      console.warn(`[warn] ${step.name} (exit ${res.status})`);
    }
  }
}

process.exit(hadFailure ? 1 : 0);
