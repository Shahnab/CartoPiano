export interface MapPoint {
  x: number;
  y: number;
  width: number;
  note: string;
  played: boolean;
  duration: string;
}

export interface ProcessedMapData {
  points: MapPoint[];
  svgPath: string;
}

export interface Country {
  id: string;
  name: string;
  geometry: any;
}
