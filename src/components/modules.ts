import type { Module } from "@/db/enums";

export const MODULE_LABELS: Record<Module, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

export const MODULE_SHORT: Record<Module, string> = {
  m1: "M1",
  m2: "M2",
  bio: "Bio",
  chem: "Chem",
  phys: "Phys",
};

export function moduleLabel(module: Module | null | undefined): string {
  if (!module) return "—";
  return MODULE_LABELS[module] ?? module;
}
