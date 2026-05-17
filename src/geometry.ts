import { geoBounds, geoEquirectangular, geoPath } from 'd3-geo';
import { Country, MapPoint, ProcessedMapData } from './types';

export const NOTES = [
    "A0", "A#0", "B0", 
    "C1", "C#1", "D1", "D#1", "E1", "F1", "F#1", "G1", "G#1", "A1", "A#1", "B1",
    "C2", "C#2", "D2", "D#2", "E2", "F2", "F#2", "G2", "G#2", "A2", "A#2", "B2",
    "C3", "C#3", "D3", "D#3", "E3", "F3", "F#3", "G3", "G#3", "A3", "A#3", "B3",
    "C4", "C#4", "D4", "D#4", "E4", "F4", "F#4", "G4", "G#4", "A4", "A#4", "B4",
    "C5", "C#5", "D5", "D#5", "E5", "F5", "F#5", "G5", "G#5", "A5", "A#5", "B5",
    "C6", "C#6", "D6", "D#6", "E6", "F6", "F#6", "G6", "G#6", "A6", "A#6", "B6",
    "C7", "C#7", "D7", "D#7", "E7", "F7", "F#7", "G7", "G#7", "A7", "A#7", "B7",
    "C8"
].reverse(); // Reverse so index 0 is C8 (top), index 87 is A0 (bottom)

// C major hexatonic (pentatonic + major 7th B): C D E G A B
// Adding B creates the leading-tone B→C resolution, giving the melody more character
// Exported so MapCanvas can use it for stepwise-motion sorting
export const MELODIC_SCALE = [
    "C3", "D3", "E3", "G3", "A3", "B3",
    "C4", "D4", "E4", "G4", "A4", "B4",
    "C5", "D5", "E5", "G5", "A5", "B5",
    "C6"
].reverse();

function distance(p1: [number, number], p2: [number, number]) {
    return Math.sqrt(Math.pow(p1[0] - p2[0], 2) + Math.pow(p1[1] - p2[1], 2));
}

export function generatePointsFromCountry(country: Country, width: number, height: number): ProcessedMapData {
    if (!country || !country.geometry) return { points: [], svgPath: "" };

    try {
        // Create a feature so d3 can process it
        const feature = { type: "Feature" as const, geometry: country.geometry, properties: {} };

        // World fills the full canvas edge-to-edge; individual countries have a small margin
        const isWorld = country.id === "WORLD";
        const pad = isWorld ? 2 : Math.min(width, height) * 0.06;
        const projection = geoEquirectangular().fitExtent([[pad, pad], [width - pad, height - pad]], feature as any);
        
        const pathGenerator = geoPath().projection(projection);
        const svgPath = pathGenerator(feature as any) || "";
        
        const polygons: [number, number][][] = [];
        
        const extractPolygons = (geometry: any) => {
            if (!geometry) return;
            if (geometry.type === "Polygon") {
                geometry.coordinates.forEach((ring: any) => polygons.push(ring));
            } else if (geometry.type === "MultiPolygon") {
                geometry.coordinates.forEach((poly: any) => {
                    poly.forEach((ring: any) => polygons.push(ring));
                });
            } else if (geometry.type === "GeometryCollection") {
                geometry.geometries.forEach((geom: any) => extractPolygons(geom));
            }
        };
        
        extractPolygons(country.geometry);

        let rawPoints: [number, number][] = [];
        
        // Sample points along the polygon boundaries
        const SAMPLE_STEP = isWorld ? 35 : 12; // pixels (increase step significantly to prevent too many points for world map)
        
        // Sort rings by size (approximate) and take top 200 rings to prevent processing 1000s of tiny islands
        if (isWorld) {
            polygons.sort((a, b) => b.length - a.length);
            if (polygons.length > 500) {
                polygons.length = 500;
            }
        }

        polygons.forEach(ring => {
            for (let i = 0; i < ring.length - 1; i++) {
                const p1 = projection(ring[i] as [number, number]);
                const p2 = projection(ring[i + 1] as [number, number]);
                
                if (!p1 || !p2) continue; // Safety check in case projection fails
                
                const dist = distance(p1 as [number, number], p2 as [number, number]);
                const steps = Math.max(1, Math.floor(dist / SAMPLE_STEP));
                
                for (let j = 0; j < steps; j++) {
                    const t = j / steps;
                    const x = p1[0] + (p2[0] - p1[0]) * t;
                    const y = p1[1] + (p2[1] - p1[1]) * t;
                    
                    rawPoints.push([x, y]);
                }
            }
        });

        // Remove duplicates or too-close points
        // Keep dots distinct but allow more for tighter boundaries, significantly increased to reduce density and noise
        const thresholdX = isWorld ? 18 : 16;
        const thresholdY = isWorld ? 12 : 12;
        const filteredPoints: [number, number][] = [];
        for (const p of rawPoints) {
            if (filteredPoints.length === 0) {
                filteredPoints.push(p);
                continue;
            }
            
            // Find if this point is too close to ANY existing filtered point
            let isTooClose = false;
            for (let fp of filteredPoints) {
                const dx = Math.abs(p[0] - fp[0]);
                const dy = Math.abs(p[1] - fp[1]);
                // If they are on the same vertical line, we demand more vertical distance
                // If they are on the same horizontal line, we demand more horizontal distance
                if (dx < thresholdX && dy < thresholdY) {
                    isTooClose = true;
                    break;
                }
            }
            
            if (!isTooClose) {
                filteredPoints.push(p);
            }
        }

        // Now map Y coordinates to notes
        // y = 0 is highest note, y = height is lowest note
        const resultPoints = filteredPoints.map(p => {
            const yPercent = Math.max(0, Math.min(1, p[1] / height));
            // Use melodic scale for nicer sounding results
            const noteIndex = Math.floor(yPercent * (MELODIC_SCALE.length - 1));
            
            const pointWidth = isWorld ? 6 + Math.random() * 8 : 8 + Math.random() * 20; // dash length
            
            // Sustained durations only — 8th notes sound choppy and cluttered
            const duration = pointWidth > 18 ? "2n" : "4n";

            return {
                x: p[0],
                y: p[1],
                width: pointWidth,
                duration,
                note: MELODIC_SCALE[noteIndex],
                played: false
            };
        }).sort((a, b) => a.x - b.x); // Sort by X coordinate for playback

        return { points: resultPoints, svgPath };
    } catch (e) {
        console.error("Error generating points", e);
        return { points: [], svgPath: "" };
    }
}
