import React from 'react';
import { MapPin, Radio, Compass } from 'lucide-react';
import { Badge } from '../ui/Badge.tsx';

export interface TerrainSectorNode {
  city: string;
  label: string;
  coords: string;
  x: number;
  y: number;
  radiusKm: number;
  urgent?: boolean;
  mode: 'FIELD' | 'CITY_REMOTE';
  countText?: string;
}

const DEFAULT_SECTORS: TerrainSectorNode[] = [
  {
    city: 'Kullu',
    label: 'Kullu Relief Camp',
    coords: '31.95° N · 77.11° E',
    x: 245,
    y: 78,
    radiusKm: 60,
    urgent: true,
    mode: 'FIELD',
    countText: '60 km fence',
  },
  {
    city: 'Mandi',
    label: 'Mandi Trauma Hub',
    coords: '31.71° N · 76.93° E',
    x: 196,
    y: 126,
    radiusKm: 50,
    urgent: true,
    mode: 'FIELD',
    countText: '50 km medical',
  },
  {
    city: 'Shimla',
    label: 'Shimla State Grid',
    coords: '31.10° N · 77.17° E',
    x: 268,
    y: 162,
    radiusKm: 45,
    urgent: false,
    mode: 'FIELD',
    countText: 'Command node',
  },
  {
    city: 'Jaipur',
    label: 'Jaipur Remote Desk',
    coords: '26.91° N · 75.79° E',
    x: 92,
    y: 174,
    radiusKm: 100,
    urgent: false,
    mode: 'CITY_REMOTE',
    countText: 'Remote intake',
  },
];

interface SectorTerrainMapProps {
  selectedCity?: string;
  onSelectCity?: (city: string) => void;
  focusRadiusKm?: number;
  title?: string;
  subtitle?: string;
  nodes?: TerrainSectorNode[];
}

export const SectorTerrainMap: React.FC<SectorTerrainMapProps> = ({
  selectedCity = 'ALL',
  onSelectCity,
  focusRadiusKm,
  title = 'Active Corridor & Geo-Fence Sectors',
  subtitle = 'Click a sector node to filter shifts and requirements manually - GPS stays optional.',
  nodes = DEFAULT_SECTORS,
}) => {
  const normalizedSelected = selectedCity.trim().toLowerCase();
  const activeNode =
    nodes.find((n) => n.city.toLowerCase() === normalizedSelected) || nodes[1] || nodes[0];

  return (
    <div className="bg-white border border-[#dadcd2] rounded-2xl overflow-hidden shadow-card">
      {/* Map Header Bar */}
      <div className="px-4 sm:px-5 py-3.5 bg-[#f0efe8] border-b border-[#dadcd2] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1d3310] text-white flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-[#141812] leading-tight truncate">
              {title}
            </h3>
            <p className="text-[12px] text-[#586056] truncate">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="brand" size="sm">
            <span className="font-mono tabular-nums">
              {focusRadiusKm ?? activeNode.radiusKm} km fence
            </span>
          </Badge>
          <Badge variant="coral" size="sm">
            <Radio className="w-3 h-3" aria-hidden="true" /> Live Corridor
          </Badge>
        </div>
      </div>

      {/* Topographic Vector Map Viewport */}
      <div className="relative bg-terrain-lattice p-3 sm:p-4">
        <div className="relative rounded-xl border border-[#dadcd2] bg-[#f8f9f3] overflow-hidden">
          <svg
            viewBox="0 0 380 212"
            className="w-full h-[188px] sm:h-[212px] block select-none"
            role="img"
            aria-label="Topographic relief corridor map showing Kullu, Mandi, Shimla, and Jaipur dispatch sectors with geo-fence radius zones"
          >
            {/* Subtle Coordinate Grid Lines */}
            <g stroke="#e0e3d6" strokeWidth="0.8">
              <line x1="0" y1="53" x2="380" y2="53" />
              <line x1="0" y1="106" x2="380" y2="106" />
              <line x1="0" y1="159" x2="380" y2="159" />
              <line x1="95" y1="0" x2="95" y2="212" />
              <line x1="190" y1="0" x2="190" y2="212" />
              <line x1="285" y1="0" x2="285" y2="212" />
            </g>

            {/* Himalayan & River Valley Topographic Contour Lines */}
            <g fill="none" stroke="#c8d1bc" strokeWidth="1.15" opacity="0.85">
              <path d="M 110 20 C 175 18, 225 46, 290 26 C 330 14, 358 32, 380 42" />
              <path d="M 122 44 C 185 38, 240 68, 304 48 C 342 36, 366 56, 380 68" />
              <path d="M 132 72 C 190 66, 245 96, 315 76 C 348 66, 368 84, 380 96" />
              <path d="M 140 105 C 202 102, 248 134, 326 112 C 354 104, 370 118, 380 128" />
              <path d="M 18 138 C 72 126, 120 156, 168 148 C 228 138, 295 170, 380 154" />
              <path d="M 0 184 C 75 176, 138 198, 212 186 C 276 176, 330 198, 380 190" />
            </g>

            {/* Beas / Sutlej River Path */}
            <path
              d="M 278 10 C 258 42, 248 68, 226 95 C 208 118, 198 132, 168 158 C 142 180, 120 198, 86 212"
              fill="none"
              stroke="#9ec0d9"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.7"
            />

            {/* Relief Corridor Route Lines */}
            <g fill="none" stroke="#1d3310" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.7">
              <line x1="245" y1="78" x2="196" y2="126" />
              <line x1="196" y1="126" x2="268" y2="162" />
              <path d="M 92 174 Q 146 146 196 126" stroke="#1a4b7c" />
            </g>

            {/* Geo-Fence Radius Circles around Active Sectors */}
            {nodes.map((node) => {
              const isSelected =
                normalizedSelected !== 'all' &&
                normalizedSelected !== '' &&
                normalizedSelected === node.city.toLowerCase();
              const ringColor = node.mode === 'CITY_REMOTE' ? '#1a4b7c' : node.urgent ? '#c25e00' : '#1d3310';
              const radiusPx = isSelected ? 42 : node.urgent ? 30 : 24;
              return (
                <g key={node.city}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={radiusPx}
                    fill={ringColor}
                    fillOpacity={isSelected ? 0.14 : 0.07}
                    stroke={ringColor}
                    strokeWidth={isSelected ? 1.5 : 1}
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isSelected ? 6.5 : 5}
                    fill={ringColor}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={node.x + 9}
                    y={node.y - 6}
                    fontSize="10.5"
                    fontWeight="600"
                    fill="#141812"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {node.city}
                  </text>
                  <text
                    x={node.x + 9}
                    y={node.y + 6}
                    fontSize="8.5"
                    fill="#586056"
                    fontFamily="ui-monospace, monospace"
                  >
                    {node.countText || `${node.radiusKm}km`}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Coordinate Watermark Corner */}
          <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-white/95 border border-[#dadcd2] text-[11px] font-mono text-[#141812] tabular-nums shadow-card">
            {activeNode.coords}
          </div>
          <div className="hidden sm:flex items-center gap-2 absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-white/95 border border-[#dadcd2] text-[11px] text-[#363c34] shadow-card">
            <span className="w-2 h-2 rounded-full bg-[#c25e00]" aria-hidden="true" />
            <span>Field Urgent Zone</span>
            <span className="w-2 h-2 rounded-full bg-[#1a4b7c] ml-1" aria-hidden="true" />
            <span>Remote Help Desk</span>
          </div>
        </div>

        {/* Interactive Sector Filter Pills */}
        {onSelectCity && (
          <div className="flex flex-wrap items-center gap-1.5 pt-3">
            <button
              type="button"
              onClick={() => onSelectCity('')}
              className={`px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                !normalizedSelected || normalizedSelected === 'all'
                  ? 'bg-[#1d3310] text-white'
                  : 'bg-white border border-[#dadcd2] text-[#363c34] hover:border-[#1d3310]'
              }`}
            >
              All Sectors
            </button>
            {nodes.map((node) => {
              const isSelected = normalizedSelected === node.city.toLowerCase();
              return (
                <button
                  key={node.city}
                  type="button"
                  onClick={() => onSelectCity(isSelected ? '' : node.city)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors ${
                    isSelected
                      ? 'bg-[#1d3310] text-white'
                      : 'bg-white border border-[#dadcd2] text-[#363c34] hover:border-[#1d3310]'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{node.city}</span>
                  {node.urgent && !isSelected && (
                    <span className="w-2 h-2 rounded-full bg-[#d97706] suraksha-pulse" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
