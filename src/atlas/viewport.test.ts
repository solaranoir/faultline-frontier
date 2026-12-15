import { describe, expect, it } from "vitest";

import { placements } from "../content/atlas";
import { territoriesById } from "../content/atlas/territories";
import {
  clampView,
  FIT,
  framePosition,
  MAX_SCALE,
  overviewFraction,
  panBy,
  placementToOverview,
  reveal,
  zoomAt,
} from "./viewport";

describe("atlas viewport (P5-04-03, P5-04-04)", () => {
  it("never lets the art leave the frame or the scale leave its range", () => {
    expect(clampView({ scale: 0.2, x: -3, y: 5 })).toEqual(FIT);
    expect(clampView({ scale: 9, x: 99, y: -1 })).toEqual({ scale: MAX_SCALE, x: MAX_SCALE - 1, y: 0 });
    expect(panBy(FIT, 0.5, 0.5)).toEqual(FIT);
  });

  it("zooms about a point, keeping the art under it in place", () => {
    const view = zoomAt(FIT, 2, 0.25, 0.75);
    expect(view.scale).toBe(2);
    const before = framePosition(FIT, 0.25, 0.75);
    const after = framePosition(view, 0.25, 0.75);
    expect(after.left).toBeCloseTo(before.left);
    expect(after.top).toBeCloseTo(before.top);
    expect(zoomAt(view, 1)).toEqual(FIT);
  });

  it("pans within bounds", () => {
    const zoomed = zoomAt(FIT, 2);
    expect(zoomed).toEqual({ scale: 2, x: 0.5, y: 0.5 });
    expect(panBy(zoomed, 0.2, 0)).toEqual({ scale: 2, x: 0.3, y: 0.5 });
    expect(panBy(zoomed, 5, -5)).toEqual({ scale: 2, x: 0, y: 1 });
  });

  it("reveals an off-screen point, such as a marker taking focus, without moving more than needed", () => {
    const zoomed = { scale: 3, x: 0, y: 0 };
    expect(framePosition(zoomed, 0.9, 0.1).left).toBeGreaterThan(1);
    const shown = reveal(zoomed, 0.9, 0.1);
    const { left, top } = framePosition(shown, 0.9, 0.1);
    expect(left).toBeCloseTo(0.9);
    expect(top).toBeCloseTo(0.3);
    expect(reveal(shown, 0.9, 0.1)).toEqual(shown);
  });

  it("puts each placement inside its own territory on the overview", () => {
    for (const placement of placements) {
      const [px, py] = placementToOverview(placement);
      const polygon = territoriesById.get(placement.mapId)!.polygon;
      let inside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const [xi, yi] = polygon[i];
        const [xj, yj] = polygon[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      expect(inside, placement.nodeId).toBe(true);
      const [u, v] = overviewFraction([px, py]);
      expect(u).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  });
});
