// Re-export every schema table AND every pgEnum so drizzle-kit picks them up
// from a single entrypoint (drizzle.config.ts schema path).
export * from "../enums";
export * from "./schools";
export * from "./users";
export * from "./courses";
export * from "./topics";
export * from "./content";
export * from "./sets";
export * from "./sessions";
export * from "./actions";
export * from "./curriculum";
export * from "./diagnostic";
export * from "./outcomes";
export * from "./auth";
export * from "./auth-tokens";
export * from "./onboarding";
export * from "./content-audit";
