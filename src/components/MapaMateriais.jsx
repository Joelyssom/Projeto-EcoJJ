import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getImageUrl } from "../services/api";

const customPin = L.divIcon({
  className: "custom-eco-pin",
  html: `<div style="background: #2e7d32; color: white; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; box-shadow: 0 3px 8px rgba(0,0,0,0.35); border: 2px solid white; cursor: pointer;">♻️</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  popupAnchor: [0, -34]
});

function MapaMateriais({ materiais = [], onMaterialClick }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Ponto central padrão: João Pessoa - PB
    const centroPadrao = [-7.1195, -34.845];

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current).setView(centroPadrao, 13);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> colaboradores'
      }).addTo(map);

      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;

    // Limpa marcadores anteriores (exceto camada de tiles)
    map.eachLayer((layer) => {
      if (layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });

    const comCoords = materiais.filter(
      (m) =>
        m.latitude &&
        m.longitude &&
        !isNaN(m.latitude) &&
        !isNaN(m.longitude)
    );

    if (comCoords.length > 0) {
      const bounds = [];

      comCoords.forEach((mat) => {
        const marker = L.marker([mat.latitude, mat.longitude], {
          icon: customPin
        }).addTo(map);

        bounds.push([mat.latitude, mat.longitude]);

        const popupDiv = document.createElement("div");
        popupDiv.style.minWidth = "180px";
        popupDiv.style.fontFamily = "inherit";

        const imgUrl = mat.imagem ? getImageUrl(mat.imagem) : null;
        const imgHtml = imgUrl
          ? `<img src="${imgUrl}" alt="${mat.titulo}" style="width:100%; height:90px; object-fit:cover; border-radius:6px; margin-bottom:6px;" />`
          : "";

        popupDiv.innerHTML = `
          ${imgHtml}
          <div style="font-weight:bold; color:#1b5e20; font-size:14px;">${mat.titulo}</div>
          <div style="font-size:12px; color:#555; margin:3px 0;"><strong>${mat.quantidade}</strong> · ${mat.categoria}</div>
          <div style="font-size:11px; color:#777; margin-bottom:8px;">📍 ${mat.localizacao}</div>
          <button id="btn-detalhes-${mat.id}" style="width:100%; background:#2e7d32; color:white; border:none; border-radius:6px; padding:6px; font-size:12px; font-weight:bold; cursor:pointer;">
            Ver detalhes
          </button>
        `;

        marker.bindPopup(popupDiv);

        marker.on("popupopen", () => {
          const btn = document.getElementById(`btn-detalhes-${mat.id}`);
          if (btn) {
            btn.onclick = () => {
              if (onMaterialClick) onMaterialClick(mat);
            };
          }
        });
      });

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 14);
      }
    } else {
      map.setView(centroPadrao, 12);
    }
  }, [materiais, onMaterialClick]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "450px",
        borderRadius: "14px",
        overflow: "hidden",
        boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
        border: "1px solid var(--border)",
        marginBottom: "30px"
      }}
    >
      <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />
      <div
        style={{
          position: "absolute",
          top: "10px",
          right: "10px",
          background: "rgba(255, 255, 255, 0.95)",
          padding: "6px 12px",
          borderRadius: "8px",
          fontSize: "12px",
          fontWeight: "bold",
          color: "var(--primary)",
          boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
          zIndex: 1000
        }}
      >
        🗺️ Mapa de João Pessoa - PB
      </div>
    </div>
  );
}

export default MapaMateriais;
