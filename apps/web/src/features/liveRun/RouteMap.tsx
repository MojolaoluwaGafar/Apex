import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type LatLng = [number, number];

type Props = {
  /** Route as one or more polylines (pauses split the route). */
  segments: LatLng[][];
  /** Live position, drawn as a dot with an accuracy halo. */
  current?: { lat: number; lng: number; acc: number } | null;
  /** Keep the live position centred. */
  follow?: boolean;
  /** Zoom to fit the whole route (for finished runs). */
  fit?: boolean;
  /** Called when the user drags the map, so the parent can stop following. */
  onUserPan?: () => void;
  className?: string;
  style?: React.CSSProperties;
};

const ROUTE_COLOR = "#ff5a1f";

/** Leaflet + OpenStreetMap route map. Uses circle markers, so no marker images are needed. */
export function RouteMap({ segments, current, follow = false, fit = false, onUserPan, className, style }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const line = useRef<L.Polyline | null>(null);
  const startDot = useRef<L.CircleMarker | null>(null);
  const endDot = useRef<L.CircleMarker | null>(null);
  const meDot = useRef<L.CircleMarker | null>(null);
  const meHalo = useRef<L.Circle | null>(null);
  const onPan = useRef(onUserPan);
  const centred = useRef(false);

  useEffect(() => {
    onPan.current = onUserPan;
  }, [onUserPan]);

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([20, 0], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    line.current = L.polyline([], { color: ROUTE_COLOR, weight: 5, opacity: 0.95, lineCap: "round", lineJoin: "round" }).addTo(m);
    m.on("dragstart", () => onPan.current?.());
    map.current = m;

    // Leaflet measures its container once; re-measure when the layout changes.
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);

    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      startDot.current = endDot.current = meDot.current = meHalo.current = null;
    };
  }, []);

  // Route line + start/end markers.
  useEffect(() => {
    const m = map.current;
    if (!m || !line.current) return;
    const nonEmpty = segments.filter((s) => s.length > 0);
    line.current.setLatLngs(nonEmpty);

    const first = nonEmpty[0]?.[0];
    if (first) {
      if (!startDot.current) startDot.current = L.circleMarker(first, { radius: 6, color: "#fff", weight: 2, fillColor: "#16a34a", fillOpacity: 1 }).addTo(m);
      else startDot.current.setLatLng(first);
    }

    if (fit) {
      const lastSeg = nonEmpty[nonEmpty.length - 1];
      const last = lastSeg?.[lastSeg.length - 1];
      if (last) {
        if (!endDot.current) endDot.current = L.circleMarker(last, { radius: 6, color: "#fff", weight: 2, fillColor: "#141413", fillOpacity: 1 }).addTo(m);
        else endDot.current.setLatLng(last);
      }
      if (nonEmpty.flat().length > 1) m.fitBounds(line.current.getBounds(), { padding: [28, 28], maxZoom: 17 });
      else if (first) m.setView(first, 16);
    }
  }, [segments, fit]);

  // Live position.
  useEffect(() => {
    const m = map.current;
    if (!m || !current) return;
    const ll: LatLng = [current.lat, current.lng];
    if (!meHalo.current) meHalo.current = L.circle(ll, { radius: current.acc, color: "#3b82f6", weight: 1, fillColor: "#3b82f6", fillOpacity: 0.12 }).addTo(m);
    else meHalo.current.setLatLng(ll).setRadius(current.acc);
    if (!meDot.current) meDot.current = L.circleMarker(ll, { radius: 8, color: "#fff", weight: 3, fillColor: "#3b82f6", fillOpacity: 1 }).addTo(m);
    else meDot.current.setLatLng(ll);

    if (follow) {
      if (!centred.current) {
        m.setView(ll, 17);
        centred.current = true;
      } else {
        m.panTo(ll, { animate: true });
      }
    }
  }, [current, follow]);

  return <div ref={el} className={className} style={style} />;
}
