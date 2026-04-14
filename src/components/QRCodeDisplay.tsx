import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, ArrowLeft, RefreshCw, User, Calendar, Phone, FileText, AlertTriangle, HeartPulse, Droplets } from "lucide-react";
import { PatientData } from "./PatientForm";
import { toast } from "sonner";

interface Props {
  patientData: PatientData;
  onBack: () => void;
  onNewPatient: () => void;
}

export function QRCodeDisplay({ patientData, onBack, onNewPatient }: Props) {
  const [qrUrl, setQrUrl] = useState("");

  useEffect(() => {
    QRCode.toDataURL(JSON.stringify(patientData), {
      width: 280, margin: 2,
      color: { dark: "#1e40af", light: "#ffffff" },
    }).then(setQrUrl).catch(console.error);
  }, [patientData]);

  const download = () => {
    if (!qrUrl) return;
    const a = document.createElement("a");
    a.download = `healthport-${patientData.medicalId}.png`;
    a.href = qrUrl;
    a.click();
    toast.success("QR Code downloaded!");
  };

  const InfoRow = ({ icon: Icon, label, value, color = "text-blue-600 dark:text-blue-400" }: any) => (
    <div className="flex items-start gap-3 py-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
      <div className={`mt-0.5 ${color}`}><Icon size={15} /></div>
      <div>
        <p className="text-xs text-slate-400 uppercase tracking-wide mb-0.5">{label}</p>
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{value}</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6 flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500">
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">QR Code Generated</h2>
          <p className="text-sm text-slate-500">Ready to print or share</p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        {/* QR Code */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-6 flex flex-col items-center gap-5">
          <div className="p-4 rounded-2xl bg-white border-2 border-blue-100 dark:border-blue-900 shadow-inner">
            {qrUrl ? (
              <img src={qrUrl} alt="Patient QR Code" className="w-52 h-52 object-contain" />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center text-slate-300">
                <RefreshCw size={32} className="animate-spin" />
              </div>
            )}
          </div>

          <div className="text-center">
            <p className="font-semibold text-slate-800 dark:text-slate-100">{patientData.name}</p>
            <p className="text-sm text-slate-400 font-mono">ID: {patientData.medicalId}</p>
          </div>

          <div className="flex flex-col gap-2 w-full">
            <button onClick={download} className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors flex items-center justify-center gap-2">
              <Download size={15} /> Download QR Code
            </button>
            <button onClick={onNewPatient} className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2">
              <RefreshCw size={14} /> New Patient
            </button>
          </div>
        </div>

        {/* Summary */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-6">
          <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-2">Patient Summary</h3>

          <InfoRow icon={User} label="Full Name" value={patientData.name} />
          <InfoRow icon={Calendar} label="Date of Birth" value={new Date(patientData.dateOfBirth).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })} />
          <InfoRow icon={FileText} label="Medical ID" value={patientData.medicalId} />
          <InfoRow icon={Phone} label="Emergency Contact" value={patientData.emergencyContact} />

          {(patientData.gender || patientData.bloodGroup || patientData.weight || patientData.height) && (
            <div className="grid grid-cols-2 gap-2 my-3">
              {patientData.gender && <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-2.5 text-center"><p className="text-xs text-slate-400">Gender</p><p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{patientData.gender}</p></div>}
              {patientData.bloodGroup && <div className="rounded-xl bg-red-50 dark:bg-red-900/20 p-2.5 text-center"><p className="text-xs text-slate-400">Blood</p><p className="text-sm font-semibold text-red-600 dark:text-red-400">{patientData.bloodGroup}</p></div>}
              {patientData.weight && <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-2.5 text-center"><p className="text-xs text-slate-400">Weight</p><p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{patientData.weight} kg</p></div>}
              {patientData.height && <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-2.5 text-center"><p className="text-xs text-slate-400">Height</p><p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{patientData.height} cm</p></div>}
            </div>
          )}

          {patientData.allergies.length > 0 && (
            <div className="mt-3 p-3 rounded-xl bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800">
              <div className="flex items-center gap-1.5 text-orange-600 dark:text-orange-400 mb-2 text-xs font-semibold uppercase tracking-wide">
                <AlertTriangle size={12} /> Allergies
              </div>
              <div className="flex flex-wrap gap-1.5">
                {patientData.allergies.map((a, i) => (
                  <span key={i} className="px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 text-xs">{a}</span>
                ))}
              </div>
            </div>
          )}

          {patientData.conditions.length > 0 && (
            <div className="mt-3 p-3 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
              <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 mb-2 text-xs font-semibold uppercase tracking-wide">
                <HeartPulse size={12} /> Conditions
              </div>
              <div className="flex flex-wrap gap-1.5">
                {patientData.conditions.map((c, i) => (
                  <span key={i} className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs">{c}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
