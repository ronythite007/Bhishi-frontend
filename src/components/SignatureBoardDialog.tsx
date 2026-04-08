import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  initialSignature?: string;
  onSave: (signatureDataUrl: string) => void;
}

const CANVAS_WIDTH = 560;
const CANVAS_HEIGHT = 220;

const SignatureBoardDialog = ({
  open,
  onOpenChange,
  title,
  description,
  initialSignature,
  onSave,
}: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);

  const getCtx = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#111827";
    return ctx;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const drawInitialSignature = (dataUrl?: string) => {
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!dataUrl) {
      setHasInk(false);
      return;
    }

    const image = new Image();
    image.onload = () => {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      setHasInk(true);
    };
    image.src = dataUrl;
  };

  useEffect(() => {
    if (!open) return;
    drawInitialSignature(initialSignature);
  }, [open, initialSignature]);

  const getPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const startStroke = (x: number, y: number) => {
    drawingRef.current = true;
    lastPointRef.current = { x, y };

    const ctx = getCtx();
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveStroke = (x: number, y: number) => {
    if (!drawingRef.current) return;
    const ctx = getCtx();
    if (!ctx) return;

    const last = lastPointRef.current;
    if (last) {
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      setHasInk(true);
    }
    lastPointRef.current = { x, y };
  };

  const endStroke = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) return;
    onSave(canvas.toDataURL("image/png"));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-card border-border/60 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-base">{title}</DialogTitle>
          <DialogDescription>
            {description || "Take the member signature and save it for payout proof."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <div className="rounded-lg border border-border/50 bg-white p-2">
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              className="w-full rounded-md"
              onMouseDown={(e) => {
                const point = getPoint(e.clientX, e.clientY);
                if (!point) return;
                startStroke(point.x, point.y);
              }}
              onMouseMove={(e) => {
                const point = getPoint(e.clientX, e.clientY);
                if (!point) return;
                moveStroke(point.x, point.y);
              }}
              onMouseUp={endStroke}
              onMouseLeave={endStroke}
              onTouchStart={(e) => {
                const touch = e.touches[0];
                if (!touch) return;
                const point = getPoint(touch.clientX, touch.clientY);
                if (!point) return;
                startStroke(point.x, point.y);
              }}
              onTouchMove={(e) => {
                e.preventDefault();
                const touch = e.touches[0];
                if (!touch) return;
                const point = getPoint(touch.clientX, touch.clientY);
                if (!point) return;
                moveStroke(point.x, point.y);
              }}
              onTouchEnd={endStroke}
              style={{ touchAction: "none" }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Use mouse or finger to sign, then click Save Signature.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="secondary" onClick={clearCanvas}>
            Clear
          </Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={!hasInk}>
            Save Signature
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SignatureBoardDialog;