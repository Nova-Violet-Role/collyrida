// Deterministic memory-name-to-id transform shared by the memory tools.
export function slugOf(name) {
    return name.toLowerCase().replace(/\s+/g, "-");
}
//# sourceMappingURL=slug.js.map