import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AREA_LL } from '../data/geo';

export type AreaTone = 'high' | 'medium' | 'low' | 'none';
export interface PreviewArea {
  area: string;
  count: number;
  tone: AreaTone;
  rank?: number;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/**
 * Small, read-mostly map for the Overview: one marker per area, coloured by its worst priority.
 * Ranked areas carry their rank number. Clicking a marker selects the area (the full map lives in Coolers).
 */
export function ZoneMapPreview({ areas, selected, onSelect }: { areas: PreviewArea[]; selected: string | null; onSelect: (area: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const group = useRef<L.LayerGroup | null>(null);
  const fitted = useRef('');
  const cb = useRef(onSelect);
  cb.current = onSelect;

  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: false, scrollWheelZoom: false, attributionControl: true, minZoom: 3, maxZoom: 14, zoomSnap: 0.25 });
    L.control.zoom({ position: 'topright' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    group.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; fitted.current = ''; };
  }, []);

  const key = areas.map((a) => `${a.area}:${a.tone}:${a.count}:${a.rank ?? ''}`).join('|');
  useEffect(() => {
    const m = map.current, g = group.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts: [number, number][] = [];
    for (const a of areas) {
      const ll = AREA_LL[a.area];
      if (!ll) continue;
      pts.push(ll);
      const on = a.area === selected;
      const mk = L.marker(ll, {
        icon: L.divIcon({
          className: 'zmap-wrap',
          html: `<span class="zmap-pin zmap-pin--${a.tone}${on ? ' is-on' : ''}">${a.rank ?? ''}</span>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
        alt: `${a.area}: ${a.count} coolers${a.tone !== 'none' ? `, worst ${a.tone} priority` : ''}`,
        keyboard: true,
        zIndexOffset: on ? 1000 : a.rank ? 500 : 0,
      });
      mk.bindTooltip(`<b>${esc(a.area)}</b><br><span>${a.count} cooler${a.count === 1 ? '' : 's'} · ${a.tone === 'none' ? 'none need action' : `worst: ${a.tone} priority`}</span>`, { direction: 'top', offset: [0, -14], className: 'mtip' });
      mk.on('click', () => cb.current(a.area));
      mk.addTo(g);
    }
    if (fitted.current === key) return; // re-selecting an area keeps the user's pan and zoom
    fitted.current = key;
    if (pts.length) m.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 11, animate: false });
    else m.setView([22.5, 79], 4.5);
  }, [key, selected]);

  return <div ref={el} className="zmap" role="region" aria-label="Zone map preview. Markers are approximate area centres, not shop addresses." />;
}
