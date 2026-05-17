import React, { useState, useEffect } from 'react';
import { NOTES } from './geometry';

// Using white/black keys pattern
const keys = Array.from({ length: 88 }).map((_, i) => {
  // Simple mapping, index 0 is high C
  const noteInOctave = (87 - i) % 12;
  const isBlack = [1, 3, 6, 8, 10].includes(noteInOctave);
  return { id: i, isBlack, note: NOTES[i] };
});

export const VerticalPiano = ({ activeNote }: { activeNote: string | null }) => {
  const [activeNotes, setActiveNotes] = useState<Set<string>>(new Set());

  useEffect(() => {
    const handleNotePlay = (e: CustomEvent) => {
      const note = e.detail.note;
      setActiveNotes(prev => new Set([...prev, note]));
      
      // Auto-release the key after a short duration
      setTimeout(() => {
        setActiveNotes(prev => {
          const next = new Set(prev);
          next.delete(note);
          return next;
        });
      }, 200);
    };

    window.addEventListener('piano-note-play', handleNotePlay as EventListener);
    return () => {
      window.removeEventListener('piano-note-play', handleNotePlay as EventListener);
    };
  }, []);

  return (
    <div className="hidden sm:flex w-28 md:w-40 h-full flex-col border-r border-white/10 relative bg-[#0F0F12]">
      {keys.map((key) => {
        // High notes at top, low notes at bottom
        const isActive = activeNotes.has(key.note);
        
        if (key.isBlack) {
          return (
            <div 
              key={key.id} 
              className={`h-full flex-1 relative z-10 w-12 md:w-20 ml-auto rounded-l-sm transition-colors duration-75 ${isActive ? 'bg-[#D4AF37] shadow-[0_0_10px_#D4AF37]' : 'bg-zinc-900'}`}
              style={{
                marginTop: '-4px',
                marginBottom: '-4px'
              }}
            />
          );
        } else {
          return (
            <div 
              key={key.id} 
              className={`h-full border-b border-black/20 flex-1 relative z-0 w-full group transition-colors duration-75 ${isActive ? 'bg-zinc-300' : 'bg-white hover:bg-zinc-200'}`}
            >
               {key.id % 12 === 0 && <span className="absolute bottom-1 right-1 text-[8px] text-black/30">C{Math.floor((87-key.id)/12)}</span>}
            </div>
          );
        }
      })}
    </div>
  );
};
