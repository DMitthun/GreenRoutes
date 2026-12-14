import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, Navigation, Bus, Car, Train, Zap, Compass } from 'lucide-react';
import { GeoPoint } from '../types/commute';

interface GoogleStyleMapProps {
  origin: GeoPoint;
  destination: GeoPoint;
  onSelectOrigin: (pt: GeoPoint) => void;
  onSelectDestination: (pt: GeoPoint) => void;
  onRouteDistanceComputed?: (roadKm: number) => void;
  activeModeFilter: 'ALL' | 'BUS' | 'CAR' | 'METRO' | 'EV';
  trafficFactor: number;
}

interface RouteStats {
  distanceKm: number;
  durationMins: number;
  source: 'OSRM Live Road Network' | 'Road Geometry Estimate';
}

export const GoogleStyleMap: React.FC<GoogleStyleMapProps> = ({
  origin,
  destination,
  onSelectOrigin,
  onSelectDestination,
  onRouteDistanceComputed,
  activeModeFilter,
  trafficFactor
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layersGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [pickTarget, setPickTarget] = useState<'origin' | 'destination'>('destination');
  const [carRoute, setCarRoute] = useState<RouteStats>({
    distanceKm: 10.0,
    durationMins: 25,
    source: 'OSRM Live Road Network'
  });
  const [busRoute, setBusRoute] = useState<RouteStats>({
    distanceKm: 10.4,
    durationMins: 35,
    source: 'OSRM Live Road Network'
  });
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [originQuery, setOriginQuery] = useState(origin.name);
  const [destinationQuery, setDestinationQuery] = useState(destination.name);
  const [searching, setSearching] = useState<'origin' | 'destination' | null>(null);
  const [placeError, setPlaceError] = useState('');

  useEffect(() => setOriginQuery(origin.name), [origin.name]);
  useEffect(() => setDestinationQuery(destination.name), [destination.name]);

  const searchPlace = async (target: 'origin' | 'destination') => {
    const query = target === 'origin' ? originQuery.trim() : destinationQuery.trim();
    if (!query) return;
    setSearching(target);
    setPlaceError('');
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`);
      if (!response.ok) throw new Error('Location search is temporarily unavailable.');
      const results = await response.json();
      if (!results.length) throw new Error(`No matching place found for “${query}”.`);
      const place = results[0];
      const point: GeoPoint = { name: place.display_name.split(',').slice(0, 2).join(','), lat: Number(place.lat), lng: Number(place.lon) };
      if (target === 'origin') onSelectOrigin(point); else onSelectDestination(point);
      mapInstanceRef.current?.flyTo([point.lat, point.lng], 13);
    } catch (error) {
      setPlaceError(error instanceof Error ? error.message : 'Could not find that location.');
    } finally {
      setSearching(null);
    }
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [(origin.lat + destination.lat) / 2, (origin.lng + destination.lng) / 2],
      zoom: 12,
      zoomControl: true
    });

    const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors (Free Open Tile API)',
      maxZoom: 19
    });

    osmLayer.addTo(map);
    tileLayerRef.current = osmLayer;

    const group = L.layerGroup().addTo(map);
    layersGroupRef.current = group;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const clickedPt: GeoPoint = {
        name: `Pinned (${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)})`,
        lat: Number(e.latlng.lat.toFixed(5)),
        lng: Number(e.latlng.lng.toFixed(5))
      };
      setPickTarget((prev) => {
        if (prev === 'origin') {
          onSelectOrigin(clickedPt);
          return 'destination';
        } else {
          onSelectDestination(clickedPt);
          return 'origin';
        }
      });
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Switch between Normal (OSM) and Satellite (Esri World Imagery - free public tiles)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const nextLayer =
      mapType === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            {
              attribution: '&copy; Esri World Imagery (Free Satellite Tiles)',
              maxZoom: 19
            }
          )
        : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors (Free Open Tile API)',
            maxZoom: 19
          });

    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;
  }, [mapType]);

  // Fetch shortest actual road route from public OSRM API & draw Bus, Car, Metro, EV layers
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layersGroupRef.current;
    if (!map || !group) return;

    let cancelled = false;
    group.clearLayers();

    const originIcon = L.divIcon({
      className: 'custom-gm-pin',
      html: `<div style="background:#188038;color:#fff;font-weight:700;font-size:11px;padding:4px 8px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);white-space:nowrap;">A • Origin</div>`,
      iconSize: [74, 26],
      iconAnchor: [37, 13]
    });

    const destIcon = L.divIcon({
      className: 'custom-gm-pin',
      html: `<div style="background:#d93025;color:#fff;font-weight:700;font-size:11px;padding:4px 8px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);white-space:nowrap;">B • Campus</div>`,
      iconSize: [78, 26],
      iconAnchor: [39, 13]
    });

    L.marker([origin.lat, origin.lng], { icon: originIcon })
      .bindPopup(`<b>Origin:</b> ${origin.name}`)
      .addTo(group);

    L.marker([destination.lat, destination.lng], { icon: destIcon })
      .bindPopup(`<b>Destination:</b> ${destination.name}`)
      .addTo(group);

    const drawRoutes = async () => {
      setLoadingRoute(true);
      try {
        // Free open OSRM public routing endpoint (no API key needed)
        const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&alternatives=true`;
        const res = await fetch(url);
        const data = await res.json();

        if (cancelled) return;

        if (data?.routes?.length > 0) {
          const primary = data.routes[0];
          const roadKm = Number((primary.distance / 1000).toFixed(1));
          const baseMins = Math.max(4, Math.round((primary.duration / 60) * trafficFactor));

          const coords: [number, number][] = primary.geometry.coordinates.map(
            (c: [number, number]) => [c[1], c[0]]
          );

          // Query OpenStreetMap for fuel and EV charging stops near the actual road route.
          const lats = coords.map(([lat]) => lat);
          const lngs = coords.map(([, lng]) => lng);
          const south = Math.min(...lats), north = Math.max(...lats);
          const west = Math.min(...lngs), east = Math.max(...lngs);
          const overpassQuery = `[out:json][timeout:20];(nwr[amenity~"^(fuel|charging_station)$"](${south},${west},${north},${east}););out center tags;`;
          fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: `data=${encodeURIComponent(overpassQuery)}`
          }).then((response) => response.json()).then((places) => {
            if (cancelled) return;
            const nearRoute = (lat: number, lng: number) => coords.some(([routeLat, routeLng]) =>
              map.distance([lat, lng], [routeLat, routeLng]) < 550
            );
            (places.elements || []).forEach((place: any) => {
              const lat = place.lat ?? place.center?.lat;
              const lng = place.lon ?? place.center?.lon;
              if (typeof lat !== 'number' || typeof lng !== 'number' || !nearRoute(lat, lng)) return;
              const isFuel = place.tags?.amenity === 'fuel';
              const title = place.tags?.name || (isFuel ? 'Petrol station' : 'EV charging station');
              const iconColor = isFuel ? '#dc2626' : '#15803d';
              const icon = L.divIcon({
                className: 'route-poi-icon',
                html: `<span style="display:grid;place-items:center;width:30px;height:30px;border:2px solid #fff;border-radius:50%;background:${iconColor};color:#fff;font-size:16px;line-height:1;box-shadow:0 2px 7px rgba(0,0,0,.4)">${isFuel ? '⛽' : '⚡'}</span>`,
                iconSize: [30, 30], iconAnchor: [15, 15]
              });
              const popup = document.createElement('div');
              const name = document.createElement('strong');
              name.textContent = title;
              const kind = document.createElement('div');
              kind.textContent = isFuel ? 'Petrol / diesel station near selected route' : 'EV charging station near selected route';
              popup.append(name, kind);
              L.marker([lat, lng], { icon, title }).bindPopup(popup).addTo(group);
            });
          }).catch(() => { /* Nearby places are optional if the public map service is busy. */ });

          // Bus shortest road corridor (slightly offset / transit corridor path)
          const busCoords: [number, number][] = data.routes[1]?.geometry?.coordinates
            ? data.routes[1].geometry.coordinates.map((c: [number, number]) => [c[1], c[0]])
            : coords;

          if (activeModeFilter === 'ALL' || activeModeFilter === 'CAR' || activeModeFilter === 'EV') {
            L.polyline(coords, {
              color: activeModeFilter === 'EV' ? '#0d9488' : '#ea4335',
              weight: 5,
              opacity: 0.9
            })
              .bindPopup(
                `<b>${activeModeFilter === 'EV' ? 'EV Car Best Route' : 'Car Shortest Traffic Route'}</b><br/>Distance: ${roadKm} km • Est. Time: ${baseMins} mins`
              )
              .addTo(group);
          }

          if (activeModeFilter === 'ALL' || activeModeFilter === 'BUS' || activeModeFilter === 'EV') {
            L.polyline(busCoords, {
              color: '#f9ab00',
              weight: 5,
              opacity: 0.92,
              dashArray: '8, 6'
            })
              .bindPopup(
                `<b>Bus Public Transit Route (Shortest Road Path)</b><br/>Distance: ${(roadKm * 1.03).toFixed(1)} km • Est. Time: ${Math.round(baseMins * 1.32)} mins`
              )
              .addTo(group);
          }

          if (activeModeFilter === 'ALL' || activeModeFilter === 'METRO') {
            // Direct metro rapid corridor line between A and B
            const midLat = (origin.lat + destination.lat) / 2 + 0.008;
            const midLng = (origin.lng + destination.lng) / 2;
            L.polyline(
              [
                [origin.lat, origin.lng],
                [midLat, midLng],
                [destination.lat, destination.lng]
              ],
              {
                color: '#1a73e8',
                weight: 5,
                opacity: 0.95
              }
            )
              .bindPopup(
                `<b>Metro Rapid Transit Corridor</b><br/>Est. Time: ${Math.max(5, Math.round(baseMins * 0.78))} mins • Lowest CO2e`
              )
              .addTo(group);
          }

          setCarRoute({
            distanceKm: roadKm,
            durationMins: baseMins,
            source: 'OSRM Live Road Network'
          });
          setBusRoute({
            distanceKm: Number((roadKm * 1.03).toFixed(1)),
            durationMins: Math.round(baseMins * 1.32),
            source: 'OSRM Live Road Network'
          });

          if (onRouteDistanceComputed) {
            onRouteDistanceComputed(roadKm);
          }

          const bounds = L.latLngBounds([
            [origin.lat, origin.lng],
            [destination.lat, destination.lng]
          ]);
          map.fitBounds(bounds, { padding: [36, 36] });
        }
      } catch {
        // Fallback if offline
        const fallbackLine: [number, number][] = [
          [origin.lat, origin.lng],
          [destination.lat, destination.lng]
        ];
        L.polyline(fallbackLine, { color: '#1a73e8', weight: 4 }).addTo(group);
        setCarRoute((prev) => ({ ...prev, source: 'Road Geometry Estimate' }));
        setBusRoute((prev) => ({ ...prev, source: 'Road Geometry Estimate' }));
      } finally {
        if (!cancelled) setLoadingRoute(false);
      }
    };

    drawRoutes();

    return () => {
      cancelled = true;
    };
  }, [origin, destination, activeModeFilter, trafficFactor]);

  return (
    <div className="gm-map-shell">
      {/* Top Google Maps-style floating toolbar */}
      <div className="gm-map-topbar">
        <div className="gm-map-pill">
          <Compass size={14} />
          <span>Click map to place <strong>{pickTarget === 'origin' ? 'A (Origin)' : 'B (Destination)'}</strong></span>
        </div>

        <form className="gm-place-search" onSubmit={(e) => { e.preventDefault(); void searchPlace('origin'); }}>
          <label>From<input type="search" aria-label="From location" autoComplete="street-address" required value={originQuery} onChange={(e) => setOriginQuery(e.target.value)} placeholder="Type a place or address" /></label>
          <button type="submit" disabled={searching !== null}>{searching === 'origin' ? 'Searching…' : 'Set origin'}</button>
        </form>
        <form className="gm-place-search" onSubmit={(e) => { e.preventDefault(); void searchPlace('destination'); }}>
          <label>To<input type="search" aria-label="To location" autoComplete="street-address" required value={destinationQuery} onChange={(e) => setDestinationQuery(e.target.value)} placeholder="Type a place or address" /></label>
          <button type="submit" disabled={searching !== null}>{searching === 'destination' ? 'Searching…' : 'Set destination'}</button>
        </form>
        {placeError && <div className="gm-place-error" role="status">{placeError}</div>}

        <div className="gm-map-actions">
          <button
            type="button"
            className={`gm-map-btn ${mapType === 'roadmap' ? 'active' : ''}`}
            onClick={() => setMapType('roadmap')}
          >
            <Navigation size={13} /> Map
          </button>
          <button
            type="button"
            className={`gm-map-btn ${mapType === 'satellite' ? 'active' : ''}`}
            onClick={() => setMapType('satellite')}
          >
            <Layers size={13} /> Satellite
          </button>
        </div>
      </div>

      {/* Actual interactive map canvas */}
      <div ref={mapContainerRef} className="gm-map-canvas" />
      <div className="gm-poi-legend"><span><i className="fuel-dot">⛽</i> Petrol / diesel</span><span><i className="ev-dot">⚡</i> EV charger</span></div>

      {/* Floating Route & Mode Callout Badges (matches Google Maps + reference card) */}
      <div className="gm-map-badges">
        <div className="gm-route-chip car-chip">
          <Car size={13} />
          <span>
            Car {carRoute.durationMins} mins ({carRoute.distanceKm} km)
          </span>
        </div>
        <div className="gm-route-chip bus-chip">
          <Bus size={13} />
          <span>
            Bus {busRoute.durationMins} mins ({busRoute.distanceKm} km)
          </span>
        </div>
        <div className="gm-route-chip metro-chip">
          <Train size={13} />
          <span>Metro {Math.max(5, Math.round(carRoute.durationMins * 0.78))} mins</span>
        </div>
        <div className="gm-route-chip ev-chip">
          <Zap size={13} />
          <span>{loadingRoute ? 'Routing OSRM...' : carRoute.source}</span>
        </div>
      </div>
    </div>
  );
};
