import { useEffect, useRef, useState, type PointerEvent } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";

const WIDTH = 900;
const HEIGHT = 560;
// Canvas ink needs literal colours; these are drawn on a white board in every theme.
const BOARD = "#ffffff";
const PENS = [
  { name: "Black", value: "#1c1917" },
  { name: "Blue", value: "#1d4ed8" },
  { name: "Red", value: "#b91c1c" },
  { name: "Green", value: "#15803d" },
] as const;

/**
 * A simple drawing board. Nothing on it leaves the browser until "Show the student" is pressed,
 * and then one picture of it goes to the AI student with the teacher's message.
 */
export function Whiteboard(props: {
  canShow: boolean;
  showsLeft: number;
  onShow: (pngDataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const undoStack = useRef<ImageData[]>([]);
  const [pen, setPen] = useState<string>(PENS[0].value);
  const [rubber, setRubber] = useState(false);
  const [pan, setPan] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  const context = () => canvasRef.current?.getContext("2d") ?? null;

  const wipe = () => {
    const ctx = context();
    if (!ctx) return;
    ctx.fillStyle = BOARD;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  };

  useEffect(wipe, []);

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) / box.width) * WIDTH,
      y: ((e.clientY - box.top) / box.height) * HEIGHT,
    };
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const ctx = context();
    if (!ctx || pan || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    undoStack.current = [...undoStack.current.slice(-14), ctx.getImageData(0, 0, WIDTH, HEIGHT)];
    setCanUndo(true);
    const { x, y } = point(e);
    ctx.strokeStyle = rubber ? BOARD : pen;
    ctx.lineWidth = rubber ? 28 : 3.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
    drawing.current = true;
    if (!rubber) setDirty(true);
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const ctx = context();
    if (!drawing.current || !ctx) return;
    const { x, y } = point(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const up = () => {
    drawing.current = false;
  };

  const undo = () => {
    const previous = undoStack.current.pop();
    const ctx = context();
    if (previous && ctx) ctx.putImageData(previous, 0, 0);
    setCanUndo(undoStack.current.length > 0);
  };

  const clear = () => {
    wipe();
    undoStack.current = [];
    setCanUndo(false);
    setDirty(false);
  };

  const show = () => {
    const url = canvasRef.current?.toDataURL("image/png");
    if (url) props.onShow(url);
  };

  return (
    <div className="space-y-3">
      <div
        role="toolbar"
        aria-label="Whiteboard tools"
        className="flex flex-wrap items-center gap-2"
      >
        {PENS.map((p) => (
          <Button
            key={p.value}
            type="button"
            variant="outline"
            aria-pressed={!rubber && pen === p.value}
            onClick={() => {
              setPen(p.value);
              setRubber(false);
            }}
            className="border-input aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-ring"
          >
            <span
              aria-hidden="true"
              className="size-3 rounded-full"
              style={{ backgroundColor: p.value }}
            />
            {p.name}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          aria-pressed={rubber}
          onClick={() => setRubber(true)}
          className="border-input aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-ring"
        >
          Rubber
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={undo}
          disabled={!canUndo}
          className="border-input"
        >
          Undo
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={clear}
          disabled={!dirty && !canUndo}
          className="border-input"
        >
          Clear board
        </Button>
      </div>
      <TransformWrapper
        minScale={1}
        maxScale={4}
        wheel={{ step: 0.0015 }}
        panning={{ disabled: !pan }}
        doubleClick={{ disabled: true }}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => zoomIn()}>
                Zoom in
              </Button>
              <Button type="button" variant="outline" onClick={() => zoomOut()}>
                Zoom out
              </Button>
              <Button type="button" variant="outline" onClick={() => resetTransform()}>
                Reset view
              </Button>
              <Button
                type="button"
                variant="outline"
                aria-pressed={pan}
                onClick={() => setPan((p) => !p)}
              >
                {pan ? "Draw instead" : "Move the board"}
              </Button>
            </div>
            <TransformComponent
              wrapperStyle={{ width: "100%", marginTop: "0.75rem" }}
              contentStyle={{ width: "100%" }}
            >
              <canvas
                ref={canvasRef}
                width={WIDTH}
                height={HEIGHT}
                role="img"
                aria-label="Whiteboard. Draw with a mouse, pen or finger."
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
                className="block aspect-[45/28] w-full touch-none cursor-crosshair rounded-md border border-input bg-white"
              />
            </TransformComponent>
          </>
        )}
      </TransformWrapper>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
          Scroll or pinch to zoom; choose “Move the board” to pan. The student cannot see the board
          until you press the button. Then one picture of it is sent to the AI with your message.
          The picture is not kept; a short description of it is. Drawing needs a mouse, pen or
          touch, so describe diagrams in words if you use the keyboard only. {props.showsLeft} left
          in this session.
        </p>
        <Button
          type="button"
          onClick={show}
          disabled={!dirty || !props.canShow || props.showsLeft <= 0}
          className="h-11"
        >
          Show the student
        </Button>
      </div>
    </div>
  );
}
