import type { ChartSpec, ImageRef, TableSpec } from "./types";

// Absolute-positioned drawing elements on a 1920x1080 canvas.
// The same element list is rendered by the web renderer and the PPTX exporter.

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RectEl extends Box {
  kind: "rect";
  fill?: string;
  stroke?: string;
  strokeW?: number;
  radius?: number;
  opacity?: number;
}

export interface EllipseEl extends Box {
  kind: "ellipse";
  fill?: string;
  stroke?: string;
  strokeW?: number;
  opacity?: number;
}

export interface LineEl extends Box {
  kind: "line";
  stroke: string;
  strokeW: number;
  dash?: boolean;
  opacity?: number;
}

export interface TextEl extends Box {
  kind: "text";
  text: string;
  font: string;
  weight: number;
  size: number;
  color: string;
  lineHeight: number;
  align: "left" | "center" | "right";
  valign: "top" | "middle" | "bottom";
  tracking: number;
  uppercase?: boolean;
  italic?: boolean;
  bind?: string;
  placeholder?: string;
  overflow?: boolean;
  opacity?: number;
}

export interface ImageEl extends Box {
  kind: "image";
  image: ImageRef | null | undefined;
  radius?: number;
  overlay?: { color: string; opacity: number; gradient?: "bottom" | "left" | "full" };
  placeholderFill: string;
  placeholderInk: string;
  bind?: string;
}

export interface IconEl extends Box {
  kind: "icon";
  name: string;
  color: string;
  strokeW: number;
}

export interface ChartEl extends Box {
  kind: "chart";
  chart: ChartSpec;
  colors: string[];
  text: string;
  muted: string;
  line: string;
  bg: string;
  font: string;
  fontSize: number;
}

export interface TableEl extends Box {
  kind: "table";
  table: TableSpec;
  colWidths: number[];
  rowHeight: number;
  headerHeight: number;
  fontSize: number;
  font: string;
  headerFont: string;
  text: string;
  muted: string;
  headerFill: string;
  headerText: string;
  zebra: string | null;
  line: string;
  accent: string;
}

export type El = RectEl | EllipseEl | LineEl | TextEl | ImageEl | IconEl | ChartEl | TableEl;

export interface RenderedSlide {
  bg: string;
  els: El[];
  overflow: boolean;
}
