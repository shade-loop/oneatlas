export function slugify(input: string) {
  return input
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function titleCase(input: string) {
  return input
    .replace(/[_-]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function singularize(input: string) {
  return input.endsWith("ies") ? `${input.slice(0, -3)}y` : input.endsWith("s") ? input.slice(0, -1) : input;
}

export function nowIso() {
  return new Date().toISOString();
}

export function roughTokens(value: string) {
  return Math.max(1, Math.ceil(value.length / 4));
}
