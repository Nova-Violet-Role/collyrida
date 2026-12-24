// Deterministic memory-name-to-id transform shared by the memory tools.
export function slugOf(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-")
}
