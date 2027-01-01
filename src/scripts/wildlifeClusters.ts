export const wildlifeClusterDistance = 34;

// Match the atlas's existing screen-distance grouping. Every point belongs to
// exactly one group, anchored by its first point in the filtered dataset.
export function clusterWildlife<T>(
  points: readonly T[],
  coordinates: (point: T) => { longitude: number; latitude: number },
  scale: number,
  verticalScale = scale,
): T[][] {
  type Group = { x: number; y: number; index: number; points: T[] };
  const groups: Group[] = [];
  const cells = new Map<string, Group[]>();
  const cellSize = wildlifeClusterDistance;
  for (const point of points) {
    const position = coordinates(point);
    const x = position.longitude * scale, y = position.latitude * verticalScale;
    const cx = Math.floor(x / cellSize), cy = Math.floor(y / cellSize);
    let match: Group | undefined;
    // Only anchors in these nine cells can be within the clustering radius.
    // When several match, keep the desktop's original first-anchor ordering.
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const group of cells.get((cx + dx) + ',' + (cy + dy)) ?? []) {
        if ((!match || group.index < match.index) && Math.hypot(x - group.x, y - group.y) < cellSize) match = group;
      }
    }
    if (match) match.points.push(point);
    else {
      const group = { x, y, index: groups.length, points: [point] };
      groups.push(group);
      const key = cx + ',' + cy;
      const cell = cells.get(key);
      if (cell) cell.push(group);
      else cells.set(key, [group]);
    }
  }
  return groups.map(group => group.points);
}
