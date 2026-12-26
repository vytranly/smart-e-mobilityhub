'use client';

import { useEffect, useRef } from 'react';
import type LType from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useT } from '@/lib/i18n';
import { HubSummary } from '@/type';

interface HubLeafletMapProps {
  hubs: HubSummary[];
  selectedHubId: string;
  onSelectHub: (hubId: string) => void;
}

const DEFAULT_CENTER: [number, number] = [10.8758, 106.8007]; // Khu đô thị ĐHQG-HCM

function getOccupancy(hub: HubSummary): number {
  return hub.stats?.occupancy_pct ?? hub.occupancy_pct ?? 0;
}

function getMarkerColor(occupancyPct: number, isOverloaded: boolean): string {
  if (isOverloaded || occupancyPct >= 85) return '#e11d48'; // rose-600
  if (occupancyPct >= 60) return '#d97706'; // amber-600
  return '#059669'; // emerald-600
}

export function HubLeafletMap({ hubs, selectedHubId, onSelectHub }: HubLeafletMapProps) {
  const { t, lang } = useT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const markersLayerRef = useRef<LType.LayerGroup | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const fittedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;
      const map = L.map(containerRef.current, {
        center: DEFAULT_CENTER,
        zoom: 14,
        zoomControl: true,
      });

      // Primary tile: OpenStreetMap DE mirror (miễn phí, không cần API key, ổn định); fallback sang Esri World Street Map
      const primaryLayer = L.tileLayer(
        'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
        {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18,
        },
      );

      let fallbackAdded = false;
      primaryLayer.on('tileerror', () => {
        if (fallbackAdded || !mapRef.current) return;
        fallbackAdded = true;
        L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
          {
            attribution: 'Tiles &copy; Esri',
            maxZoom: 19,
          },
        ).addTo(map);
      });

      primaryLayer.addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      resizeTimer = setTimeout(() => {
        map.invalidateSize();
      }, 250);
    }

    void initMap();

    return () => {
      cancelled = true;
      if (resizeTimer) clearTimeout(resizeTimer);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersLayerRef.current = null;
        fittedRef.current = false;
      }
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!L || !map || !layer) return;

    layer.clearLayers();
    const boundsPoints: [number, number][] = [];

    for (const hub of hubs) {
      const lat = Number(hub.latitude);
      const lng = Number(hub.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;

      boundsPoints.push([lat, lng]);
      const occ = getOccupancy(hub);
      const isOverloaded = hub.stats?.is_overloaded ?? hub.is_overloaded ?? false;
      const isSelected = hub.id === selectedHubId;
      const color = getMarkerColor(occ, isOverloaded);
      const availVehicles = hub.stats?.available_vehicles ?? hub.available_vehicles ?? 0;
      const availSlots = hub.stats?.available_slots ?? hub.available_slots ?? 0;

      const marker = L.circleMarker([lat, lng], {
        radius: isSelected ? 12 : 9,
        color: isSelected ? '#0f172a' : '#ffffff',
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      const tipLabel =
        lang === 'en'
          ? `<strong>${hub.name}</strong><br/>Vehicles: ${availVehicles} · Slots: ${availSlots} · Full: ${occ}%`
          : `<strong>${hub.name}</strong><br/>Xe: ${availVehicles} · Slot: ${availSlots} · Đầy: ${occ}%`;

      marker.bindTooltip(`<div style="font-size:11px;line-height:1.3">${tipLabel}</div>`, {
        direction: 'top',
        offset: [0, -8],
      });

      marker.on('click', () => onSelectHub(hub.id));
      marker.addTo(layer);

      if (isSelected && fittedRef.current) {
        map.panTo([lat, lng], { animate: true, duration: 0.4 });
      }
    }

    if (!fittedRef.current && boundsPoints.length > 1) {
      fittedRef.current = true;
      map.fitBounds(boundsPoints, { padding: [28, 28], maxZoom: 15 });
    }
    map.invalidateSize();
  }, [hubs, selectedHubId, onSelectHub, lang]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
      <div ref={containerRef} className="z-0 h-60 w-full bg-slate-100 dark:bg-slate-900" />
      <div className="flex items-center justify-between bg-white/95 px-3 py-1.5 text-[10px] text-slate-600 dark:bg-slate-900/95 dark:text-slate-400">
        <span>{t('map.title')}</span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> {t('map.free')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-600" /> {t('map.busy')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-600" /> {t('map.overloaded')}
          </span>
        </div>
      </div>
    </div>
  );
}
