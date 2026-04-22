import {
  DndContext,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSwappingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface Props {
  memeUrl: string;
  pieces: number[];
  gridSize: number;
  containerSize?: number;
  onSwap: (a: number, b: number) => void;
}

export function MemePuzzle({ memeUrl, pieces, gridSize, containerSize = 360, onSwap }: Props) {
  const tileSize = containerSize / gridSize;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
  );

  // Stable per-slot ids so dnd-kit matches moves to slot indices rather than
  // piece identities (we're doing swaps in place, not reordering).
  const ids = pieces.map((_, i) => `slot-${i}`);

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const a = ids.indexOf(String(active.id));
    const b = ids.indexOf(String(over.id));
    if (a >= 0 && b >= 0) onSwap(a, b);
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={ids} strategy={rectSwappingStrategy}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
            gridTemplateRows: `repeat(${gridSize}, 1fr)`,
            width: containerSize,
            height: containerSize,
            gap: 2,
            padding: 2,
            borderRadius: 10,
            background: 'rgba(0,0,0,0.4)',
          }}
        >
          {pieces.map((pieceId, slotIdx) => (
            <Tile
              key={ids[slotIdx]}
              id={ids[slotIdx]}
              pieceId={pieceId}
              gridSize={gridSize}
              tileSize={tileSize}
              containerSize={containerSize}
              memeUrl={memeUrl}
              correct={pieceId === slotIdx}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

interface TileProps {
  id: string;
  pieceId: number;
  gridSize: number;
  tileSize: number;
  containerSize: number;
  memeUrl: string;
  correct: boolean;
}

function Tile({ id, pieceId, gridSize, tileSize, containerSize, memeUrl, correct }: TileProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const originalX = (pieceId % gridSize) * tileSize;
  const originalY = Math.floor(pieceId / gridSize) * tileSize;

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={{
        width: tileSize,
        height: tileSize,
        backgroundImage: `url(${memeUrl})`,
        backgroundSize: `${containerSize}px ${containerSize}px`,
        backgroundPosition: `-${originalX}px -${originalY}px`,
        border: correct
          ? '1px solid rgba(120,220,140,0.6)'
          : '1px solid rgba(255,255,255,0.12)',
        borderRadius: 4,
        cursor: isDragging ? 'grabbing' : 'grab',
        transform: CSS.Transform.toString(transform),
        transition,
        touchAction: 'none',
        opacity: isDragging ? 0.8 : 1,
        boxShadow: isDragging ? '0 10px 30px rgba(0,0,0,0.5)' : undefined,
        zIndex: isDragging ? 10 : 0,
      }}
    />
  );
}
