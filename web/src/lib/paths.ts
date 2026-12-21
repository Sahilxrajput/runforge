export const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export const dirname = (path: string) =>
  path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";

export const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);

/** True when `path` is `target` or lives somewhere inside it. */
export const isWithin = (path: string, target: string) =>
  path === target || path.startsWith(`${target}/`);

export function validateName(name: string): string | null {
  if (!name) return "A name is required";
  if (name.includes("/") || name.includes("\\")) return "Slashes are not allowed";
  if (name === "." || name === ".." || name === "__proto__") return "That name is reserved";
  return null;
}
