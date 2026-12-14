/** Shared Recharts axis tick defaults (SVG text uses `fill`, never `stroke`, for sharp rendering). */
export const DEFAULT_CHART_TICK = {
  fill: "var(--chart-tick-stroke)",
  stroke: "none",
  fontWeight: 500,
  letterSpacing: "0.01em",
  fontSize: "11px",
  lineHeight: "14px",
};

/** Shared dashed horizontal gridline properties for Recharts CartesianGrid and PolarGrid. */
export const DEFAULT_CHART_GRID_PROPS = {
  stroke: "var(--chart-grid-stroke)",
  strokeDasharray: "3 3",
  strokeOpacity: 0.8,
};

export enum CHART_TYPE {
  line = "line",
  bar = "bar",
  radar = "radar",
}
