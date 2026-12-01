"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ImagePlus, QrCode, ScanLine, Trash2 } from "lucide-react";
import { Button, Card, Input, Title } from "./ui";
import { PageHeader } from "./PageHeader";
import { useApp } from "../contexts/AppContext";

type JsQrResult = { data: string };
type JsQrDecoder = (data: Uint8ClampedArray, width: number, height: number, options?: { inversionAttempts?: string }) => JsQrResult | null;
declare global { interface Window { jsQR?: JsQrDecoder } }

let jsQrLoader: Promise<JsQrDecoder> | null = null;
function loadJsQr(): Promise<JsQrDecoder> {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  if (!jsQrLoader) {
    jsQrLoader = new Promise<JsQrDecoder>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
      script.async = true;
      script.onload = () => window.jsQR ? resolve(window.jsQR) : reject(new Error("No se pudo cargar el lector QR."));
      script.onerror = () => reject(new Error("No se pudo descargar el lector QR. Comprueba tu conexión."));
      document.head.appendChild(script);
    }).catch(error => { jsQrLoader = null; throw error; });
  }
  return jsQrLoader;
}

function decodeCanvas(canvas: HTMLCanvasElement, decode: JsQrDecoder): string | null {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const attempts: HTMLCanvasElement[] = [canvas];
  if (canvas.width < 1400 && canvas.height < 1400) {
    const enlarged = document.createElement("canvas");
    enlarged.width = canvas.width * 2;
    enlarged.height = canvas.height * 2;
    enlarged.getContext("2d")?.drawImage(canvas, 0, 0, enlarged.width, enlarged.height);
    attempts.push(enlarged);
  }
  for (const source of attempts) {
    const ctx = source.getContext("2d", { willReadFrequently: true });
    if (!ctx) continue;
    const pixels = ctx.getImageData(0, 0, source.width, source.height);
    const result = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
    if (result?.data?.trim()) return result.data.trim();
  }
  return null;
}

export default function QrAttendanceScanner() {
  const { db, user, run } = useApp();
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState(100);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [frozenFrame, setFrozenFrame] = useState("");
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
    setError("");
    setMessage("");
    setFrozenFrame("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Abre EventUdeA en Chrome para Android mediante HTTPS para usar la cámara.");
      const decode = await loadJsQr();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("No se encontró la vista previa de la cámara.");
      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      await video.play();
      activeRef.current = true;
      setCameraActive(true);
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("No fue posible iniciar el lector QR.");
      const scan = () => {
        if (!activeRef.current || !videoRef.current) return;
        if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          const found = decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
          if (found?.data?.trim()) {
            setCode(found.data.trim());
            setFrozenFrame(canvas.toDataURL("image/jpeg", 0.88));
            setMessage("¡Código QR leído correctamente! El contenido ya está en el campo de abajo. Revisa el porcentaje y pulsa «Validar y registrar asistencia».");
            stopCamera();
            return;
          }
        }
        frameRef.current = requestAnimationFrame(scan);
      };
      frameRef.current = requestAnimationFrame(scan);
    } catch (cause) {
      stopCamera();
      const issue = cause as Error & { name?: string };
      setError(issue.name === "NotAllowedError"
        ? "No se concedió permiso para usar la cámara. Revisa los permisos del navegador."
        : issue.name === "NotFoundError"
          ? "No se encontró una cámara disponible en este dispositivo."
          : issue.message || "No se pudo iniciar la cámara.");
    }
  };

  const scanImage = async (file?: File) => {
    if (!file) return;
    stopCamera();
    setError("");
    setMessage("");
    setFrozenFrame("");
    try {
      const decode = await loadJsQr();
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) throw new Error("No fue posible procesar la imagen.");
          context.drawImage(image, 0, 0);
          const found = decodeCanvas(canvas, decode);
          if (found) {
            setCode(found);
            setFrozenFrame(url);
            setMessage("¡Código QR encontrado en la imagen! El contenido ya está en el campo de abajo. Revisa el porcentaje y pulsa «Validar y registrar asistencia».");
          } else {
            setError("No encontramos un QR legible. Prueba con una foto más nítida, sin reflejos y con el código completo dentro de la imagen.");
            URL.revokeObjectURL(url);
          }
        } catch (cause) {
          setError((cause as Error).message || "No fue posible procesar la imagen.");
          URL.revokeObjectURL(url);
        }
      };
      image.onerror = () => {
        setError("No se pudo abrir la imagen seleccionada.");
        URL.revokeObjectURL(url);
      };
      image.src = url;
    } catch (cause) {
      setError((cause as Error).message || "No se pudo cargar el lector QR.");
    }
  };

  const clearCode = () => {
    stopCamera();
    setCode("");
    setError("");
    setMessage("");
    if (frozenFrame.startsWith("blob:")) URL.revokeObjectURL(frozenFrame);
    setFrozenFrame("");
  };

  const submitAttendance = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const registration = db!.registrations.find(item => item.code === code.trim());
    if (run({ type: "attendance", code: code.trim(), percent }, "Asistencia registrada correctamente.")) {
      setMessage(`Asistencia enviada para validación · ${percent}%`);
      setCode("");
    } else {
      setMessage("No se pudo enviar el registro. Revisa el mensaje de validación.");
    }
  };

  return <>
    <PageHeader eyebrow="Control de acceso" title="Validar código QR" description="Escanea con la cámara del celular, selecciona una imagen de tu galería o introduce el código manualmente." />
    <div className="qr-layout">
      <Card className="scanner">
        <div className="scanner-frame" style={{ position: "relative", width: "min(100%, 22rem)", height: "18rem", overflow: "hidden", background: "#101815" }}>
          {frozenFrame && !cameraActive && <img src={frozenFrame} alt="Vista del código QR detectado" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} />}
          <video ref={videoRef} playsInline muted autoPlay aria-label="Vista en vivo de la cámara trasera" style={{ display: cameraActive ? "block" : "none", position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          {!cameraActive && !frozenFrame && <div style={{ color: "white", display: "grid", placeItems: "center", gap: ".6rem", padding: "1rem", height: "100%" }}><QrCode size={76} /><span>La vista de la cámara aparecerá aquí</span></div>}
          {cameraActive && <div aria-hidden="true" style={{ position: "absolute", inset: "12%", zIndex: 2, pointerEvents: "none", border: "3px solid #22c55e", borderRadius: ".8rem", boxShadow: "0 0 0 999px rgba(0,0,0,.18)" }}><div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: "2px", background: "#ef4444" }} /></div>}
        </div>
        <Title as="h2">Registra la asistencia</Title>
        <p>Centra el código dentro del marco. También puedes seleccionar una foto o escribir el código.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {!cameraActive ? <Button onClick={startCamera}><ScanLine size={18} />Abrir cámara</Button> : <Button variant="secondary" onClick={stopCamera}>Detener cámara</Button>}
          <label className="btn btn-secondary" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: ".5rem", cursor: "pointer" }}><ImagePlus size={18} />Seleccionar imagen<input type="file" accept="image/*" style={{ display: "none" }} onChange={event => { void scanImage(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label>
        </div>
        <Button variant="ghost" onClick={clearCode}><Trash2 size={17} />Borrar código</Button>
        {message && <div role="status" aria-live="polite" style={{ margin: "1rem 0", padding: "1rem", borderRadius: ".75rem", background: "#e8f5ed", border: "1px solid #9bc9ad", color: "#14533d", fontWeight: 600, textAlign: "center" }}><CheckCircle2 size={20} style={{ display: "inline", marginRight: ".45rem" }} />{message}</div>}
        {error && <p role="alert" style={{ color: "#a23b3b", margin: "1rem 0" }}>{error}</p>}
        <form className="grid gap-4 text-left" onSubmit={submitAttendance}>
          <Input label="Contenido del QR" placeholder="EVT-…" value={code} onChange={event => { setCode(event.target.value); setMessage(""); }} required />
          <Input label="Porcentaje de asistencia verificado" type="number" min={0} max={100} value={percent} onChange={event => setPercent(Number(event.target.value))} required />
          <Button type="submit" disabled={!code.trim()}>Validar y registrar asistencia</Button>
        </form>
      </Card>
      <Card className="validation-result"><span className="eyebrow">Resultado de validación</span><div className="result-empty"><QrCode size={38} /><Title as="h2">{message ? "Resultado" : "Esperando un código"}</Title><p role="status">{message || "El resultado aparecerá aquí. Cada inscripción admite una única asistencia."}</p><p>Gestionas {db!.events.filter(item => item.ownerId === user!.id).length} eventos.</p></div></Card>
    </div>
  </>;
}
