import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clusterWildlife } from '../src/scripts/wildlifeClusters.ts';

const points = [
  { longitude: 0, latitude: 0 },
  { longitude: 1, latitude: 1 },
  { longitude: 12, latitude: 0 },
  { longitude: 1, latitude: 1 },
  { longitude: 0, latitude: 16 },
];
const coordinates = (p: typeof points[number]) => p;

test('wildlife clusters contain every matching location exactly once and split as you zoom', () => {
  const overview = clusterWildlife(points, coordinates, 1);
  assert.deepEqual(overview, [points]);
  const zoomed = clusterWildlife(points, coordinates, 10);
  assert.deepEqual(zoomed, [[points[0], points[1], points[3]], [points[2]], [points[4]]]);
  const local = clusterWildlife(points, coordinates, 40);
  assert.deepEqual(local, [[points[0]], [points[1], points[3]], [points[2]], [points[4]]]);
  assert.equal(local.flat().length, points.length);
});

test('desktop vertical stretching and empty or filtered data remain supported', () => {
  assert.equal(clusterWildlife(points.slice(0, 2), coordinates, 2, 40).length, 2);
  assert.deepEqual(clusterWildlife([], coordinates, 1), []);
  assert.deepEqual(clusterWildlife([points[3]], coordinates, 1), [[points[3]]]);
});

test('spatial grouping preserves the original desktop first-anchor results', () => {
  const grid = Array.from({ length: 720 }, (_, i) => ({
    longitude: (i * 137.51) % 360 - 180,
    latitude: (i * 55.33) % 180 - 90,
  }));
  for (const scale of [.8, 2, 12, 45]) {
    const expected: typeof grid[] = [];
    for (const point of grid) {
      const group = expected.find(([anchor]) => Math.hypot(
        (point.longitude - anchor.longitude) * scale,
        (point.latitude - anchor.latitude) * scale * 1.1,
      ) < 34);
      if (group) group.push(point);
      else expected.push([point]);
    }
    assert.deepEqual(clusterWildlife(grid, coordinates, scale, scale * 1.1), expected);
  }
});
