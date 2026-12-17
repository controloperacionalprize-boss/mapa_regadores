import JSZip from "jszip";
import { getMultiSessionPoints } from "./api";
import type { Dispositivo, Session } from "./api";

function escapeXml(value: string) {
  return value.replace(/[<>&'\"]/g, (char) => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '\"': "&quot;",
  })[char]!);
}

function safeFileName(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "rutas";
}

export async function generateKmzReport(
  sessions: Session[],
  deviceMap: Record<string, Dispositivo>,
  areaName: string | null,
) {
  const pointsBySession = await getMultiSessionPoints(sessions.map((session) => session.id));
  const placemarks = sessions.flatMap((session) => {
    const points = (pointsBySession[session.id] || []).slice().sort(
      (a, b) => new Date(a.grabado_en).getTime() - new Date(b.grabado_en).getTime(),
    );
    if (points.length < 2) return [];
    const deviceName = session.usuario
      ? deviceMap[session.usuario]?.nombre || session.dispositivo || session.usuario
      : session.dispositivo || "Dispositivo sin nombre";
    const coordinates = points.map((point) => `${point.lng},${point.lat},0`).join(" ");
    const date = new Date(session.iniciado_en).toLocaleString("es-PE");
    return [`<Placemark><name>${escapeXml(deviceName)}</name><description>${escapeXml(`Fecha: ${date}${session.fundo ? ` | Fundo: ${session.fundo}` : ""}`)}</description><Style><LineStyle><color>ff00a5ff</color><width>4</width></LineStyle></Style><LineString><tessellate>1</tessellate><coordinates>${coordinates}</coordinates></LineString></Placemark>`];
  });

  if (placemarks.length === 0) throw new Error("No hay recorridos con suficientes puntos GPS para exportar.");
  const kml = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escapeXml(areaName || "Todas las áreas")}</name>${placemarks.join("")}</Document></kml>`;
  const zip = new JSZip();
  zip.file("doc.kml", kml);
  const blob = await zip.generateAsync({ type: "blob", mimeType: "application/vnd.google-earth.kmz" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeFileName(areaName || "todas-las-areas")}-recorridos.kmz`;
  link.click();
  URL.revokeObjectURL(url);
}
