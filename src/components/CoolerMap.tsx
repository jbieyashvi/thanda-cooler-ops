import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CoolerView } from '../data/derive';
import { AREA_LL, coolerLL } from '../data/geo';

/** Below this zoom the map shows one bubble per area; at or above it, one pin per cooler. */
const PIN_ZOOM = 12;

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
// Pin colour = shared priority (same rules as every screen). Solid = Smart, hollow = Basic.
const pinTone = (v: CoolerView) => (v.priority.level === 'high' ? 'critical' : v.priority.level === 'medium' ? 'warning' : v.priority.level === 'low' ? 'low' : 'ok');

interface Props {
  views: CoolerView[];
  activeId?: string | null;
  hoverId?: string | null;
  onOpen: (id: string) => void;
  onArea: (area: string) => void;
}

export function CoolerMap({ views, activeId, hoverId, onOpen, onArea }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{ pins: L.LayerGroup; areas: L.LayerGroup; rings: L.LayerGroup } | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const cb = useRef({ onOpen, onArea });
  cb.current = { onOpen, onArea };

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: false, minZoom: 4, maxZoom: 18, zoomSnap: 0.5 });
    L.control.zoom({ position: 'topright' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    const pins = L.layerGroup();
    const areas = L.layerGroup();
    const rings = L.layerGroup();
    const sync = () => {
      const close = m.getZoom() >= PIN_ZOOM;
      for (const [layer, show] of [[pins, close], [rings, close], [areas, !close]] as const) {
        if (show && !m.hasLayer(layer)) layer.addTo(m);
        if (!show && m.hasLayer(layer)) m.removeLayer(layer);
      }
    };
    m.on('zoomend', sync);
    layers.current = { pins, areas, rings };
    map.current = m;
    // The container can change size when the sidebar collapses or the window resizes.
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    (m as L.Map & { _sync?: () => void })._sync = sync;
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      markers.current.clear();
    };
  }, []);

  // Rebuild pins and area bubbles when the filtered set changes, then frame it.
  const key = views.map((v) => `${v.cooler.id}:${v.priority.level}`).join('|');
  useEffect(() => {
    const m = map.current;
    const ls = layers.current;
    if (!m || !ls) return;
    ls.pins.clearLayers();
    ls.areas.clearLayers();
    ls.rings.clearLayers();
    markers.current.clear();

    const byArea = new Map<string, CoolerView[]>();
    for (const v of views) {
      const ll = coolerLL(v.cooler);
      const c = v.cooler;
      const tone = pinTone(v);
      const marker = L.marker(ll, {
        icon: L.divIcon({ className: 'mpin-wrap', html: `<span class="mpin mpin--${tone} mpin--${c.type.toLowerCase()}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] }),
        title: `${c.id} · ${c.shop}`,
        alt: `${c.id}, ${c.shop}`,
        riseOnHover: true,
      });
      marker.bindTooltip(`<b>${esc(c.shop)}</b><br><span>${esc(c.id)} · ${c.type}${v.priority.level ? ` · ${v.priority.level} priority<br>${esc(v.priority.reason)}` : ' · no action needed'}</span>`, { direction: 'top', offset: [0, -10], className: 'mtip' });
      marker.on('click', () => cb.current.onOpen(c.id));
      marker.addTo(ls.pins);
      markers.current.set(c.id, marker);
      byArea.set(c.area, [...(byArea.get(c.area) ?? []), v]);
    }

    for (const [area, list] of byArea) {
      const centre = AREA_LL[area];
      if (!centre) continue;
      const issues = list.filter((v) => v.priority.level === 'high').length;
      const verify = list.filter((v) => v.priority.level === 'medium').length;
      const tone = issues ? 'critical' : verify ? 'warning' : 'neutral';
      L.circle(centre, { radius: 1500, color: '#2b59e8', weight: 1, opacity: 0.35, fillOpacity: 0.05, dashArray: '4 4', interactive: false }).addTo(ls.rings);
      const bubble = L.marker(centre, {
        icon: L.divIcon({
          className: 'mbub-wrap',
          html: `<span class="mbub mbub--${tone}"><b>${list.length}</b>${issues || verify ? `<span class="mbub__badges">${issues ? `<i class="mbub__b mbub__b--red">${issues}</i>` : ''}${verify ? `<i class="mbub__b mbub__b--amber">${verify}</i>` : ''}</span>` : ''}</span><span class="mbub__label">${esc(area)}</span>`,
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        }),
        title: `${area}: ${list.length} coolers${issues ? `, ${issues} high priority` : ''}${verify ? `, ${verify} medium priority` : ''}`,
        alt: `${area}, ${list.length} coolers`,
      });
      bubble.on('click', () => cb.current.onArea(area));
      bubble.addTo(ls.areas);
    }

    if (views.length) {
      const b = L.latLngBounds(views.map((v) => coolerLL(v.cooler)));
      m.fitBounds(b.pad(0.15), { maxZoom: 15, animate: false });
    } else {
      m.setView([22.5, 79], 5);
    }
    (m as L.Map & { _sync?: () => void })._sync?.();
  }, [key]);

  // Highlight the hovered / open cooler.
  useEffect(() => {
    for (const [id, mk] of markers.current) {
      const node = mk.getElement()?.querySelector('.mpin');
      node?.classList.toggle('is-hover', id === hoverId);
      node?.classList.toggle('is-active', id === activeId);
      if (id === hoverId || id === activeId) mk.setZIndexOffset(1000);
      else mk.setZIndexOffset(0);
    }
  }, [hoverId, activeId, key]);

  return <div ref={el} className="cmap" role="region" aria-label="Map of coolers. Pins are approximate locations; the list beside the map has the same coolers." />;
}
