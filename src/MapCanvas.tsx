import React, { useRef, useEffect, useState } from 'react';
import { MapPoint } from './types';
import { playNote } from './audio';
import { MELODIC_SCALE } from './geometry';

export const MapCanvas = ({ 
  points,
  svgPath,
  isPlaying, 
  onPlaybackComplete 
}: { 
  points: MapPoint[],
  svgPath: string,
  isPlaying: boolean,
  onPlaybackComplete: () => void 
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const sweepX = useRef(0);
  const currentPoints = useRef<MapPoint[]>([...points]);
  // Throttle: minimum ms between any note batch
  const lastBatchTime = useRef(0);
  // Per-note cooldown: note → timestamp it was last played
  const noteCooldowns = useRef<Map<string, number>>(new Map());
  // Index into MELODIC_SCALE of the last played note — biases next pick toward stepwise motion
  const lastNoteIdx = useRef<number>(9); // start near middle of scale

  const latestSvgPath = useRef(svgPath);
  useEffect(() => {
    latestSvgPath.current = svgPath;
  }, [svgPath]);

  const latestOnPlayComplete = useRef(onPlaybackComplete);
  useEffect(() => {
    latestOnPlayComplete.current = onPlaybackComplete;
  }, [onPlaybackComplete]);
  
  useEffect(() => {
    currentPoints.current = points.map(p => ({ ...p, played: false }));
    sweepX.current = 0;
    
    // Only static draw if not playing, otherwise the animation loop handles it
    if (!isPlaying) {
      draw();
    }
  }, [points]);

  useEffect(() => {
    if (isPlaying) {
      currentPoints.current = points.map(p => ({ ...p, played: false }));
      sweepX.current = 0;
      requestRef.current = requestAnimationFrame(animate);
    } else {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isPlaying]); // No 'points' here because the other effect handles point changes

  const animate = () => {
    if (!canvasRef.current) return;
    
    // slow down sweep speed for a longer, more creative melody
    sweepX.current += 0.4;

    // 0→1 arc used for velocity shaping in playNote
    const sweepProgress = sweepX.current / canvasRef.current.width;

    if (sweepX.current > canvasRef.current.width) {
      latestOnPlayComplete.current();
      return;
    }

    const crossedPoints: MapPoint[] = [];
    currentPoints.current.forEach(p => {
      if (!p.played && p.x <= sweepX.current) {
        p.played = true; // Mark as swept
        crossedPoints.push(p);
      }
    });

    if (crossedPoints.length > 0) {
        // Stepwise motion: prefer notes closest in pitch to the last played note
        // so the melody moves in small intervals rather than random leaps
        crossedPoints.sort((a, b) => {
            const ai = MELODIC_SCALE.indexOf(a.note);
            const bi = MELODIC_SCALE.indexOf(b.note);
            return Math.abs(ai - lastNoteIdx.current) - Math.abs(bi - lastNoteIdx.current);
        });
        
        const now = performance.now();
        // Minimum 120ms between batches — prevents walls of sound in dense regions
        const batchReady = now - lastBatchTime.current >= 120;

        if (batchReady) {
            const seenNotes = new Set<string>();
            let playedAudioCount = 0;
            // Max 2 notes per batch — more causes muddiness
            const MAX_NOTES = 2;

            crossedPoints.forEach((p) => {
                const isDuplicateNote = seenNotes.has(p.note);
                seenNotes.add(p.note);

                // Per-note cooldown: don't replay a note within 700ms
                const lastPlayed = noteCooldowns.current.get(p.note) ?? 0;
                const noteReady = now - lastPlayed >= 700;

                if (!isDuplicateNote && noteReady && playedAudioCount < MAX_NOTES) {
                    // 80ms arpeggiation spread — sounds cohesive, not simultaneous
                    const spreadMs = 80;
                    const delayMs = playedAudioCount * spreadMs;
                    playNote(p.note, delayMs / 1000, p.duration, sweepProgress);
                    noteCooldowns.current.set(p.note, now + delayMs);
                    lastNoteIdx.current = MELODIC_SCALE.indexOf(p.note);

                    setTimeout(() => {
                      (p as any).playedAt = performance.now();
                      window.dispatchEvent(new CustomEvent('piano-note-play', { detail: { note: p.note } }));
                    }, delayMs);

                    playedAudioCount++;
                } else {
                    // Visual only
                    setTimeout(() => { (p as any).playedAt = performance.now(); }, 0);
                }
            });

            if (playedAudioCount > 0) {
                lastBatchTime.current = now;
            }
        } else {
            // Visual update only — no audio this frame
            crossedPoints.forEach(p => { (p as any).playedAt = performance.now(); });
        }
    }

    draw();
    requestRef.current = requestAnimationFrame(animate);
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Solid background fill — makes recordings match the on-screen UI
    ctx.fillStyle = '#0F0F12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Recreate the CSS radial gradient on canvas so it appears in the video too
    const radial = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, 0,
      canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.65,
    );
    radial.addColorStop(0, 'rgba(212,175,55,0.06)');
    radial.addColorStop(1, 'rgba(15,15,18,0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i < canvas.height; i += Math.max(10, canvas.height / 30)) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(canvas.width, i);
        ctx.stroke();
    }

    // Draw background map shape — fill only, no stroke
    // (the dots already draw all borders; the stroke adds a rectangular outer clip frame)
    if (latestSvgPath.current) {
        const path2d = new Path2D(latestSvgPath.current);
        ctx.fillStyle = 'rgba(212, 175, 55, 0.04)';
        ctx.fill(path2d);
    }

    // Draw points as horizontal bars
    for (const p of currentPoints.current) {
      const timeSincePlay = performance.now() - ((p as any).playedAt || 0);
      const isCurrentlyPlaying = (p as any).playedAt && timeSincePlay < 300;
      
      ctx.beginPath();
      ctx.roundRect(p.x, p.y - 1.5, p.width, 3, 1.5);
      
      if (isCurrentlyPlaying) {
          ctx.fillStyle = '#FFFFFF';
          ctx.shadowColor = '#FFFFFF';
          ctx.shadowBlur = 15;
          ctx.fill();
          
          // Draw connecting laser to sweep line if close
          if (Math.abs(sweepX.current - p.x) < 50) {
            ctx.beginPath();
            ctx.moveTo(sweepX.current, p.y);
            ctx.lineTo(p.x, p.y);
            ctx.strokeStyle = `rgba(255, 255, 255, ${1 - timeSincePlay/300})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          
      } else if (p.played) {
          ctx.fillStyle = 'rgba(212,175,55,0.8)';
          ctx.shadowBlur = 0;
          ctx.fill();
      } else {
          ctx.fillStyle = 'rgba(212,175,55,0.3)';
          ctx.shadowBlur = 0;
          ctx.fill();
      }
    }
    
    // Reset shadow
    ctx.shadowBlur = 0;

    // Draw sweep line
    if (sweepX.current > 0 && sweepX.current < canvas.width) {
       const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
       gradient.addColorStop(0, "rgba(212,175,55,0)");
       gradient.addColorStop(0.5, "rgba(212,175,55,0.8)");
       gradient.addColorStop(1, "rgba(212,175,55,0)");

       ctx.beginPath();
       ctx.moveTo(sweepX.current, 0);
       ctx.lineTo(sweepX.current, canvas.height);
       ctx.strokeStyle = gradient;
       ctx.lineWidth = 2;
       
       ctx.shadowColor = '#D4AF37';
       ctx.shadowBlur = 15;
       ctx.stroke();
       ctx.shadowBlur = 0;
    }
  };

  return (
    <div className="flex-1 h-full w-full bg-transparent overflow-hidden" ref={(container) => {
        if (container && canvasRef.current) {
            canvasRef.current.width = container.clientWidth;
            canvasRef.current.height = container.clientHeight;
            draw();
        }
    }}>
      <canvas 
        ref={canvasRef} 
        style={{ width: '100%', height: '100%', display: 'block' }}
      />
    </div>
  );
};
