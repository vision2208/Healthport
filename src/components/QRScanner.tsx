import { useEffect, useRef, useState } from "react";
import QrScanner from "qr-scanner";
import { ArrowLeft, Camera, Upload, AlertCircle, ScanLine } from "lucide-react";
import { PatientData } from "./PatientForm";
import { toast } from "sonner";

interface Props {
  onScanResult: (data: PatientData) => void;
  onClose: () => void;
}

export function QRScanner({ onScanResult, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"starting" | "scanning" | "error">("starting");
  const [errorMsg, setErrorMsg] = useState("");

  const parse = (raw: string): PatientData | null => {
    try {
      const d = JSON.parse(raw);
      if (d.name && d.medicalId) return d as PatientData;
      return null;
    } catch { return null; }
  };

  useEffect(() => {
    if (!videoRef.current) return;
    const scanner = new QrScanner(
      videoRef.current,
      (result) => {
        const data = parse(result.data);
        if (data) { scanner.stop(); onScanResult(data); }
        else { toast.error("Invalid patient QR code"); }
      },
      { highlightScanRegion: true, highlightCodeOutline: true, preferredCamera: "environment" }
    );
    scannerRef.current = scanner;

    QrScanner.hasCamera().then(has => {
      if (!has) { setStatus("error"); setErrorMsg("No camera found on this device."); return; }
      scanner.start()
        .then(() => setStatus("scanning"))
        .catch(() => { setStatus("error"); setErrorMsg("Camera access denied. Please allow camera permissions."); });
    });

    return () => { scanner.stop(); scanner.destroy(); };
  }, [onScanResult]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
      const data = parse(result.data);
      if (data) onScanResult(data);
      else toast.error("Invalid patient QR code format");
    } catch {
      toast.error("Could not read QR code from image. Try a clearer photo.");
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="max-w-xl mx-auto">
      <div className="mb-6 flex items-center gap-3">
        <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Scan QR Code</h2>
          <p className="text-sm text-slate-500">Point camera at patient QR code</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        {status === "error" ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-900/20 flex items-center justify-center mx-auto">
              <AlertCircle className="text-red-500" size={28} />
            </div>
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-100 mb-1">Camera unavailable</p>
              <p className="text-sm text-slate-500">{errorMsg}</p>
            </div>
            <button onClick={() => fileInputRef.current?.click()}
              className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors flex items-center gap-2 mx-auto">
              <Upload size={15} /> Upload QR Image Instead
            </button>
          </div>
        ) : (
          <>
            <div className="relative bg-black aspect-[4/3]">
              <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
              {status === "starting" && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                  <div className="text-center text-white">
                    <Camera size={32} className="mx-auto mb-2 opacity-70" />
                    <p className="text-sm">Starting camera...</p>
                  </div>
                </div>
              )}
              {status === "scanning" && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-48 h-48 border-2 border-blue-400 rounded-2xl opacity-70">
                    <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-blue-400 rounded-tl-xl" />
                    <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-blue-400 rounded-tr-xl" />
                    <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-blue-400 rounded-bl-xl" />
                    <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-blue-400 rounded-br-xl" />
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <ScanLine size={15} className="text-blue-500" />
                {status === "scanning" ? "Scanning for QR code..." : "Initializing..."}
              </div>
              <button onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors font-medium">
                <Upload size={14} /> Upload image
              </button>
            </div>
          </>
        )}
      </div>

      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
    </div>
  );
}
