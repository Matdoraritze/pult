"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { ChartEl, El, ImageEl, TableEl, TextEl } from "@/lib/slides/elements";
import type { Slide, Theme } from "@/lib/slides/types";
import { SLIDE_H, SLIDE_W } from "@/lib/slides/types";
import { renderSlide, type LayoutContext } from "@/lib/slides/layout";
import { chartPrims } from "@/lib/slides/chart";
import { cssFont } from "@/lib/slides/font-css";
import { ICONS } from "@/lib/slides/icons";
import { imageSrc } from "@/lib/slides/image-url";

export interface SlideCanvasProps extends LayoutContext {
  slide: Slide;
  theme: Theme;
  /** Fixed render width in CSS px. If omitted the slide fills its container. */
  width?: number;
  editable?: boolean;
  onTextChange?: (path: string, value: string) => void;
  onImageClick?: () => void;
  className?: string;
  /** Mark overflowing text (editor only) */
  showOverflow?: boolean;
  /** For exports: element id of the 1920x1080 stage */
  stageId?: string;
  rounded?: boolean;
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export const SlideCanvas = memo(function SlideCanvas(props: SlideCanvasProps) {
  const { slide, theme, index, total, deckTitle, sectionNumber, width, className, stageId } = props;
  const rendered = useMemo(
    () => renderSlide(slide, theme, { index, total, deckTitle, sectionNumber }),
    [slide, theme, index, total, deckTitle, sectionNumber],
  );
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(width ? width / SLIDE_W : null);

  useIsoLayoutEffect(() => {
    if (width) {
      setScale(width / SLIDE_W);
      return;
    }
    const el = outer.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / SLIDE_W);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  return (
    <div
      ref={outer}
      className={className}
      style={{
        position: "relative",
        width: width ?? "100%",
        aspectRatio: "16 / 9",
        overflow: "hidden",
        background: rendered.bg,
        borderRadius: props.rounded ? 6 : undefined,
      }}
    >
      <div
        id={stageId}
        data-slide-stage
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: SLIDE_W,
          height: SLIDE_H,
          transformOrigin: "0 0",
          transform: `scale(${scale ?? 0.1})`,
          visibility: scale == null ? "hidden" : "visible",
          background: rendered.bg,
          overflow: "hidden",
          contain: "layout paint",
        }}
      >
        {rendered.els.map((el, i) => (
          <ElementView key={i} el={el} {...props} />
        ))}
      </div>
    </div>
  );
});

function ElementView({ el, ...props }: { el: El } & SlideCanvasProps): ReactNode {
  switch (el.kind) {
    case "rect":
      return (
        <div
          style={{
            position: "absolute",
            left: el.x,
            top: el.y,
            width: el.w,
            height: el.h,
            background: el.fill,
            border: el.stroke ? `${el.strokeW ?? 2}px solid ${el.stroke}` : undefined,
            borderRadius: el.radius,
            opacity: el.opacity,
          }}
        />
      );
    case "ellipse":
      return (
        <div
          style={{
            position: "absolute",
            left: el.x,
            top: el.y,
            width: el.w,
            height: el.h,
            background: el.fill,
            border: el.stroke ? `${el.strokeW ?? 2}px solid ${el.stroke}` : undefined,
            borderRadius: "50%",
            opacity: el.opacity,
          }}
        />
      );
    case "line": {
      const horizontal = el.h === 0;
      return (
        <div
          style={{
            position: "absolute",
            left: horizontal ? el.x : el.x - el.strokeW / 2,
            top: horizontal ? el.y - el.strokeW / 2 : el.y,
            width: horizontal ? el.w : el.strokeW,
            height: horizontal ? el.strokeW : el.h,
            background: el.stroke,
            opacity: el.opacity,
          }}
        />
      );
    }
    case "text":
      return <TextView el={el} editable={props.editable} onTextChange={props.onTextChange} showOverflow={props.showOverflow} />;
    case "image":
      return <ImageView el={el} editable={props.editable} onImageClick={props.onImageClick} />;
    case "icon": {
      const node = ICONS[el.name] ?? ICONS["circle-dot"];
      return (
        <svg
          viewBox="0 0 24 24"
          width={el.w}
          height={el.h}
          fill="none"
          stroke={el.color}
          strokeWidth={el.strokeW}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ position: "absolute", left: el.x, top: el.y }}
          aria-hidden
        >
          {node.map(([tag, attrs], i) => {
            const Tag = tag as unknown as "path";
            return <Tag key={i} {...(attrs as Record<string, string>)} />;
          })}
        </svg>
      );
    }
    case "chart":
      return <ChartView el={el} />;
    case "table":
      return <TableView el={el} />;
  }
}

function textStyle(el: TextEl): CSSProperties {
  return {
    position: "absolute",
    left: el.x,
    top: el.y,
    width: el.w,
    minHeight: el.h,
    display: "flex",
    flexDirection: "column",
    justifyContent: el.valign === "middle" ? "center" : el.valign === "bottom" ? "flex-end" : "flex-start",
    fontFamily: cssFont(el.font),
    fontWeight: el.weight,
    fontSize: el.size,
    lineHeight: el.lineHeight,
    letterSpacing: `${el.tracking}em`,
    color: el.color,
    textAlign: el.align,
    textTransform: el.uppercase ? "uppercase" : undefined,
    fontStyle: el.italic ? "italic" : undefined,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    opacity: el.opacity,
    fontKerning: "normal",
  };
}

function TextView({
  el,
  editable,
  onTextChange,
  showOverflow,
}: {
  el: TextEl;
  editable?: boolean;
  onTextChange?: (path: string, value: string) => void;
  showOverflow?: boolean;
}) {
  const canEdit = !!(editable && el.bind && onTextChange);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const multiline = !!el.bind && !/^(title|eyebrow|items\.\d+\.(value|label)|quote\.author|columns\.\d+\.heading)$/.test(el.bind);

  useIsoLayoutEffect(() => {
    const node = ref.current;
    if (!canEdit || !node) return;
    if (document.activeElement !== node && node.innerText !== el.text) node.innerText = el.text;
  }, [el.text, canEdit]);

  if (!canEdit) {
    return (
      <div style={textStyle(el)}>
        <span>{el.text}</span>
      </div>
    );
  }
  const commit = () => {
    const node = ref.current;
    if (!node || !el.bind) return;
    const value = node.innerText.replace(/ /g, " ").replace(/\n{3,}/g, "\n\n").replace(/\n$/, "");
    if (value !== el.text) onTextChange!(el.bind, multiline ? value : value.replace(/\n/g, " "));
  };
  return (
    <div style={{ ...textStyle(el), cursor: "text" }} className="slide-editable-wrap">
      <div
        ref={ref}
        className={"slide-editable" + (showOverflow && el.overflow ? " slide-overflow" : "")}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        spellCheck
        lang="de"
        data-placeholder={el.placeholder ?? ""}
        data-bind={el.bind}
        role="textbox"
        aria-multiline={multiline}
        aria-label={el.placeholder ?? el.bind}
        onInput={() => {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(commit, 220);
        }}
        onBlur={() => {
          if (timer.current) clearTimeout(timer.current);
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") (e.target as HTMLElement).blur();
          if (e.key === "Enter" && !multiline) {
            e.preventDefault();
            (e.target as HTMLElement).blur();
          }
        }}
        style={{ outline: "none", minHeight: el.size * el.lineHeight }}
      />
    </div>
  );
}

function ImageView({ el, editable, onImageClick }: { el: ImageEl; editable?: boolean; onImageClick?: () => void }) {
  const img = el.image;
  const [failed, setFailed] = useState(false);
  const src = img ? imageSrc(img.url) : "";
  const clickable = editable && onImageClick;
  const overlay = el.overlay;
  let overlayBg: string | undefined;
  if (overlay) {
    const c = overlay.color;
    const o = overlay.opacity;
    const rgba = (a: number) => {
      const h = c.replace("#", "");
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      return `rgba(${r},${g},${b},${a})`;
    };
    overlayBg =
      overlay.gradient === "bottom"
        ? `linear-gradient(180deg, ${rgba(0)} 25%, ${rgba(o * 0.55)} 55%, ${rgba(o)} 100%)`
        : overlay.gradient === "left"
          ? `linear-gradient(90deg, ${rgba(o)} 0%, ${rgba(o * 0.75)} 40%, ${rgba(o * 0.1)} 85%)`
          : rgba(o);
  }
  return (
    <div
      onClick={clickable ? onImageClick : undefined}
      className={clickable ? "slide-image-hit" : undefined}
      style={{
        position: "absolute",
        left: el.x,
        top: el.y,
        width: el.w,
        height: el.h,
        borderRadius: el.radius,
        overflow: "hidden",
        background: el.placeholderFill,
        cursor: clickable ? "pointer" : undefined,
      }}
    >
      {img && src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={img.alt ?? ""}
          crossOrigin="anonymous"
          draggable={false}
          onError={() => setFailed(true)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: `${(img.focalX ?? 0.5) * 100}% ${(img.focalY ?? 0.5) * 100}%`,
            display: "block",
          }}
        />
      ) : (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            gap: 18,
            color: el.placeholderInk,
            fontFamily: "var(--f-schibsted), sans-serif",
            fontSize: 26,
            opacity: 0.75,
          }}
        >
          <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
          </svg>
          {editable ? <span>Bild hinzufügen</span> : null}
        </div>
      )}
      {overlayBg && img ? <div style={{ position: "absolute", inset: 0, background: overlayBg }} /> : null}
    </div>
  );
}

function ChartView({ el }: { el: ChartEl }) {
  const prims = useMemo(() => chartPrims(el), [el]);
  return (
    <svg
      width={el.w}
      height={el.h}
      viewBox={`0 0 ${el.w} ${el.h}`}
      style={{ position: "absolute", left: el.x, top: el.y, overflow: "visible", fontFamily: cssFont(el.font) }}
      role="img"
      aria-label="Diagramm"
    >
      {prims.map((p, i) => {
        switch (p.t) {
          case "rect":
            return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill} rx={p.r} opacity={p.opacity} />;
          case "line":
            return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.stroke} strokeWidth={p.sw} strokeDasharray={p.dash} opacity={p.opacity} />;
          case "path":
            return <path key={i} d={p.d} fill={p.fill ?? "none"} stroke={p.stroke} strokeWidth={p.sw} opacity={p.opacity} strokeLinejoin="round" strokeLinecap="round" />;
          case "circle":
            return <circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={p.fill} stroke={p.stroke} strokeWidth={p.sw} />;
          case "text":
            return (
              <text
                key={i}
                x={p.x}
                y={p.y}
                fontSize={p.size}
                fill={p.fill}
                textAnchor={p.anchor ?? "start"}
                dominantBaseline={p.baseline === "middle" ? "central" : p.baseline}
                fontWeight={p.weight ?? 400}
              >
                {p.text}
              </text>
            );
        }
      })}
    </svg>
  );
}

function TableView({ el }: { el: TableEl }) {
  const filled = el.headerFill !== "transparent";
  return (
    <table
      style={{
        position: "absolute",
        left: el.x,
        top: el.y,
        width: el.w,
        borderCollapse: "collapse",
        tableLayout: "fixed",
        fontFamily: cssFont(el.font),
        fontSize: el.fontSize,
        color: el.text,
        lineHeight: 1.4,
      }}
    >
      <colgroup>
        {el.colWidths.map((w, i) => (
          <col key={i} style={{ width: w }} />
        ))}
      </colgroup>
      <thead>
        <tr style={{ height: el.headerHeight, background: filled ? el.headerFill : undefined }}>
          {el.table.headers.map((h, i) => (
            <th
              key={i}
              style={{
                textAlign: "left",
                padding: "0 24px",
                fontWeight: 600,
                color: el.headerText,
                borderBottom: filled ? undefined : `3px solid ${el.accent}`,
                verticalAlign: "middle",
              }}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {el.table.rows.map((r, ri) => (
          <tr key={ri} style={{ height: el.rowHeight, background: el.zebra && ri % 2 === 1 ? el.zebra : undefined, borderBottom: `1.5px solid ${el.line}` }}>
            {el.colWidths.map((_, ci) => (
              <td key={ci} style={{ padding: "0 24px", verticalAlign: "middle", fontWeight: ci === 0 ? 600 : 400 }}>
                {r[ci] ?? ""}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
