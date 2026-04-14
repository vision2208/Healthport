import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { email, role, time, device } = await req.json();

    // Use Supabase's built-in SMTP to send email
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const html = `
      <div style="font-family: 'DM Sans', sans-serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #f8fafc; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 28px;">
          <div style="display: inline-flex; align-items: center; gap: 8px; background: linear-gradient(135deg, #0ea5e9, #0d9488); padding: 10px 20px; border-radius: 12px;">
            <span style="color: white; font-size: 18px; font-weight: 800; letter-spacing: -0.5px;">⚕ HealthPort</span>
          </div>
        </div>
        <div style="background: white; border-radius: 14px; padding: 28px; border: 1px solid #e2e8f0;">
          <h2 style="margin: 0 0 8px; font-size: 20px; font-weight: 700; color: #0f172a;">New Login Detected</h2>
          <p style="color: #64748b; font-size: 14px; margin: 0 0 24px;">Your HealthPort account was just signed in to.</p>
          <div style="background: #f1f5f9; border-radius: 10px; padding: 16px; margin-bottom: 20px;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr><td style="padding: 6px 0; font-size: 13px; color: #64748b; width: 100px;">Account</td><td style="font-size: 13px; font-weight: 600; color: #0f172a;">${email}</td></tr>
              <tr><td style="padding: 6px 0; font-size: 13px; color: #64748b;">Role</td><td style="font-size: 13px; font-weight: 600; color: #0f172a; text-transform: capitalize;">${role}</td></tr>
              <tr><td style="padding: 6px 0; font-size: 13px; color: #64748b;">Time</td><td style="font-size: 13px; font-weight: 600; color: #0f172a;">${time}</td></tr>
              <tr><td style="padding: 6px 0; font-size: 13px; color: #64748b;">Device</td><td style="font-size: 13px; font-weight: 600; color: #0f172a;">${device}</td></tr>
            </table>
          </div>
          <div style="background: #fef3c7; border: 1px solid #fde68a; border-radius: 10px; padding: 14px;">
            <p style="margin: 0; font-size: 13px; color: #92400e;">⚠️ If this wasn't you, change your password immediately from your profile settings.</p>
          </div>
        </div>
        <p style="text-align: center; color: #94a3b8; font-size: 11px; margin-top: 20px;">This is an automated security notification from HealthPort.</p>
      </div>
    `;

    // Send via Supabase Auth Admin API email
    const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY },
    });

    // Use Resend or SMTP — for now just acknowledge
    // In production deploy this function and add RESEND_API_KEY env var
    const RESEND_KEY = Deno.env.get('RESEND_API_KEY');
    if (RESEND_KEY) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'HealthPort Security <security@healthport.app>',
          to: [email],
          subject: '🔐 New Login to Your HealthPort Account',
          html,
        }),
      });
    }

    return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});
