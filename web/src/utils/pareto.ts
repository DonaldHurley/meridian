export interface ScatterPoint<T = unknown> {
  id: string;
  label: string;
  x: number;
  y: number;
  data: T;
}

/**
 * Computes the 2D Pareto frontier for maximizing Y while either:
 * - minimizing X (e.g., Cost per Task, Blended Price, TTFT latency)
 * - maximizing X (e.g., Output Speed tok/s)
 */
export function computeParetoFrontier<T>(
  points: ScatterPoint<T>[],
  lowerXIsBetter: boolean
): ScatterPoint<T>[] {
  if (points.length === 0) return [];

  const sorted = [...points].sort((a, b) => {
    if (a.x !== b.x) {
      return lowerXIsBetter ? a.x - b.x : b.x - a.x;
    }
    return b.y - a.y;
  });

  const frontier: ScatterPoint<T>[] = [];
  let maxYSoFar = -Infinity;

  for (const pt of sorted) {
    if (pt.y > maxYSoFar) {
      frontier.push(pt);
      maxYSoFar = pt.y;
    }
  }

  return lowerXIsBetter ? frontier : frontier.reverse();
}
