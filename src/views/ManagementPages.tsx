import { useEffect, useRef, useState } from "react";
import { BarChart3, CalendarCheck, Check, Download, FileBadge, Plus, QrCode, Upload, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Textarea, Title } from "../components/ui";
import { PageHeader } from "../components/PageHeader";
import { useApp } from "../contexts/AppContext";
import { activeEnrollments, certificateEligible, eventEnded, visibleEvents } from "../services/event-service";
import { downloadCertificate, downloadCsv } from "../services/download-service";
import type { ManagedEvent } from "../types/domain";

const tone = (status: string) => status === "Publicado" ? "green" : status === "Rechazado" ? "red" : status === "Pendiente de aprobación" ? "amber" : "neutral";
type Navigate = (screen: string, id?: number) => void;
export function DashboardPage({ navigate }: { navigate: Navigate }) {
  const { db, user } = useApp();
  const events = visibleEvents(db!, user!);
  const regs = activeEnrollments(db!).filter(r => events.some(e => e.id === r.eventId));
  const metrics = [
    { label: "Eventos", value: events.length, icon: CalendarCheck, note: user!.role === "organizador" ? "Creados por ti" : "En la plataforma" },
    { label: "Inscripciones", value: regs.length, icon: Users, note: "Registros activos" },
    { label: "Asistencias", value: regs.filter(r => r.attendance === "Asistió").length, icon: Check, note: "Validadas sin duplicados" },
    { label: "Certificados", value: regs.filter(r => certificateEligible(db!, r)).length, icon: FileBadge, note: "Requisitos cumplidos" },
  ];
  return <><PageHeader eyebrow={user!.role === "organizador" ? "Panel del organizador" : "Panel administrativo"} title={`Hola, ${user!.name.split(" ")[0]}`} description="La actividad de tus encuentros universitarios, en un solo lugar." action={user!.role === "organizador" ? <Button onClick={() => navigate("create-event")}><Plus size={18} />Crear evento</Button> : undefined} />
    <div className="stats">{metrics.map(m => <Card className="stat-card" key={m.label}><div className="stat-icon"><m.icon size={23} /></div><div><strong>{m.value}</strong><span>{m.label}</span><small>{m.note}</small></div></Card>)}</div>
    <div className="dashboard-grid"><Card className="p-5"><div className="section-head"><div><Title as="h2">Eventos recientes</Title><p>{events.filter(e => e.status === "Pendiente de aprobación").length} solicitudes pendientes de revisión</p></div><Button variant="ghost" onClick={() => navigate(user!.role === "organizador" ? "my-events" : "all-events")}>Ver todos</Button></div><ManagedTable events={events.slice().reverse().slice(0, 5)} /></Card>
      <Card className="next-action p-6"><div className="accent-icon">{user!.role === "organizador" ? <QrCode /> : <CalendarCheck />}</div><span className="eyebrow">Tu siguiente paso</span><Title as="h2">{user!.role === "organizador" ? "Validación de ingreso" : "Solicitudes por revisar"}</Title><p>{user!.role === "organizador" ? "Valida códigos individuales y registra la asistencia de tus eventos." : "Revisa las propuestas de los organizadores antes de publicarlas."}</p><Button onClick={() => navigate(user!.role === "organizador" ? "qr" : "approvals")}>{user!.role === "organizador" ? "Abrir validador" : "Revisar solicitudes"}</Button></Card></div>
  </>;
}
export function ManagedTable({ events, actions }: { events: ManagedEvent[]; actions?: (event: ManagedEvent) => React.ReactNode }) {
  return <div className="table-wrap"><table><thead><tr><th>Evento</th><th>Fecha</th><th>Inscritos</th><th>Estado</th>{actions && <th>Acciones</th>}</tr></thead><tbody>{events.map(e => <tr key={e.id}><td><strong>{e.name}</strong><span>{e.category} · {e.organizer}</span>{e.observations && <p className="text-sm">Observaciones: {e.observations}</p>}</td><td>{e.date}<span>{e.time}</span></td><td>{e.registered} / {e.capacity}</td><td><Badge tone={tone(e.status)}>{e.status}</Badge></td>{actions && <td><div className="flex flex-wrap gap-2">{actions(e)}</div></td>}</tr>)}</tbody></table>{events.length === 0 && <EmptyState title="No hay eventos" text="Los eventos aparecerán aquí cuando se creen." />}</div>;
}
export function ManagedEventsPage({ navigate }: { navigate: Navigate }) {
  const { db, user, run } = useApp();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Todos");
  const [remove, setRemove] = useState<ManagedEvent | null>(null);
  const events = visibleEvents(db!, user!).filter(e => e.name.toLowerCase().includes(query.toLowerCase()) && (status === "Todos" || status === e.status));
  return <><PageHeader eyebrow="Gestión" title={user!.role === "organizador" ? "Mis eventos" : "Todos los eventos"} description="Consulta publicaciones, solicitudes e historial. Las ediciones deben aprobarse de nuevo." action={user!.role === "organizador" && <Button onClick={() => navigate("create-event")}><Plus size={18} />Nuevo evento</Button>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-2"><Input label="Buscar evento" placeholder="Nombre del evento" value={query} onChange={e => setQuery(e.target.value)} /><Select label="Estado" value={status} onChange={e => setStatus(e.target.value)}>{["Todos", "Borrador", "Pendiente de aprobación", "Publicado", "Rechazado", "Finalizado"].map(s => <option key={s}>{s}</option>)}</Select></div>
    <Card><ManagedTable events={events} actions={e => <>{user!.role === "organizador" && <><span className="inline-flex min-w-[4.5rem] justify-center">{!eventEnded(e) && <Button variant="ghost" onClick={() => navigate("create-event", e.id)}>Editar</Button>}</span><Button variant="danger" onClick={() => setRemove(e)}>Eliminar</Button></>}<Button variant="secondary" onClick={() => navigate("enrollments", e.id)}>Inscritos</Button>{user!.role === "organizador" && e.status === "Publicado" && eventEnded(e) && <Button variant="ghost" onClick={() => run({ type: "finish", id: e.id }, "Evento finalizado.")}>Finalizar</Button>}</>} /></Card>
    {remove && <Modal title="Eliminar evento" onClose={() => setRemove(null)}><div className="review-content"><p>¿Eliminar “{remove.name}”? No se puede deshacer. Los eventos con historial de inscripciones se conservan.</p><div className="modal-actions"><Button variant="secondary" onClick={() => setRemove(null)}>Cancelar</Button><Button variant="danger" onClick={() => { if (run({ type: "deleteEvent", id: remove.id }, "Evento eliminado.")) setRemove(null); }}>Eliminar evento</Button></div></div></Modal>}
  </>;
}
export function ApprovalsPage() {
  const { db, run } = useApp();
  const [review, setReview] = useState<ManagedEvent | null>(null);
  const [notes, setNotes] = useState("");
  const events = db!.events.filter(e => e.status === "Pendiente de aprobación");
  return <><PageHeader eyebrow="Moderación" title="Aprobación de eventos" description="Revisa los detalles. Solo un administrador puede aprobar o rechazar una publicación." /><Card><ManagedTable events={events} actions={e => <Button variant="secondary" onClick={() => { setReview(e); setNotes(""); }}>Revisar solicitud</Button>} /></Card>
    {review && <Modal title="Revisar solicitud" onClose={() => setReview(null)}><div className="review-content"><Badge tone="amber">{review.status}</Badge><Title as="h2">{review.name}</Title><p>{review.description}</p><div className="review-grid"><strong>{review.date} · {review.time}</strong><strong>{review.venue}</strong><strong>{review.capacity} cupos</strong><strong>{review.category}</strong></div><p>{review.requirements} · Asistencia mínima: {review.minimumAttendance}%</p><Textarea label="Observaciones (obligatorias al rechazar)" rows={3} value={notes} onChange={e => setNotes(e.target.value)} /><div className="modal-actions"><Button variant="danger" onClick={() => { if (run({ type: "review", id: review.id, approve: false, observations: notes }, "Evento rechazado con observaciones.")) setReview(null); }}>Rechazar</Button><Button onClick={() => { if (run({ type: "review", id: review.id, approve: true, observations: notes }, "Evento aprobado y publicado.")) setReview(null); }}>Aprobar y publicar</Button></div></div></Modal>}
  </>;
}
type JsQrResult = { data: string };
type JsQrDecoder = (data: Uint8ClampedArray, width: number, height: number, options?: { inversionAttempts?: string }) => JsQrResult | null;
declare global { interface Window { jsQR?: JsQrDecoder } }

let jsQrLoader: Promise<JsQrDecoder> | null = null;
function loadJsQr(): Promise<JsQrDecoder> {
  if (typeof window !== "undefined" && window.jsQR) return Promise.resolve(window.jsQR);
  if (!jsQrLoader) {
    jsQrLoader = new Promise<JsQrDecoder>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
      script.async = true;
      script.onload = () => window.jsQR ? resolve(window.jsQR) : reject(new Error("No se pudo cargar el lector QR."));
      script.onerror = () => reject(new Error("No se pudo descargar el lector QR. Comprueba tu conexión a internet."));
      document.head.appendChild(script);
    }).catch(error => { jsQrLoader = null; throw error; });
  }
  return jsQrLoader!;
}

export function AttendancePage() {
  const { db, user, run } = useApp();
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState(100);
  const [result, setResult] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const stopCamera = () => {
    activeRef.current = false;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => {
    activeRef.current = false;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  const startCamera = async () => {
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Tu navegador no permite usar la cámara. Abre el sitio en Chrome para Android mediante HTTPS.");
      const decode = await loadJsQr();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("No se encontró el visor de cámara. Recarga la página e inténtalo de nuevo.");
      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      await video.play();
      setCameraActive(true);
      activeRef.current = true;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("No fue posible iniciar el lector de imagen.");
      const scan = () => {
        if (!activeRef.current || !videoRef.current) return;
        if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = context.getImageData(0, 0, canvas.width, canvas.height);
          const qr = decode(frame.data, frame.width, frame.height, { inversionAttempts: "attemptBoth" });
          if (qr?.data?.trim()) {
            setCode(qr.data.trim());
            setResult("Código QR leído. Verifica el porcentaje y pulsa «Validar y registrar asistencia».");
            stopCamera();
            return;
          }
        }
        frameRef.current = requestAnimationFrame(scan);
      };
      frameRef.current = requestAnimationFrame(scan);
    } catch (error) {
      stopCamera();
      const err = error as Error & { name?: string };
      setCameraError(err.name === "NotAllowedError"
        ? "Debes permitir el acceso a la cámara en Chrome para escanear el QR."
        : err.name === "NotFoundError"
          ? "No se encontró una cámara disponible en este dispositivo."
          : err.message || "No se pudo iniciar la cámara.");
    }
  };

  const scanImage = async (file?: File) => {
    if (!file) return;
    stopCamera();
    setCameraError("");
    setResult("");
    try {
      const decode = await loadJsQr();
      const imageUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) throw new Error("No fue posible leer la imagen.");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          context.drawImage(image, 0, 0);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          const qr = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
          if (qr?.data?.trim()) {
            setCode(qr.data.trim());
            setResult("QR detectado en la imagen. Verifica el porcentaje y pulsa «Validar y registrar asistencia».");
          } else {
            setCameraError("No se encontró un código QR legible en esa imagen. Intenta con otra foto más nítida.");
          }
        } catch (error) {
          setCameraError((error as Error).message || "No fue posible procesar la imagen.");
        } finally {
          URL.revokeObjectURL(imageUrl);
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(imageUrl);
        setCameraError("No se pudo abrir la imagen seleccionada.");
      };
      image.src = imageUrl;
    } catch (error) {
      setCameraError((error as Error).message || "No se pudo cargar el lector de QR.");
    }
  };

  return <><PageHeader eyebrow="Control de acceso" title="Validar código QR" description="Escanea con la cámara del celular, carga una imagen del QR o introduce el código manualmente." />
    <div className="qr-layout"><Card className="scanner">
      <div className="scanner-frame" style={{ width: "min(100%, 22rem)", height: "18rem", overflow: "hidden", background: "#101815" }}>
        <video ref={videoRef} playsInline muted autoPlay aria-label="Vista en vivo de la cámara trasera para escanear el código QR" style={{ display: cameraActive ? "block" : "none", position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        {!cameraActive && <div style={{ color: "white", display: "grid", placeItems: "center", gap: ".6rem", padding: "1rem" }}><QrCode size={76} /><span>La vista de la cámara aparecerá aquí</span></div>}
        {cameraActive && <div aria-hidden="true" style={{ position: "absolute", inset: "12%", zIndex: 2, pointerEvents: "none", border: "3px solid #22c55e", borderRadius: ".8rem", boxShadow: "0 0 0 999px rgba(0,0,0,.18)" }}><div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: "2px", background: "#ef4444" }} /></div>}
      </div>
      <Title as="h2">Registra la asistencia</Title>
      <p>Apunta la cámara trasera al código QR. También puedes cargar una foto o escribir el código.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {!cameraActive ? <Button type="button" onClick={startCamera}><QrCode size={18} />Abrir cámara</Button> : <Button type="button" variant="secondary" onClick={stopCamera}>Detener cámara</Button>}
        <label className="btn btn-secondary" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: ".5rem", cursor: "pointer" }}><Upload size={18} />Cargar imagen QR<input type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => { void scanImage(e.target.files?.[0]); e.currentTarget.value = ""; }} /></label>
      </div>
      <Button type="button" variant="ghost" onClick={() => { stopCamera(); setCode(""); setCameraError(""); setResult(""); }}>Limpiar</Button>
      {cameraError && <p className="text-sm" role="alert">{cameraError}</p>}
      <form className="grid gap-4 text-left" onSubmit={e => { e.preventDefault(); const reg = db!.registrations.find(r => r.code === code.trim()); if (run({ type: "attendance", code, percent }, "Asistencia registrada correctamente.")) { setResult(`${db!.users.find(u => u.id === reg?.userId)?.name || "Asistente"} · Asistencia: ${percent}%`); setCode(""); } else setResult("No se registró la asistencia. Consulta el mensaje de validación."); }}>
        <Input label="Contenido del QR" placeholder="EVT-…" value={code} onChange={e => setCode(e.target.value)} required />
        <Input label="Porcentaje de asistencia verificado" type="number" min={0} max={100} value={percent} onChange={e => setPercent(Number(e.target.value))} required />
        <Button type="submit" disabled={!code.trim()}>Validar y registrar asistencia</Button>
      </form>
    </Card>
      <Card className="validation-result"><span className="eyebrow">Resultado de validación</span><div className="result-empty"><QrCode size={38} /><Title as="h2">{result ? "Resultado" : "Esperando un código"}</Title><p role="status">{result || "El resultado aparecerá aquí. Cada inscripción admite una única asistencia."}</p><p>Gestionas {db!.events.filter(e => e.ownerId === user!.id).length} eventos.</p></div></Card></div>
  </>;
}
export function EnrollmentsPage({ eventId, certificatesOnly = false }: { eventId?: number; certificatesOnly?: boolean }) {
  const { db, user, notify } = useApp();
  const [query, setQuery] = useState("");
  const [eventFilter, setEventFilter] = useState(eventId ? String(eventId) : "");
  const [busy, setBusy] = useState("");
  const events = visibleEvents(db!, user!);
  const rows = db!.registrations.filter(r => events.some(e => e.id === r.eventId) && (!eventFilter || r.eventId === Number(eventFilter)) && (!certificatesOnly || certificateEligible(db!, r)) && (db!.users.find(u => u.id === r.userId)?.name.toLowerCase().includes(query.toLowerCase()) || r.code.toLowerCase().includes(query.toLowerCase())));
  const csv = () => downloadCsv("EventUdeA-inscripciones.csv", [["Evento", "Asistente", "Correo", "Código", "Inscripción", "Asistencia", "Porcentaje", "Certificado"], ...rows.map(r => { const u = db!.users.find(u => u.id === r.userId)!; return [db!.events.find(e => e.id === r.eventId)!.name, u.name, u.email, r.code, r.cancelled ? "Cancelada" : "Activa", r.attendance, r.attendancePercent, certificateEligible(db!, r) ? "Sí" : "No"]; })]);
  return <><PageHeader eyebrow="Participación" title={certificatesOnly ? "Certificados emitibles" : "Gestión de inscritos"} description="Consulta participantes, códigos individuales y asistencia. Los registros cancelados se conservan para trazabilidad." action={<Button variant="secondary" onClick={csv}><Download size={17} />Exportar CSV</Button>} />
    <div className="grid gap-3 sm:grid-cols-2 mb-5"><Input label="Buscar asistente o código" value={query} onChange={e => setQuery(e.target.value)} /><Select label="Evento" value={eventFilter} onChange={e => setEventFilter(e.target.value)}><option value="">Todos mis eventos</option>{events.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></div>
    <Card><div className="table-wrap"><table><thead><tr><th>Asistente</th><th>Evento y código QR</th><th>Estado</th><th>Asistencia</th><th>Certificado</th></tr></thead><tbody>{rows.map(r => { const u = db!.users.find(u => u.id === r.userId)!; return <tr key={r.id}><td><strong>{u.name}</strong><span>{u.email}</span></td><td><strong>{db!.events.find(e => e.id === r.eventId)?.name}</strong><span className="break-all">{r.code}</span><Button variant="ghost" onClick={async () => { try { await navigator.clipboard.writeText(r.code); notify("Código copiado."); } catch { notify("Selecciona el código para copiarlo manualmente."); } }}>Copiar código</Button></td><td><Badge tone={r.cancelled ? "red" : "green"}>{r.cancelled ? "Cancelada" : "Activa"}</Badge></td><td>{r.attendance} · {r.attendancePercent}%{r.attendedAt && <span>{new Date(r.attendedAt).toLocaleString("es-CO")}</span>}</td><td>{certificateEligible(db!, r) ? <Button variant="secondary" loading={busy === r.id} onClick={async () => { setBusy(r.id); try { await downloadCertificate(db!, r); } catch (e) { notify((e as Error).message); } finally { setBusy(""); } }}>Descargar PDF</Button> : "No disponible"}</td></tr>; })}</tbody></table>{!rows.length && <EmptyState icon={<Users />} title="Sin registros" text="No hay inscripciones que coincidan con estos filtros." />}</div></Card>
  </>;
}
export function ReportsPage() {
  const { db, user } = useApp();
  const [period, setPeriod] = useState("all");
  const allEvents = visibleEvents(db!, user!);
  const events = allEvents.filter(e => period === "all" || (period === "past" ? eventEnded(e) : !eventEnded(e)));
  const stats = events.map(e => {
    const regs = activeEnrollments(db!, e.id);
    return { event: e, registered: regs.length, attended: regs.filter(r => r.attendance === "Asistió").length, certificates: regs.filter(r => certificateEligible(db!, r)).length };
  });
  const totalRegistrations = stats.reduce((sum, s) => sum + s.registered, 0);
  const totalAttendance = stats.reduce((sum, s) => sum + s.attended, 0);
  const published = events.filter(e => e.status === "Publicado").length;
  const statusColors: Record<string, string> = {
    "Publicado": "#168052",
    "Pendiente de aprobación": "#d69b28",
    "Rechazado": "#cf5555",
    "Borrador": "#8a9690",
    "Finalizado": "#3978a8",
  };
  const statusOrder = ["Publicado", "Pendiente de aprobación", "Rechazado", "Borrador", "Finalizado"];
  const distribution = statusOrder.map(status => ({ status, count: events.filter(e => e.status === status).length, color: statusColors[status] })).filter(item => item.count > 0);
  let offset = 0;
  const segments = distribution.map(item => {
    const start = offset;
    offset += events.length ? item.count / events.length * 100 : 0;
    return `${item.color} ${start}% ${offset}%`;
  });
  const donutStyle = { background: segments.length ? `conic-gradient(${segments.join(", ")})` : "var(--line)" };
  return <><PageHeader eyebrow="Analítica" title="Reportes de participación" description="Indicadores generales y distribución de eventos según los registros disponibles." action={<Button variant="secondary" onClick={() => downloadCsv("EventUdeA-reporte.csv", [["Evento", "Estado", "Inscritos", "Asistencias", "Certificados"], ...stats.map(s => [s.event.name, s.event.status, s.registered, s.attended, s.certificates])])}><Download size={17} />Exportar CSV</Button>} />
    <div className="report-kpis">
      <Card className="report-kpi"><span>Total de eventos</span><strong>{events.length}</strong><small>En el periodo seleccionado</small></Card>
      <Card className="report-kpi"><span>Eventos publicados</span><strong>{published}</strong><small>Disponibles para la comunidad</small></Card>
      <Card className="report-kpi"><span>Inscripciones activas</span><strong>{totalRegistrations}</strong><small>Sin cancelaciones</small></Card>
      <Card className="report-kpi"><span>Asistencias registradas</span><strong>{totalAttendance}</strong><small>Participaciones verificadas</small></Card>
    </div>
    <Card className="chart-card report-chart">
      <div className="section-head"><div><Title as="h2">Eventos por estado</Title><p>Distribución de los eventos visibles para tu perfil.</p></div><Select label="Periodo" value={period} onChange={e => setPeriod(e.target.value)}><option value="all">Todos</option><option value="upcoming">Próximos</option><option value="past">Finalizados y anteriores</option></Select></div>
      {events.length ? <div className="report-donut-layout">
        <div className="report-donut" style={donutStyle} role="img" aria-label={distribution.map(item => `${item.status}: ${item.count}`).join(", ")}>
          <div><strong>{events.length}</strong><span>eventos</span></div>
        </div>
        <div className="report-legend">{distribution.map(item => <div key={item.status}><span><i style={{ background: item.color }} />{item.status}</span><strong>{item.count}</strong></div>)}</div>
      </div> : <EmptyState icon={<BarChart3 />} title="Sin eventos en este periodo" text="No hay datos para mostrar con el filtro seleccionado." />}
    </Card>
  </>;
}mport { useEffect, useRef, useState } from "react";
import { BarChart3, CalendarCheck, Check, Download, FileBadge, Plus, QrCode, Upload, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Textarea, Title } from "../components/ui";
import { PageHeader } from "../components/PageHeader";
import { useApp } from "../contexts/AppContext";
import { activeEnrollments, certificateEligible, eventEnded, visibleEvents } from "../services/event-service";
import { downloadCertificate, downloadCsv } from "../services/download-service";
import type { ManagedEvent } from "../types/domain";

const tone = (status: string) => status === "Publicado" ? "green" : status === "Rechazado" ? "red" : status === "Pendiente de aprobación" ? "amber" : "neutral";
type Navigate = (screen: string, id?: number) => void;
export function DashboardPage({ navigate }: { navigate: Navigate }) {
  const { db, user } = useApp();
  const events = visibleEvents(db!, user!);
  const regs = activeEnrollments(db!).filter(r => events.some(e => e.id === r.eventId));
  const metrics = [
    { label: "Eventos", value: events.length, icon: CalendarCheck, note: user!.role === "organizador" ? "Creados por ti" : "En la plataforma" },
    { label: "Inscripciones", value: regs.length, icon: Users, note: "Registros activos" },
    { label: "Asistencias", value: regs.filter(r => r.attendance === "Asistió").length, icon: Check, note: "Validadas sin duplicados" },
    { label: "Certificados", value: regs.filter(r => certificateEligible(db!, r)).length, icon: FileBadge, note: "Requisitos cumplidos" },
  ];
  return <><PageHeader eyebrow={user!.role === "organizador" ? "Panel del organizador" : "Panel administrativo"} title={`Hola, ${user!.name.split(" ")[0]}`} description="La actividad de tus encuentros universitarios, en un solo lugar." action={user!.role === "organizador" ? <Button onClick={() => navigate("create-event")}><Plus size={18} />Crear evento</Button> : undefined} />
    <div className="stats">{metrics.map(m => <Card className="stat-card" key={m.label}><div className="stat-icon"><m.icon size={23} /></div><div><strong>{m.value}</strong><span>{m.label}</span><small>{m.note}</small></div></Card>)}</div>
    <div className="dashboard-grid"><Card className="p-5"><div className="section-head"><div><Title as="h2">Eventos recientes</Title><p>{events.filter(e => e.status === "Pendiente de aprobación").length} solicitudes pendientes de revisión</p></div><Button variant="ghost" onClick={() => navigate(user!.role === "organizador" ? "my-events" : "all-events")}>Ver todos</Button></div><ManagedTable events={events.slice().reverse().slice(0, 5)} /></Card>
      <Card className="next-action p-6"><div className="accent-icon">{user!.role === "organizador" ? <QrCode /> : <CalendarCheck />}</div><span className="eyebrow">Tu siguiente paso</span><Title as="h2">{user!.role === "organizador" ? "Validación de ingreso" : "Solicitudes por revisar"}</Title><p>{user!.role === "organizador" ? "Valida códigos individuales y registra la asistencia de tus eventos." : "Revisa las propuestas de los organizadores antes de publicarlas."}</p><Button onClick={() => navigate(user!.role === "organizador" ? "qr" : "approvals")}>{user!.role === "organizador" ? "Abrir validador" : "Revisar solicitudes"}</Button></Card></div>
  </>;
}
export function ManagedTable({ events, actions }: { events: ManagedEvent[]; actions?: (event: ManagedEvent) => React.ReactNode }) {
  return <div className="table-wrap"><table><thead><tr><th>Evento</th><th>Fecha</th><th>Inscritos</th><th>Estado</th>{actions && <th>Acciones</th>}</tr></thead><tbody>{events.map(e => <tr key={e.id}><td><strong>{e.name}</strong><span>{e.category} · {e.organizer}</span>{e.observations && <p className="text-sm">Observaciones: {e.observations}</p>}</td><td>{e.date}<span>{e.time}</span></td><td>{e.registered} / {e.capacity}</td><td><Badge tone={tone(e.status)}>{e.status}</Badge></td>{actions && <td><div className="flex flex-wrap gap-2">{actions(e)}</div></td>}</tr>)}</tbody></table>{events.length === 0 && <EmptyState title="No hay eventos" text="Los eventos aparecerán aquí cuando se creen." />}</div>;
}
export function ManagedEventsPage({ navigate }: { navigate: Navigate }) {
  const { db, user, run } = useApp();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Todos");
  const [remove, setRemove] = useState<ManagedEvent | null>(null);
  const events = visibleEvents(db!, user!).filter(e => e.name.toLowerCase().includes(query.toLowerCase()) && (status === "Todos" || status === e.status));
  return <><PageHeader eyebrow="Gestión" title={user!.role === "organizador" ? "Mis eventos" : "Todos los eventos"} description="Consulta publicaciones, solicitudes e historial. Las ediciones deben aprobarse de nuevo." action={user!.role === "organizador" && <Button onClick={() => navigate("create-event")}><Plus size={18} />Nuevo evento</Button>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-2"><Input label="Buscar evento" placeholder="Nombre del evento" value={query} onChange={e => setQuery(e.target.value)} /><Select label="Estado" value={status} onChange={e => setStatus(e.target.value)}>{["Todos", "Borrador", "Pendiente de aprobación", "Publicado", "Rechazado", "Finalizado"].map(s => <option key={s}>{s}</option>)}</Select></div>
    <Card><ManagedTable events={events} actions={e => <>{user!.role === "organizador" && <><span className="inline-flex min-w-[4.5rem] justify-center">{!eventEnded(e) && <Button variant="ghost" onClick={() => navigate("create-event", e.id)}>Editar</Button>}</span><Button variant="danger" onClick={() => setRemove(e)}>Eliminar</Button></>}<Button variant="secondary" onClick={() => navigate("enrollments", e.id)}>Inscritos</Button>{user!.role === "organizador" && e.status === "Publicado" && eventEnded(e) && <Button variant="ghost" onClick={() => run({ type: "finish", id: e.id }, "Evento finalizado.")}>Finalizar</Button>}</>} /></Card>
    {remove && <Modal title="Eliminar evento" onClose={() => setRemove(null)}><div className="review-content"><p>¿Eliminar “{remove.name}”? No se puede deshacer. Los eventos con historial de inscripciones se conservan.</p><div className="modal-actions"><Button variant="secondary" onClick={() => setRemove(null)}>Cancelar</Button><Button variant="danger" onClick={() => { if (run({ type: "deleteEvent", id: remove.id }, "Evento eliminado.")) setRemove(null); }}>Eliminar evento</Button></div></div></Modal>}
  </>;
}
export function ApprovalsPage() {
  const { db, run } = useApp();
  const [review, setReview] = useState<ManagedEvent | null>(null);
  const [notes, setNotes] = useState("");
  const events = db!.events.filter(e => e.status === "Pendiente de aprobación");
  return <><PageHeader eyebrow="Moderación" title="Aprobación de eventos" description="Revisa los detalles. Solo un administrador puede aprobar o rechazar una publicación." /><Card><ManagedTable events={events} actions={e => <Button variant="secondary" onClick={() => { setReview(e); setNotes(""); }}>Revisar solicitud</Button>} /></Card>
    {review && <Modal title="Revisar solicitud" onClose={() => setReview(null)}><div className="review-content"><Badge tone="amber">{review.status}</Badge><Title as="h2">{review.name}</Title><p>{review.description}</p><div className="review-grid"><strong>{review.date} · {review.time}</strong><strong>{review.venue}</strong><strong>{review.capacity} cupos</strong><strong>{review.category}</strong></div><p>{review.requirements} · Asistencia mínima: {review.minimumAttendance}%</p><Textarea label="Observaciones (obligatorias al rechazar)" rows={3} value={notes} onChange={e => setNotes(e.target.value)} /><div className="modal-actions"><Button variant="danger" onClick={() => { if (run({ type: "review", id: review.id, approve: false, observations: notes }, "Evento rechazado con observaciones.")) setReview(null); }}>Rechazar</Button><Button onClick={() => { if (run({ type: "review", id: review.id, approve: true, observations: notes }, "Evento aprobado y publicado.")) setReview(null); }}>Aprobar y publicar</Button></div></div></Modal>}
  </>;
}
type JsQrResult = { data: string };
type JsQrDecoder = (data: Uint8ClampedArray, width: number, height: number, options?: { inversionAttempts?: string }) => JsQrResult | null;
declare global { interface Window { jsQR?: JsQrDecoder } }

let jsQrLoader: Promise<JsQrDecoder> | null = null;
function loadJsQr(): Promise<JsQrDecoder> {
  if (typeof window !== "undefined" && window.jsQR) return Promise.resolve(window.jsQR);
  if (!jsQrLoader) {
    jsQrLoader = new Promise<JsQrDecoder>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
      script.async = true;
      script.onload = () => window.jsQR ? resolve(window.jsQR) : reject(new Error("No se pudo cargar el lector QR."));
      script.onerror = () => reject(new Error("No se pudo descargar el lector QR. Comprueba tu conexión a internet."));
      document.head.appendChild(script);
    }).catch(error => { jsQrLoader = null; throw error; });
  }
  return jsQrLoader!;
}

export function AttendancePage() {
  const { db, user, run } = useApp();
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState(100);
  const [result, setResult] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const stopCamera = () => {
    activeRef.current = false;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => {
    activeRef.current = false;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  const startCamera = async () => {
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Tu navegador no permite usar la cámara. Abre el sitio en Chrome para Android mediante HTTPS.");
      const decode = await loadJsQr();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("No se encontró el visor de cámara. Recarga la página e inténtalo de nuevo.");
      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      await video.play();
      setCameraActive(true);
      activeRef.current = true;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("No fue posible iniciar el lector de imagen.");
      const scan = () => {
        if (!activeRef.current || !videoRef.current) return;
        if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = context.getImageData(0, 0, canvas.width, canvas.height);
          const qr = decode(frame.data, frame.width, frame.height, { inversionAttempts: "attemptBoth" });
          if (qr?.data?.trim()) {
            setCode(qr.data.trim());
            setResult("Código QR leído. Verifica el porcentaje y pulsa «Validar y registrar asistencia».");
            stopCamera();
            return;
          }
        }
        frameRef.current = requestAnimationFrame(scan);
      };
      frameRef.current = requestAnimationFrame(scan);
    } catch (error) {
      stopCamera();
      const err = error as Error & { name?: string };
      setCameraError(err.name === "NotAllowedError"
        ? "Debes permitir el acceso a la cámara en Chrome para escanear el QR."
        : err.name === "NotFoundError"
          ? "No se encontró una cámara disponible en este dispositivo."
          : err.message || "No se pudo iniciar la cámara.");
    }
  };

  const scanImage = async (file?: File) => {
    if (!file) return;
    stopCamera();
    setCameraError("");
    setResult("");
    try {
      const decode = await loadJsQr();
      const imageUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) throw new Error("No fue posible leer la imagen.");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          context.drawImage(image, 0, 0);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          const qr = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
          if (qr?.data?.trim()) {
            setCode(qr.data.trim());
            setResult("QR detectado en la imagen. Verifica el porcentaje y pulsa «Validar y registrar asistencia».");
          } else {
            setCameraError("No se encontró un código QR legible en esa imagen. Intenta con otra foto más nítida.");
          }
        } catch (error) {
          setCameraError((error as Error).message || "No fue posible procesar la imagen.");
        } finally {
          URL.revokeObjectURL(imageUrl);
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(imageUrl);
        setCameraError("No se pudo abrir la imagen seleccionada.");
      };
      image.src = imageUrl;
    } catch (error) {
      setCameraError((error as Error).message || "No se pudo cargar el lector de QR.");
    }
  };

  return <><PageHeader eyebrow="Control de acceso" title="Validar código QR" description="Escanea con la cámara del celular, carga una imagen del QR o introduce el código manualmente." />
    <div className="qr-layout"><Card className="scanner">
      <div className="scanner-frame" style={{ width: "min(100%, 22rem)", height: "18rem", overflow: "hidden", background: "#101815" }}>
        <video ref={videoRef} playsInline muted autoPlay aria-label="Vista en vivo de la cámara trasera para escanear el código QR" style={{ display: cameraActive ? "block" : "none", position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        {!cameraActive && <div style={{ color: "white", display: "grid", placeItems: "center", gap: ".6rem", padding: "1rem" }}><QrCode size={76} /><span>La vista de la cámara aparecerá aquí</span></div>}
        {cameraActive && <div aria-hidden="true" style={{ position: "absolute", inset: "12%", zIndex: 2, pointerEvents: "none", border: "3px solid #22c55e", borderRadius: ".8rem", boxShadow: "0 0 0 999px rgba(0,0,0,.18)" }}><div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: "2px", background: "#ef4444" }} /></div>}
      </div>
      <Title as="h2">Registra la asistencia</Title>
      <p>Apunta la cámara trasera al código QR. También puedes cargar una foto o escribir el código.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {!cameraActive ? <Button type="button" onClick={startCamera}><QrCode size={18} />Abrir cámara</Button> : <Button type="button" variant="secondary" onClick={stopCamera}>Detener cámara</Button>}
        <label className="btn btn-secondary" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: ".5rem", cursor: "pointer" }}><Upload size={18} />Cargar imagen QR<input type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => { void scanImage(e.target.files?.[0]); e.currentTarget.value = ""; }} /></label>
      </div>
      <Button type="button" variant="ghost" onClick={() => { stopCamera(); setCode(""); setCameraError(""); setResult(""); }}>Limpiar</Button>
      {cameraError && <p className="text-sm" role="alert">{cameraError}</p>}
      <form className="grid gap-4 text-left" onSubmit={e => { e.preventDefault(); const reg = db!.registrations.find(r => r.code === code.trim()); if (run({ type: "attendance", code, percent }, "Asistencia registrada correctamente.")) { setResult(`${db!.users.find(u => u.id === reg?.userId)?.name || "Asistente"} · Asistencia: ${percent}%`); setCode(""); } else setResult("No se registró la asistencia. Consulta el mensaje de validación."); }}>
        <Input label="Contenido del QR" placeholder="EVT-…" value={code} onChange={e => setCode(e.target.value)} required />
        <Input label="Porcentaje de asistencia verificado" type="number" min={0} max={100} value={percent} onChange={e => setPercent(Number(e.target.value))} required />
        <Button type="submit" disabled={!code.trim()}>Validar y registrar asistencia</Button>
      </form>
    </Card>
      <Card className="validation-result"><span className="eyebrow">Resultado de validación</span><div className="result-empty"><QrCode size={38} /><Title as="h2">{result ? "Resultado" : "Esperando un código"}</Title><p role="status">{result || "El resultado aparecerá aquí. Cada inscripción admite una única asistencia."}</p><p>Gestionas {db!.events.filter(e => e.ownerId === user!.id).length} eventos.</p></div></Card></div>
  </>;
}
export function EnrollmentsPage({ eventId, certificatesOnly = false }: { eventId?: number; certificatesOnly?: boolean }) {
  const { db, user, notify } = useApp();
  const [query, setQuery] = useState("");
  const [eventFilter, setEventFilter] = useState(eventId ? String(eventId) : "");
  const [busy, setBusy] = useState("");
  const events = visibleEvents(db!, user!);
  const rows = db!.registrations.filter(r => events.some(e => e.id === r.eventId) && (!eventFilter || r.eventId === Number(eventFilter)) && (!certificatesOnly || certificateEligible(db!, r)) && (db!.users.find(u => u.id === r.userId)?.name.toLowerCase().includes(query.toLowerCase()) || r.code.toLowerCase().includes(query.toLowerCase())));
  const csv = () => downloadCsv("EventUdeA-inscripciones.csv", [["Evento", "Asistente", "Correo", "Código", "Inscripción", "Asistencia", "Porcentaje", "Certificado"], ...rows.map(r => { const u = db!.users.find(u => u.id === r.userId)!; return [db!.events.find(e => e.id === r.eventId)!.name, u.name, u.email, r.code, r.cancelled ? "Cancelada" : "Activa", r.attendance, r.attendancePercent, certificateEligible(db!, r) ? "Sí" : "No"]; })]);
  return <><PageHeader eyebrow="Participación" title={certificatesOnly ? "Certificados emitibles" : "Gestión de inscritos"} description="Consulta participantes, códigos individuales y asistencia. Los registros cancelados se conservan para trazabilidad." action={<Button variant="secondary" onClick={csv}><Download size={17} />Exportar CSV</Button>} />
    <div className="grid gap-3 sm:grid-cols-2 mb-5"><Input label="Buscar asistente o código" value={query} onChange={e => setQuery(e.target.value)} /><Select label="Evento" value={eventFilter} onChange={e => setEventFilter(e.target.value)}><option value="">Todos mis eventos</option>{events.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></div>
    <Card><div className="table-wrap"><table><thead><tr><th>Asistente</th><th>Evento y código QR</th><th>Estado</th><th>Asistencia</th><th>Certificado</th></tr></thead><tbody>{rows.map(r => { const u = db!.users.find(u => u.id === r.userId)!; return <tr key={r.id}><td><strong>{u.name}</strong><span>{u.email}</span></td><td><strong>{db!.events.find(e => e.id === r.eventId)?.name}</strong><span className="break-all">{r.code}</span><Button variant="ghost" onClick={async () => { try { await navigator.clipboard.writeText(r.code); notify("Código copiado."); } catch { notify("Selecciona el código para copiarlo manualmente."); } }}>Copiar código</Button></td><td><Badge tone={r.cancelled ? "red" : "green"}>{r.cancelled ? "Cancelada" : "Activa"}</Badge></td><td>{r.attendance} · {r.attendancePercent}%{r.attendedAt && <span>{new Date(r.attendedAt).toLocaleString("es-CO")}</span>}</td><td>{certificateEligible(db!, r) ? <Button variant="secondary" loading={busy === r.id} onClick={async () => { setBusy(r.id); try { await downloadCertificate(db!, r); } catch (e) { notify((e as Error).message); } finally { setBusy(""); } }}>Descargar PDF</Button> : "No disponible"}</td></tr>; })}</tbody></table>{!rows.length && <EmptyState icon={<Users />} title="Sin registros" text="No hay inscripciones que coincidan con estos filtros." />}</div></Card>
  </>;
}
export function ReportsPage() {
  const { db, user } = useApp();
  const [period, setPeriod] = useState("all");
  const events = visibleEvents(db!, user!).filter(e => period === "all" || (period === "past" ? eventEnded(e) : !eventEnded(e)));
  const stats = events.map(e => {
    const regs = activeEnrollments(db!, e.id);
    return { event: e, registered: regs.length, attended: regs.filter(r => r.attendance === "Asistió").length, certificates: regs.filter(r => certificateEligible(db!, r)).length };
  });
  return <><PageHeader eyebrow="Analítica" title="Reportes de participación" description="Inscripciones, asistencias y certificados calculados a partir de los registros reales." action={<Button variant="secondary" onClick={() => downloadCsv("EventUdeA-reporte.csv", [["Evento", "Estado", "Inscritos", "Asistencias", "Certificados"], ...stats.map(s => [s.event.name, s.event.status, s.registered, s.attended, s.certificates])])}><Download size={17} />Exportar CSV</Button>} />
    <Card className="chart-card"><div className="section-head"><div><Title as="h2">Participación por evento</Title><p>{stats.reduce((sum, s) => sum + s.registered, 0)} inscripciones · {stats.reduce((sum, s) => sum + s.attended, 0)} asistencias · {stats.reduce((sum, s) => sum + s.certificates, 0)} certificados</p></div><Select label="Periodo" value={period} onChange={e => setPeriod(e.target.value)}><option value="all">Todos los eventos</option><option value="upcoming">Próximos</option><option value="past">Finalizados</option></Select></div>
      <div className="bar-chart">{stats.map(s => <div className="bar-row" key={s.event.id}><span>{s.event.name}</span><div><i style={{ width: `${s.registered / Math.max(1, ...stats.map(s => s.registered)) * 100}%` }} /><b style={{ width: `${s.attended / Math.max(1, ...stats.map(s => s.registered)) * 100}%` }} /></div><strong aria-label={`${s.registered} inscritos, ${s.attended} asistentes`}>{s.registered} / {s.attended}</strong></div>)}</div><div className="chart-legend"><span><i />Inscritos</span><span><b />Asistentes</span></div>{!stats.length && <EmptyState icon={<BarChart3 />} title="Sin eventos en este periodo" text="Prueba otro filtro." />}</Card>
  </>;
}
