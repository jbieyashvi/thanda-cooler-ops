import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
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
  onHover?: (id: string | null) => void;
}

/**
 * Map of the filtered coolers. Zoomed out: one circle per area (number = coolers there, red/amber
 * badges = how many of them are high/medium priority); click a circle to zoom in. Zoomed in: one pin
 * per cooler. The open cooler is framed beside the drawer; "Reset view" frames every filtered cooler
 * again without touching the filters.
 */
export function CoolerMap({ views, activeId, hoverId, onOpen, onHover }: Props) {
  const [clustered, setClustered] = useState(true);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{ pins: L.LayerGroup; areas: L.LayerGroup; rings: L.LayerGroup } | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const cb = useRef({ onOpen, onHover });
  cb.current = { onOpen, onHover };
  const viewsRef = useRef(views);
  viewsRef.current = views;
  /** Frame every filtered cooler. */
  const frame = (animate = false) => {
    const m = map.current;
    if (!m) return;
    const vs = viewsRef.current;
    if (vs.length) m.fitBounds(L.latLngBounds(vs.map((v) => coolerLL(v.cooler))).pad(0.15), { maxZoom: 15, animate });
    else m.setView([22.5, 79], 5, { animate });
  };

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
      setClustered(!close);
      for (const [layer, show] of [[pins, close], [rings, close], [areas, !close]] as const) {
        if (show && !m.hasLayer(layer)) layer.addTo(m);
        if (!show && m.hasLayer(layer)) m.removeLayer(layer);
      }
      hl.current();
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
      marker.on('mouseover', () => cb.current.onHover?.(c.id));
      marker.on('mouseout', () => cb.current.onHover?.(null));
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
        alt: `${area}: ${list.length} coolers${issues ? `, ${issues} high priority` : ''}${verify ? `, ${verify} medium priority` : ''}. Zoom in.`,
        keyboard: true,
      });
      const counts = [issues && `<span class="mtip__hi">${issues} high</span>`, verify && `<span class="mtip__med">${verify} medium</span>`].filter(Boolean).join(' · ');
      bubble.bindTooltip(`<b>${esc(area)}</b><br><span>${list.length} cooler${list.length === 1 ? '' : 's'}${counts ? ` · ${counts} priority` : ' · none need action'}</span><br><span class="mtip__hint">Click to zoom in</span>`, { direction: 'top', offset: [0, -26], className: 'mtip' });
      bubble.on('click', () => m.fitBounds(L.latLngBounds(list.map((v) => coolerLL(v.cooler))).pad(0.3), { maxZoom: 15 }));
      bubble.addTo(ls.areas);
    }

    (m as L.Map & { _sync?: () => void })._sync?.();
  }, [key]);

  // Frame the coolers when the filtered set changes (not when one changes priority after an action).
  const ids = views.map((v) => v.cooler.id).join('|');
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (activeId && views.some((v) => v.cooler.id === activeId)) focus(activeId, false);
    else frame();
    (m as L.Map & { _sync?: () => void })._sync?.();
  }, [ids]);

  // Bring the open cooler into view, in the part of the map the drawer does not cover.
  const focus = (id: string, animate = true) => {
    const m = map.current;
    const v = viewsRef.current.find((x) => x.cooler.id === id);
    if (!m || !v || !el.current) return;
    const ll = coolerLL(v.cooler);
    // A map that has no view yet reports no zoom: place it directly.
    const ready = (m as L.Map & { _loaded?: boolean })._loaded;
    if (!ready) animate = false;
    const z = Math.max(ready ? m.getZoom() : 0, 14);
    const mapBox = el.current.getBoundingClientRect();
    const drawer = document.querySelector('.drawer')?.getBoundingClientRect();
    const covered = drawer ? Math.max(0, Math.min(mapBox.right, mapBox.left + mapBox.width) - drawer.left) : 0;
    const target = m.unproject(m.project(ll, z).add([Math.min(covered, mapBox.width * 0.6) / 2, 0]), z);
    if (animate) m.flyTo(target, z, { duration: 0.5 });
    else m.setView(target, z, { animate: false });
  };
  useEffect(() => {
    if (!activeId) return;
    const t = setTimeout(() => focus(activeId), 60); // after the drawer has laid out
    return () => clearTimeout(t);
  }, [activeId]);

  // Highlight the hovered / open cooler (again after a zoom adds the pins to the map).
  const hl = useRef(() => {});
  hl.current = () => {
    for (const [id, mk] of markers.current) {
      const node = mk.getElement()?.querySelector('.mpin');
      node?.classList.toggle('is-hover', id === hoverId);
      node?.classList.toggle('is-active', id === activeId);
      if (id === hoverId || id === activeId) mk.setZIndexOffset(1000);
      else mk.setZIndexOffset(0);
    }
  };
  useEffect(() => hl.current(), [hoverId, activeId, key]);

  return (
    <>
      <div ref={el} className="cmap" role="region" aria-label="Map of coolers. Pins are approximate locations; the list beside the map has the same coolers." />
      <button type="button" className="cmap-reset" onClick={() => frame(true)} title="Show every cooler that matches the filters">
        <RotateCcw size={14} aria-hidden /> Reset view
      </button>
      <div className="map-legend" aria-label="Map legend">
        {clustered ? (
          <>
            <span><i className="lg-bub">12</i>Coolers in the area</span>
            <span><i className="lg-badge lg-badge--red">2</i>High priority</span>
            <span><i className="lg-badge lg-badge--amber">3</i>Medium priority</span>
            <span className="map-legend__note">Counts follow your filters · click an area to zoom in</span>
          </>
        ) : (
          <>
            <span><i className="mpin mpin--critical mpin--smart" />High</span>
            <span><i className="mpin mpin--warning mpin--smart" />Medium</span>
            <span><i className="mpin mpin--low mpin--smart" />Low priority</span>
            <span><i className="mpin mpin--ok mpin--smart" />No action needed</span>
            <span className="map-legend__note">Filled = Smart (sensor) · hollow = Basic (no sensor) · places are approximate</span>
          </>
        )}
      </div>
    </>
  );
}
