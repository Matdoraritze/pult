"use client";

import { memo } from "react";
import clsx from "clsx";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Copy, MoreHorizontal, Trash2, ArrowUp, ArrowDown, TriangleAlert } from "lucide-react";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { Popover, MenuItem } from "@/components/ui/Popover";
import type { Slide, Theme } from "@/lib/slides/types";
import { renderSlide, sectionNumbers } from "@/lib/slides/layout";

interface Props {
  slides: Slide[];
  theme: Theme;
  title: string;
  current: number;
  onSelect: (i: number) => void;
  onMove: (from: number, to: number) => void;
  onDuplicate: (i: number) => void;
  onDelete: (i: number) => void;
  orientation: "vertical" | "horizontal";
  width: number;
}

export function Thumbnails({ slides, theme, title, current, onSelect, onMove, onDuplicate, onDelete, orientation, width }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const secs = sectionNumbers(slides);
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = slides.findIndex((s) => s.id === e.active.id);
    const to = slides.findIndex((s) => s.id === e.over!.id);
    if (from >= 0 && to >= 0) onMove(from, to);
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
      <SortableContext items={slides.map((s) => s.id)} strategy={orientation === "vertical" ? verticalListSortingStrategy : horizontalListSortingStrategy}>
        <ol className={clsx(orientation === "vertical" ? "flex flex-col gap-3" : "flex gap-2.5")} aria-label="Folien">
          {slides.map((s, i) => (
            <Thumb
              key={s.id}
              slide={s}
              index={i}
              total={slides.length}
              theme={theme}
              title={title}
              sectionNumber={secs.get(s.id)}
              active={i === current}
              onSelect={onSelect}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
              onMove={onMove}
              width={width}
              vertical={orientation === "vertical"}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

const Thumb = memo(function Thumb({
  slide,
  index,
  total,
  theme,
  title,
  sectionNumber,
  active,
  onSelect,
  onDuplicate,
  onDelete,
  onMove,
  width,
  vertical,
}: {
  slide: Slide;
  index: number;
  total: number;
  theme: Theme;
  title: string;
  sectionNumber?: number;
  active: boolean;
  onSelect: (i: number) => void;
  onDuplicate: (i: number) => void;
  onDelete: (i: number) => void;
  onMove: (from: number, to: number) => void;
  width: number;
  vertical: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id });
  const overflow = renderSlide(slide, theme, { index, total, deckTitle: title, sectionNumber }).overflow;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={clsx("group relative flex shrink-0 gap-2", vertical ? "items-start" : "flex-col items-center")}
    >
      {vertical ? <span className={clsx("w-5 pt-1 text-right font-mono text-[11px] tnum", active ? "text-ink" : "text-ink-4")}>{index + 1}</span> : null}
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={() => onSelect(index)}
        aria-label={`Folie ${index + 1}: ${slide.title}`}
        aria-current={active ? "true" : undefined}
        className={clsx(
          "relative block overflow-hidden rounded-[6px] transition-shadow",
          active ? "ring-2 ring-accent ring-offset-2 ring-offset-canvas" : "ring-1 ring-line hover:ring-line-2",
          isDragging && "shadow-lg",
        )}
        style={{ width }}
      >
        <SlideCanvas slide={slide} theme={theme} index={index} total={total} deckTitle={title} sectionNumber={sectionNumber} width={width} />
        {overflow ? (
          <span className="absolute right-1 top-1 rounded-[4px] bg-[#fff4e5] p-0.5 text-warn" title="Text ist zu lang für das Layout">
            <TriangleAlert size={12} />
          </span>
        ) : null}
      </button>
      {!vertical ? <span className={clsx("font-mono text-[10px] tnum", active ? "text-ink" : "text-ink-4")}>{index + 1}</span> : null}
      {vertical ? (
        <div className="absolute right-1 top-1 opacity-0 transition-opacity group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100">
          <Popover
            align="start"
            width={190}
            trigger={({ toggle, ref, open }) => (
              <button ref={ref} onClick={toggle} aria-expanded={open} aria-label="Folienaktionen" className="rounded-[5px] bg-paper/95 p-1 text-ink-2 shadow-sm ring-1 ring-line hover:text-ink">
                <MoreHorizontal size={14} />
              </button>
            )}
          >
            {(close) => (
              <div>
                <MenuItem icon={<Copy size={14} />} onClick={() => (close(), onDuplicate(index))}>
                  Duplizieren
                </MenuItem>
                <MenuItem icon={<ArrowUp size={14} />} onClick={() => (close(), index > 0 && onMove(index, index - 1))}>
                  Nach oben
                </MenuItem>
                <MenuItem icon={<ArrowDown size={14} />} onClick={() => (close(), index < total - 1 && onMove(index, index + 1))}>
                  Nach unten
                </MenuItem>
                <div className="my-1 h-px bg-line" />
                <MenuItem danger icon={<Trash2 size={14} />} onClick={() => (close(), onDelete(index))}>
                  Löschen
                </MenuItem>
              </div>
            )}
          </Popover>
        </div>
      ) : null}
    </li>
  );
});
