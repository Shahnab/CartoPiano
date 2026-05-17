import React, { useState, useEffect, useRef } from 'react';
import { useWorldMap } from './useWorldMap';
import { generatePointsFromCountry } from './geometry';
import { ProcessedMapData } from './types';
import { VerticalPiano } from './VerticalPiano';
import { MapCanvas } from './MapCanvas';
import { initAudio, getAudioStream } from './audio';
import { Play, Square, Loader2, Drum } from 'lucide-react';
import { startDrumBeat, stopDrumBeat } from './audio';

export default function App() {
  const { countries, loading } = useWorldMap();
  const [selectedCountryId, setSelectedCountryId] = useState<string>('');
  const [mapData, setMapData] = useState<ProcessedMapData | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [audioInitialized, setAudioInitialized] = useState(false);
  const [drumEnabled, setDrumEnabled] = useState(false);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (selectedCountryId && containerRef.current) {
        const country = countries.find(c => c.id === selectedCountryId);
        if (country) {
            // Need a tiny delay to ensure container size is ready
            setTimeout(() => {
                if (!containerRef.current) return;
                const width = containerRef.current.clientWidth;
                const height = containerRef.current.clientHeight;
                const newMapData = generatePointsFromCountry(country, width, height);
                setMapData(newMapData);
            }, 100);
        }
    } else {
        setMapData(null);
    }
  }, [selectedCountryId, countries]);

  const handlePlayToggle = async () => {
    if (!audioInitialized) {
        await initAudio();
        setAudioInitialized(true);
    }
    
    setIsPlaying(!isPlaying);
  };

  // Start/stop drum beat in sync with playback + drum toggle
  useEffect(() => {
    if (isPlaying && drumEnabled) {
      startDrumBeat();
    } else {
      stopDrumBeat();
    }
  }, [isPlaying, drumEnabled]);
  
  const handlePlaybackComplete = () => {
      setIsPlaying(false);
      if (isRecording) {
          stopRecording();
      }
  };
  
  const startRecording = async () => {
      if (!audioInitialized) {
          await initAudio();
          setAudioInitialized(true);
      }
      
      const canvas = document.querySelector('canvas');
      if (!canvas) return;
      
      const canvasStream = canvas.captureStream(30);
      const audioStream = getAudioStream();
      
      if (!audioStream) {
          console.error("Audio stream not available");
          return;
      }
      
      const mixedStream = new MediaStream([
          ...canvasStream.getTracks(),
          ...audioStream.getTracks()
      ]);
      
      const recorder = new MediaRecorder(mixedStream, { mimeType: 'video/webm' });
      recordedChunks.current = [];
      
      recorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
              recordedChunks.current.push(e.data);
          }
      };
      
      recorder.onstop = () => {
          const blob = new Blob(recordedChunks.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `piano-map-${Date.now()}.webm`;
          a.click();
          URL.revokeObjectURL(url);
          setIsRecording(false);
      };
      
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setIsPlaying(true);
  };
  
  const stopRecording = () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
      }
  };

  return (
    <div className="flex flex-col h-screen bg-[#0F0F12] text-[#E0E0E0] overflow-hidden font-sans select-none">
      {/* Header / Top Bar */}
      <div className="h-12 sm:h-16 border-b border-white/10 flex items-center justify-between px-4 sm:px-8 bg-[#0F0F12] z-20">
        <div className="flex items-center gap-4">
            <div className="w-8 h-8 rounded-full border-2 border-[#D4AF37] flex items-center justify-center">
              <div className="w-4 h-4 bg-[#D4AF37] rounded-full"></div>
            </div>
            <h1 className="text-sm sm:text-lg font-light tracking-[0.2em] uppercase text-white">Carto<span className="font-bold">Piano</span></h1>
        </div>
        
        <div className="flex items-center gap-6">
            {loading ? (
                <div className="flex items-center space-x-2 text-white/40">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="text-sm">Loading map data...</span>
                </div>
            ) : (
                <div className="flex flex-col items-end">
                    <span className="hidden sm:block text-[10px] uppercase tracking-widest text-white/40 mb-1">Current Selection</span>
                    <select 
                        className="bg-transparent border-0 text-xs sm:text-sm font-medium focus:outline-none appearance-none cursor-pointer text-white max-w-[140px] sm:max-w-none"
                        style={{ textAlignLast: 'right' }}
                        value={selectedCountryId}
                        onChange={(e) => setSelectedCountryId(e.target.value)}
                    >
                        <option value="" className="bg-[#0F0F12]">Select a country...</option>
                        {countries.map(c => (
                            <option key={c.id} value={c.id} className="bg-[#0F0F12]">{c.name}</option>
                        ))}
                    </select>
                </div>
            )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden relative">
        <VerticalPiano activeNote={null} />
        
        <div className="flex-1 relative bg-[radial-gradient(circle_at_center,_rgba(212,175,55,0.05)_0%,_rgba(15,15,18,1)_70%)]" ref={containerRef}>
          {mapData && mapData.points.length > 0 ? (
              <MapCanvas 
                  points={mapData.points} 
                  svgPath={mapData.svgPath}
                  isPlaying={isPlaying} 
                  onPlaybackComplete={handlePlaybackComplete}
              />
          ) : (
              <div className="absolute inset-0 flex items-center justify-center text-white/40">
                  Select a country to load its boundary
              </div>
          )}
        </div>
      </div>

      {/* Footer / Controls */}
      <div className="h-16 sm:h-24 border-t border-white/10 flex items-center justify-between px-4 sm:px-10 gap-2 sm:gap-12 bg-[#0F0F12] z-20">
        <div className="flex items-center gap-4">
            <button
                onClick={handlePlayToggle}
                disabled={!mapData || mapData.points.length === 0}
                className={`w-10 h-10 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-transform ${
                    (!mapData || mapData.points.length === 0) ? 'bg-white/5 text-white/20 cursor-not-allowed' :
                    isPlaying ? 'bg-[#D4AF37]/20 text-[#D4AF37] hover:bg-[#D4AF37]/30' : 'bg-[#D4AF37] text-black hover:scale-105'
                }`}
            >
                {isPlaying ? <Square className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-1" />}
            </button>
            <div className="hidden sm:flex flex-col">
                <span className="text-xs font-bold tracking-widest uppercase">{isPlaying ? 'Live Playback' : 'Ready'}</span>
                <span className="text-[10px] text-white/40">{mapData ? mapData.points.length : 0} coordinates</span>
            </div>

            {/* Drum beat toggle */}
            <div className="w-px h-6 sm:h-8 bg-white/10 mx-1" />
            <button
                onClick={() => setDrumEnabled(d => !d)}
                disabled={!mapData || mapData.points.length === 0}
                title="Toggle drum beat"
                className={`flex items-center gap-1.5 sm:gap-2 transition-colors disabled:opacity-20 disabled:cursor-not-allowed ${
                    drumEnabled ? 'text-[#D4AF37]' : 'text-white/35 hover:text-white/70'
                }`}
            >
                <Drum className="w-4 h-4" />
                <span className="hidden sm:inline text-[10px] uppercase tracking-widest font-medium">Beat</span>
            </button>
        </div>
        
        <div className="flex items-center gap-3 sm:gap-6 border-l border-white/10 pl-3 sm:pl-6 lg:pl-12">
            {isRecording ? (
                <button
                  onClick={stopRecording}
                  className="flex items-center gap-2 text-[10px] tracking-widest uppercase font-medium text-[#D4AF37] hover:text-[#D4AF37]/70 transition-colors"
                  title="Stop recording"
                >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-pulse" />
                    STOP
                </button>
            ) : (
                <button
                  onClick={startRecording}
                  disabled={!mapData || mapData.points.length === 0}
                  className="flex items-center gap-2 text-[10px] tracking-widest uppercase font-medium text-white/50 hover:text-white disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                  title="Record video"
                >
                    <span className="w-1.5 h-1.5 rounded-full bg-white/50" />
                    REC
                </button>
            )}
            
            <div className="text-[10px] text-white/20 uppercase tracking-[0.3em] font-serif italic hidden md:block">Concept by Shahnab</div>
        </div>
      </div>
    </div>
  );
}
