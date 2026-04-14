import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const cors = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type' };

serve(async (req) => {
  if (req.method==='OPTIONS') return new Response('ok',{headers:cors});
  try {
    const { email, type, title, date, hospital, notes, dosage, frequency, instructions } = await req.json();
    const RESEND_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_KEY) return new Response(JSON.stringify({ok:true,note:'No RESEND_API_KEY set'}),{headers:{...cors,'Content-Type':'application/json'}});

    const isAppt = type==='appointment';
    const subject = isAppt ? `📅 Appointment Reminder: ${title}` : `💊 Medication Reminder: ${title}`;
    const html = isAppt ? `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;background:#f8fafc;padding:32px;border-radius:16px">
        <div style="background:linear-gradient(135deg,#0ea5e9,#6366f1);padding:20px 24px;border-radius:14px;margin-bottom:20px">
          <h1 style="color:white;margin:0;font-size:20px">📅 Appointment Reminder</h1>
        </div>
        <div style="background:white;border-radius:12px;padding:20px;border:1px solid #e2e8f0">
          <table style="width:100%;border-collapse:collapse">
            <tr><td style="padding:8px 0;color:#64748b;font-size:13px;width:100px">Doctor</td><td style="font-weight:700;color:#0f172a;font-size:13px">${title}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;font-size:13px">Date & Time</td><td style="font-weight:700;color:#0f172a;font-size:13px">${date}</td></tr>
            ${hospital?`<tr><td style="padding:8px 0;color:#64748b;font-size:13px">Location</td><td style="font-weight:700;color:#0f172a;font-size:13px">${hospital}</td></tr>`:''}
            ${notes?`<tr><td style="padding:8px 0;color:#64748b;font-size:13px">Reason</td><td style="color:#0f172a;font-size:13px">${notes}</td></tr>`:''}
          </table>
        </div>
        <p style="color:#94a3b8;font-size:11px;text-align:center;margin-top:16px">HealthPort Patient Portal</p>
      </div>` : `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;background:#f8fafc;padding:32px;border-radius:16px">
        <div style="background:linear-gradient(135deg,#10b981,#059669);padding:20px 24px;border-radius:14px;margin-bottom:20px">
          <h1 style="color:white;margin:0;font-size:20px">💊 Medication Reminder</h1>
        </div>
        <div style="background:white;border-radius:12px;padding:20px;border:1px solid #e2e8f0">
          <table style="width:100%;border-collapse:collapse">
            <tr><td style="padding:8px 0;color:#64748b;font-size:13px;width:120px">Medication</td><td style="font-weight:700;color:#0f172a;font-size:15px">${title}</td></tr>
            ${dosage?`<tr><td style="padding:8px 0;color:#64748b;font-size:13px">Dosage</td><td style="font-weight:700;color:#0f172a;font-size:13px">${dosage}</td></tr>`:''}
            ${frequency?`<tr><td style="padding:8px 0;color:#64748b;font-size:13px">Frequency</td><td style="font-weight:700;color:#0f172a;font-size:13px">${frequency}</td></tr>`:''}
            ${instructions?`<tr><td style="padding:8px 0;color:#64748b;font-size:13px">Instructions</td><td style="color:#0f172a;font-size:13px">${instructions}</td></tr>`:''}
          </table>
        </div>
        <p style="color:#94a3b8;font-size:11px;text-align:center;margin-top:16px">HealthPort Patient Portal</p>
      </div>`;

    await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{'Authorization':`Bearer ${RESEND_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({ from:'HealthPort <reminders@healthport.app>', to:[email], subject, html })
    });

    return new Response(JSON.stringify({ok:true}),{headers:{...cors,'Content-Type':'application/json'}});
  } catch(err:any) {
    return new Response(JSON.stringify({error:err.message}),{status:500,headers:cors});
  }
});
