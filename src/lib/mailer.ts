import nodemailer, { type Transporter } from 'nodemailer';

let cachedTransporter: Transporter | null = null;
let cachedTransportKey = '';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig() {
  const host = process.env['SMTP_HOST']?.trim() ?? '';
  const port = Number(process.env['SMTP_PORT'] || 587);
  const secureEnv = process.env['SMTP_SECURE']?.trim().toLowerCase();
  const secure = secureEnv === 'true' || secureEnv === '1' || port === 465;
  const user = process.env['SMTP_USER']?.trim() ?? '';
  const pass = process.env['SMTP_PASS'] ?? '';
  const from = process.env['SMTP_FROM']?.trim() || (user ? `DeedFlow <${user}>` : '');
  return { host, port, secure, user, pass, from };
}

export function isSmtpConfigured(): boolean {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass && cfg.from && Number.isFinite(cfg.port) && cfg.port > 0);
}

export function getInviteExpiryHours(): number {
  const raw = Number(process.env['INVITE_EXPIRY_HOURS'] || 24);
  if (!Number.isFinite(raw)) return 24;
  return Math.min(168, Math.max(1, Math.round(raw)));
}

function getTransporter(): { transporter: Transporter; from: string } {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass || !cfg.from) {
    throw new Error('SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM.');
  }
  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.from}`;
  if (!cachedTransporter || cachedTransportKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    cachedTransportKey = key;
  }
  return { transporter: cachedTransporter, from: cfg.from };
}

export async function sendInviteEmail(params: {
  to: string;
  recipientName: string;
  roleTitles: string[];
  inviterName: string;
  inviteUrl: string;
  expiresAt: Date;
}): Promise<{ sent: true; messageId: string } | { sent: false; error: string }> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      error: 'Email not sent: SMTP is not configured yet (set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).',
    };
  }

  let safeUrl: URL;
  try {
    safeUrl = new URL(params.inviteUrl);
  } catch {
    return { sent: false, error: 'Email not sent: invalid invite URL configuration.' };
  }
  if (safeUrl.protocol !== 'https:' && safeUrl.protocol !== 'http:') {
    return { sent: false, error: 'Email not sent: invite URL must use http or https.' };
  }

  const expiryHours = getInviteExpiryHours();
  const formattedExpiry = params.expiresAt.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
  const rolesText = params.roleTitles.join(', ') || 'Team Member';
  const safeName = escapeHtml(params.recipientName);
  const safeInviter = escapeHtml(params.inviterName);
  const safeRoles = escapeHtml(rolesText);
  const safeHref = escapeHtml(safeUrl.toString());
  const safeExpiry = escapeHtml(`${formattedExpiry} IST`);

  const text = [
    `Hello ${params.recipientName},`,
    '',
    `${params.inviterName} has invited you to join DeedFlow with the role: ${rolesText}.`,
    '',
    'Use this secure, single-use link to activate your account and sign in:',
    safeUrl.toString(),
    '',
    `For your security, this link expires in ${expiryHours} hour${expiryHours === 1 ? '' : 's'} (${formattedExpiry} IST) and can only be used once.`,
    'If you were not expecting this invitation, you can safely ignore this email.',
    '',
    '— DeedFlow',
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="padding:20px 28px;background:#1E3A5F;color:#FFFFFF;font-size:18px;font-weight:700;letter-spacing:-0.01em;">
                DeedFlow
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 12px;font-size:15px;font-weight:600;color:#0F172A;">Hello ${safeName},</p>
                <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#475569;">
                  <strong>${safeInviter}</strong> has invited you to join <strong>DeedFlow</strong> with the following role${params.roleTitles.length === 1 ? '' : 's'}: <strong>${safeRoles}</strong>.
                </p>
                <p style="margin:0 0 22px;font-size:13px;line-height:1.6;color:#475569;">
                  Click the button below to finish setting up your login and access your workspace.
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                  <tr>
                    <td style="background:#1E3A5F;border-radius:6px;">
                      <a href="${safeHref}" style="display:inline-block;padding:11px 22px;font-size:13px;font-weight:600;color:#FFFFFF;text-decoration:none;">
                        Accept Invite &amp; Sign In
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px;font-size:11px;line-height:1.5;color:#64748B;">
                  Or copy and paste this link into your browser:
                </p>
                <p style="margin:0 0 20px;font-size:11px;line-height:1.5;color:#1E3A5F;word-break:break-all;">
                  <a href="${safeHref}" style="color:#1E3A5F;">${safeHref}</a>
                </p>
                <div style="border-top:1px solid #E2E8F0;padding-top:14px;font-size:11px;line-height:1.6;color:#64748B;">
                  <strong>Security notice:</strong> This link can only be used <strong>once</strong> and expires in <strong>${expiryHours} hour${expiryHours === 1 ? '' : 's'}</strong> (${safeExpiry}). If you did not expect this invitation, you can safely ignore this email.
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  try {
    const { transporter, from } = getTransporter();
    const info = await transporter.sendMail({
      from,
      to: params.to,
      subject: 'Your DeedFlow Invitation — Set Up Your Login',
      text,
      html,
    });
    return { sent: true, messageId: String(info.messageId ?? '') };
  } catch (err: any) {
    console.error('SMTP invite email failed:', err?.code ?? err?.name ?? 'ERROR');
    return {
      sent: false,
      error: `Email delivery failed (${err?.code || err?.responseCode || 'SMTP_ERROR'}). Please verify your SMTP settings.`,
    };
  }
}
