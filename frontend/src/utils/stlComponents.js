// Most CAD exporters write each solid's triangles together. Close a shell
// only when every edge is paired, so touching boards can still come apart.
// Interleaved, open or very large models retain the original single mesh.
export function stlComponents(positions) {
  const count = positions.length / 9;
  if (count > 30000) return [];
  const vertices = new Map(), edges = new Set(), components = [];
  let start = 0;
  for (let i = 0; i < count; i++) {
    const ids = [0, 3, 6].map(offset => {
      const start = i * 9 + offset;
      const key = `${positions[start]},${positions[start + 1]},${positions[start + 2]}`;
      if (!vertices.has(key)) vertices.set(key, vertices.size);
      return vertices.get(key);
    });
    ids.forEach((a, index) => {
      const b = ids[(index + 1) % 3];
      const key = Math.min(a, b) * count * 3 + Math.max(a, b);
      if (!edges.delete(key)) edges.add(key);
    });
    if (!edges.size) {
      if (components.length === 200) return [];
      components.push(positions.subarray(start, (i + 1) * 9));
      start = (i + 1) * 9;
    }
  }
  return edges.size || components.length < 2 ? [] : components;
}
