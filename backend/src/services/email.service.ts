import nodemailer, { Transporter } from 'nodemailer';
import { config } from '../config/env';

export interface EmailSendResult {
  sent: boolean;
  messageId?: string;
  error?: string;
}

export interface AdminActivationEmailParams {
  to: string;
  adminName: string;
  companyName: string;
  activationUrl: string;
  expiresInHours: number;
  planName?: string;
  isTrial?: boolean;
  trialDays?: number;
}

export interface PasswordResetEmailParams {
  to: string;
  firstName: string;
  resetUrl: string;
}

export interface VerificationEmailParams {
  to: string;
  firstName: string;
  verificationUrl: string;
}

const escapeHtml = (value: string): string => {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

let cachedTransporter: Transporter | null = null;
let cachedTransporterKey = '';

const getTransporter = (): Transporter => {
  const key = `${config.SMTP_HOST}:${config.SMTP_PORT}:${config.SMTP_SECURE}:${config.SMTP_USER}:${config.SMTP_PASS}`;
  if (!cachedTransporter || cachedTransporterKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      auth: {
        user: config.SMTP_USER,
        pass: config.SMTP_PASS,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    cachedTransporterKey = key;
  }
  return cachedTransporter;
};

export const isSmtpConfigured = (): boolean => {
  const host = config.SMTP_HOST.trim();
  if (!host || host.includes('@')) {
    return false;
  }
  return Boolean(
    host &&
      config.SMTP_PORT &&
      config.SMTP_USER.trim() &&
      config.SMTP_PASS.trim() &&
      config.EMAIL_FROM.trim()
  );
};

const renderBaseLayout = (title: string, bodyHtml: string): string => {
  const safeAppName = escapeHtml(config.APP_NAME);
  const safeSupport = escapeHtml(config.SUPPORT_EMAIL);

  return `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0f172a;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#1e293b;border-radius:16px;border:1px solid #334155;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;background:linear-gradient(135deg,#312e81 0%,#0f172a 100%);border-bottom:1px solid #334155;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width:42px;height:42px;border-radius:10px;background:linear-gradient(135deg,#6366f1 0%,#06b6d4 100%);text-align:center;vertical-align:middle;font-weight:800;font-size:20px;color:#ffffff;">
                    O
                  </td>
                  <td style="padding-left:12px;">
                    <div style="font-size:20px;font-weight:800;letter-spacing:0.06em;color:#ffffff;">${safeAppName}</div>
                    <div style="font-size:12px;color:#94a3b8;">Piattaforma Gestionale SaaS Aziendale</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#0f172a;border-top:1px solid #334155;font-size:12px;line-height:1.6;color:#94a3b8;">
              <div>Hai bisogno di assistenza? Contatta il nostro supporto: <a href="mailto:${safeSupport}" style="color:#818cf8;text-decoration:none;">${safeSupport}</a></div>
              <div style="margin-top:6px;color:#64748b;">Questa è una comunicazione automatica di sicurezza inviata da ${safeAppName}. Non condividere questo link con terzi.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

export const emailService = {
  async sendMail(options: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<EmailSendResult> {
    if (!isSmtpConfigured()) {
      const errorMsg = config.SMTP_HOST.includes('@')
        ? 'Configurazione SMTP non valida: SMTP_HOST deve essere il server SMTP (es. smtp.gmail.com), non un indirizzo email.'
        : 'Configurazione SMTP incompleta: imposta SMTP_HOST, SMTP_USER, SMTP_PASS e EMAIL_FROM nel file backend/.env.';
      console.error(`[SMTP] ${errorMsg}`);
      return {
        sent: false,
        error: errorMsg,
      };
    }

    try {
      const transporter = getTransporter();
      const fromAddress = config.EMAIL_FROM.includes('<')
        ? config.EMAIL_FROM
        : `"${config.APP_NAME}" <${config.EMAIL_FROM}>`;
      const info = await transporter.sendMail({
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      return {
        sent: true,
        messageId: info.messageId,
      };
    } catch (err: any) {
      const errorMsg = err?.message || 'Errore sconosciuto durante l\'invio dell\'email SMTP.';
      console.error(`[SMTP] Invio email fallito verso ${options.to}:`, errorMsg);
      return {
        sent: false,
        error: errorMsg,
      };
    }
  },

  async verifyConnection(): Promise<{ ok: boolean; error?: string }> {
    if (!isSmtpConfigured()) {
      return {
        ok: false,
        error: config.SMTP_HOST.includes('@')
          ? 'SMTP_HOST non valido (contiene @): inserisci il server SMTP, es. smtp.gmail.com.'
          : 'SMTP_HOST, SMTP_USER, SMTP_PASS o EMAIL_FROM non configurati in backend/.env.',
      };
    }
    try {
      await getTransporter().verify();
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Verifica SMTP fallita.' };
    }
  },

  buildAdminActivationEmail(params: AdminActivationEmailParams): {
    subject: string;
    html: string;
    text: string;
  } {
    const safeAdmin = escapeHtml(params.adminName);
    const safeCompany = escapeHtml(params.companyName);
    const safeUrl = escapeHtml(params.activationUrl);
    const safePlan = escapeHtml(params.planName || 'Starter');

    const trialLine = params.isTrial
      ? `La tua azienda parte con una prova gratuita di <strong>${params.trialDays || config.TRIAL_DURATION_DAYS} giorni</strong> sul piano <strong>${safePlan}</strong>.`
      : `Il tuo ambiente aziendale è attivo sul piano <strong>${safePlan}</strong>.`;

    const subject = `Attiva il tuo account ${config.APP_NAME} per ${params.companyName}`;

    const bodyHtml = `
      <h1 style="margin:0 0 12px 0;font-size:22px;color:#ffffff;">Benvenuto in ${escapeHtml(config.APP_NAME)}, ${safeAdmin}!</h1>
      <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
        È stato creato lo spazio aziendale per <strong>${safeCompany}</strong> e sei stato designato come <strong>Amministratore</strong>.
      </p>
      <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#cbd5e1;">
        ${trialLine} Per proteggere il tuo account non inviamo password via email: clicca sul pulsante qui sotto per attivare il tuo profilo e impostare personalmente la tua password di accesso.
      </p>

      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
        <tr>
          <td style="border-radius:10px;background:linear-gradient(135deg,#6366f1 0%,#4f46e5 100%);">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">
              Attiva Account e Imposta Password
            </a>
          </td>
        </tr>
      </table>

      <div style="padding:14px 16px;background-color:#0f172a;border:1px solid #334155;border-radius:10px;margin-bottom:20px;font-size:13px;line-height:1.6;color:#cbd5e1;">
        <strong style="color:#fbbf24;">Scadenza del link:</strong> questo collegamento è personale, monouso e scade tra <strong>${params.expiresInHours} ore</strong>. Se scade, chiedi al team ${escapeHtml(config.APP_NAME)} un nuovo invio.
      </div>

      <p style="margin:0 0 8px 0;font-size:12px;color:#94a3b8;">
        Se il pulsante non funziona, copia e incolla questo indirizzo nel browser:
      </p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#818cf8;">
        <a href="${safeUrl}" style="color:#818cf8;text-decoration:underline;">${safeUrl}</a>
      </p>
    `;

    const html = renderBaseLayout(subject, bodyHtml);
    const text = [
      `Benvenuto in ${config.APP_NAME}, ${params.adminName}!`,
      '',
      `È stato creato lo spazio aziendale per "${params.companyName}" e sei stato impostato come Amministratore.`,
      `Per completare l'attivazione e impostare la tua password personale, apri il seguente link:`,
      params.activationUrl,
      '',
      `Questo link è monouso e scade tra ${params.expiresInHours} ore.`,
      `Supporto: ${config.SUPPORT_EMAIL}`,
    ].join('\n');

    return { subject, html, text };
  },

  async sendAdminActivationEmail(params: AdminActivationEmailParams): Promise<EmailSendResult> {
    const content = this.buildAdminActivationEmail(params);
    return this.sendMail({
      to: params.to,
      ...content,
    });
  },

  async sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<EmailSendResult> {
    const safeName = escapeHtml(params.firstName);
    const safeUrl = escapeHtml(params.resetUrl);
    const subject = `Reimposta la tua password ${config.APP_NAME}`;

    const bodyHtml = `
      <h1 style="margin:0 0 12px 0;font-size:22px;color:#ffffff;">Recupero Password</h1>
      <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
        Ciao ${safeName}, abbiamo ricevuto una richiesta per reimpostare la password del tuo account ${escapeHtml(config.APP_NAME)}.
      </p>
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
        <tr>
          <td style="border-radius:10px;background:linear-gradient(135deg,#6366f1 0%,#4f46e5 100%);">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">
              Reimposta Password
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:0;font-size:13px;color:#94a3b8;">
        Il link è valido per 1 ora. Se non hai richiesto tu questa operazione, puoi ignorare questa email.
      </p>
    `;

    return this.sendMail({
      to: params.to,
      subject,
      html: renderBaseLayout(subject, bodyHtml),
      text: `Ciao ${params.firstName},\n\nReimposta la tua password qui: ${params.resetUrl}\n\nIl link scade tra 1 ora.`,
    });
  },

  buildVerificationEmail(params: VerificationEmailParams): {
    subject: string;
    html: string;
    text: string;
  } {
    const safeName = escapeHtml(params.firstName || 'Utente');
    const safeUrl = escapeHtml(params.verificationUrl);
    const subject = 'Conferma il tuo indirizzo email — OMNIVIA';

    const bodyHtml = `
      <h1 style="margin:0 0 14px 0;font-size:22px;color:#ffffff;">Ciao ${safeName},</h1>
      <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
        è stato creato un account OMNIVIA utilizzando questo indirizzo email.
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#cbd5e1;">
        Se sei stato tu a richiedere la registrazione, conferma il tuo indirizzo cliccando sul pulsante qui sotto.
      </p>

      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
        <tr>
          <td style="border-radius:10px;background:linear-gradient(135deg,#6366f1 0%,#06b6d4 100%);">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-size:14px;font-weight:700;letter-spacing:0.03em;color:#ffffff;text-decoration:none;border-radius:10px;">
              CONFERMA IL MIO INDIRIZZO EMAIL
            </a>
          </td>
        </tr>
      </table>

      <div style="padding:14px 16px;background-color:#0f172a;border:1px solid #334155;border-radius:10px;margin-bottom:20px;font-size:13px;line-height:1.6;color:#cbd5e1;">
        Il collegamento è personale, temporaneo e utilizzabile una sola volta.
      </div>

      <p style="margin:0 0 14px 0;font-size:13px;line-height:1.6;color:#94a3b8;">
        Se non sei stato tu a richiedere la registrazione, puoi ignorare questo messaggio.
      </p>
      <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Grazie,<br />
        <strong>Il team OMNIVIA</strong>
      </p>

      <p style="margin:0 0 6px 0;font-size:12px;color:#94a3b8;">
        Se il pulsante non funziona, copia e incolla questo collegamento nel browser:
      </p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#818cf8;">
        <a href="${safeUrl}" style="color:#818cf8;text-decoration:underline;">${safeUrl}</a>
      </p>
    `;

    const text = [
      `Ciao ${params.firstName || 'Utente'},`,
      '',
      'è stato creato un account OMNIVIA utilizzando questo indirizzo email.',
      '',
      'Se sei stato tu a richiedere la registrazione, conferma il tuo indirizzo cliccando sul pulsante qui sotto.',
      '',
      `CONFERMA IL MIO INDIRIZZO EMAIL: ${params.verificationUrl}`,
      '',
      'Il collegamento è personale, temporaneo e utilizzabile una sola volta.',
      '',
      'Se non sei stato tu a richiedere la registrazione, puoi ignorare questo messaggio.',
      '',
      'Grazie,',
      'Il team OMNIVIA',
    ].join('\n');

    return { subject, html: renderBaseLayout(subject, bodyHtml), text };
  },

  async sendVerificationEmail(params: VerificationEmailParams): Promise<EmailSendResult> {
    const content = this.buildVerificationEmail(params);
    return this.sendMail({
      to: params.to,
      ...content,
    });
  },
};
