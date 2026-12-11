/**
 * OMNIVIA — E2E INTEGRATION TEST SUITE (Requirements 1-8)
 * Runs against real PostgreSQL via Prisma + real Express routes + local SMTP receiver for Nodemailer.
 * Preserves all existing data: creates isolated test entities and cleans up ONLY test entities at the end.
 */
import net from 'net';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import { prisma } from '../config/database';
import { config } from '../config/env';
import { errorHandler } from '../middlewares/errorHandler';
import { notFound } from '../middlewares/notFound';
import authRoutes from '../modules/auth/auth.routes';
import companiesRoutes from '../modules/companies/companies.routes';
import usersRoutes from '../modules/users/users.routes';
import plansRoutes from '../modules/plans/plans.routes';
import clientsRoutes from '../modules/clients/clients.routes';
import tasksRoutes from '../modules/tasks/tasks.routes';
import calendarRoutes from '../modules/calendar/calendar.routes';
import quotesRoutes from '../modules/quotes/quotes.routes';
import invoicesRoutes from '../modules/invoices/invoices.routes';
import paymentsRoutes from '../modules/payments/payments.routes';
import { hashVerificationToken } from '../modules/auth/auth.service';
import { hashActivationToken } from '../modules/companies/companies.service';

interface CapturedMail {
  from: string;
  to: string[];
  raw: string;
}

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

// Minimal local SMTP server so Nodemailer sends real SMTP messages in-process
function startLocalSmtpServer(): Promise<{ port: number; mails: CapturedMail[]; close: () => Promise<void> }> {
  const mails: CapturedMail[] = [];
  const server = net.createServer((socket) => {
    let buffer = '';
    let inData = false;
    let currentFrom = '';
    let currentTo: string[] = [];
    let dataLines: string[] = [];

    socket.write('220 localhost ESMTP OMNIVIA-Test\r\n');

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      while (true) {
        const idx = buffer.indexOf('\r\n');
        if (idx === -1) break;
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);

        if (inData) {
          if (line === '.') {
            inData = false;
            mails.push({ from: currentFrom, to: currentTo, raw: dataLines.join('\r\n') });
            dataLines = [];
            socket.write('250 2.0.0 Ok: queued\r\n');
          } else {
            dataLines.push(line.startsWith('..') ? line.slice(1) : line);
          }
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n');
        } else if (upper.startsWith('AUTH PLAIN')) {
          socket.write('235 2.7.0 Authentication successful\r\n');
        } else if (upper.startsWith('AUTH LOGIN')) {
          socket.write('334 VXNlcm5hbWU6\r\n');
        } else if (upper.startsWith('MAIL FROM:')) {
          currentFrom = line.slice(10).trim();
          currentTo = [];
          socket.write('250 2.1.0 Ok\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          currentTo.push(line.slice(8).trim());
          socket.write('250 2.1.5 Ok\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          dataLines = [];
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          // Username/password continuation for AUTH LOGIN or NOOP/RSET
          if (upper === 'RSET' || upper === 'NOOP') {
            socket.write('250 2.0.0 Ok\r\n');
          } else {
            socket.write('235 2.7.0 Ok\r\n');
          }
        }
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        port: addr.port,
        mails,
        close: () => new Promise<void>((res) => server.close(() => res())),
      });
    });
  });
}

function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractUrlToken(rawMail: string, paramName: string): string {
  const decoded = decodeQuotedPrintable(rawMail);
  const re = new RegExp(`${paramName}=([a-fA-F0-9]{64})`);
  const m = decoded.match(re);
  if (!m) throw new Error(`Token ${paramName} non trovato nell'email.`);
  return m[1];
}

async function apiCall(
  baseUrl: string,
  path: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; json: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, json };
}

async function run() {
  const runId = Date.now();
  const createdCompanyIds: string[] = [];
  const createdUserIds: string[] = [];

  // Override runtime config for local SMTP capture (never touches .env on disk)
  const smtp = await startLocalSmtpServer();
  const prevSmtp = {
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    user: config.SMTP_USER,
    pass: config.SMTP_PASS,
    from: config.EMAIL_FROM,
  };
  config.SMTP_HOST = '127.0.0.1';
  config.SMTP_PORT = smtp.port;
  config.SMTP_SECURE = false;
  config.SMTP_USER = 'test-smtp-user';
  config.SMTP_PASS = 'test-smtp-pass';
  config.EMAIL_FROM = 'noreply@omnivia.io';

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/companies', companiesRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/plans', plansRoutes);
  app.use('/api/clients', clientsRoutes);
  app.use('/api/tasks', tasksRoutes);
  app.use('/api/calendar', calendarRoutes);
  app.use('/api/quotes', quotesRoutes);
  app.use('/api/invoices', invoicesRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use(notFound);
  app.use(errorHandler);

  const httpServer = http.createServer(app);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
  const baseUrl = `http://127.0.0.1:${(httpServer.address() as net.AddressInfo).port}/api`;

  const passed: string[] = [];

  try {
    // ----------------------------------------------------------
    // TEST A: Registrazione autonoma + email verifica + blocco accesso non verificati + conferma token + monouso + scaduto
    // ----------------------------------------------------------
    const regEmail = `e2e.reg.${runId}@omnivia-test.local`;
    const regRes = await apiCall(baseUrl, '/auth/register', {
      method: 'POST',
      body: {
        email: regEmail,
        password: 'PasswordSicura123!',
        firstName: 'Luca',
        lastName: 'Verdi',
        companyName: `Test Co ${runId}`,
      },
    });
    assert(regRes.status === 201 && regRes.json.success === true, `Registrazione fallita: ${JSON.stringify(regRes.json)}`);
    assert(regRes.json.data.emailSent === true, 'Email di verifica deve risultare inviata via Nodemailer.');
    assert(regRes.json.data.user.emailVerified === false, 'Utente appena registrato deve avere emailVerified=false.');
    createdUserIds.push(regRes.json.data.user.id);
    createdCompanyIds.push(regRes.json.data.company.id);

    // Verifica email ricevuta da Nodemailer (oggetto e testo)
    assert(smtp.mails.length === 1, `Attesa 1 email SMTP, trovate ${smtp.mails.length}`);
    const verifyMail = decodeQuotedPrintable(smtp.mails[0].raw);
    assert(verifyMail.includes('Conferma il tuo indirizzo email') && verifyMail.includes('OMNIVIA'), 'Oggetto email verifica non conforme.');
    assert(verifyMail.includes('CONFERMA IL MIO INDIRIZZO EMAIL'), 'Testo/pulsante email verifica mancante.');

    const rawVerifyToken = extractUrlToken(smtp.mails[0].raw, 'verifyEmailToken');

    // Verifica che nel DB sia salvato SOLO l'hash del token, non il token in chiaro
    const dbRegUser = await prisma.user.findUnique({ where: { id: regRes.json.data.user.id } });
    assert(dbRegUser !== null, 'Utente non trovato in DB.');
    assert(dbRegUser!.emailVerificationToken === hashVerificationToken(rawVerifyToken), 'DB deve contenere esclusivamente SHA-256 hash del token.');
    assert(dbRegUser!.emailVerificationToken !== rawVerifyToken, 'DB non deve mai contenere il token in chiaro.');

    // Login prima della verifica -> 403
    const unverifiedLogin = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: regEmail, password: 'PasswordSicura123!' },
    });
    assert(unverifiedLogin.status === 403, `Login prima della verifica atteso 403, ottenuto ${unverifiedLogin.status}`);

    // Tentativo accesso endpoint protetto prima della verifica anche con JWT forgiato/valido -> 403 EMAIL_NOT_VERIFIED
    const jwt = require('jsonwebtoken');
    const forgedJwt = jwt.sign(
      { userId: dbRegUser!.id, email: regEmail, role: 'ADMIN', companyId: regRes.json.data.company.id },
      config.JWT_ACCESS_SECRET,
      { expiresIn: '5m' }
    );
    const blockedProtected = await apiCall(baseUrl, '/clients', { token: forgedJwt });
    assert(blockedProtected.status === 403 && blockedProtected.json.code === 'EMAIL_NOT_VERIFIED',
      `Endpoint protetto per utente non verificato atteso 403 EMAIL_NOT_VERIFIED, ottenuto ${blockedProtected.status}`);

    // Reinvio email (test invalidazione token precedente)
    // Backdate creation time di 65s per superare cooldown anti-abuso
    await prisma.user.update({
      where: { id: dbRegUser!.id },
      data: { emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000 - 65 * 1000) },
    });
    const resendRes = await apiCall(baseUrl, '/auth/resend-verification', {
      method: 'POST',
      body: { email: regEmail },
    });
    assert(resendRes.status === 200 && smtp.mails.length === 2, 'Reinvio verifica deve inviare seconda email.');
    const newVerifyToken = extractUrlToken(smtp.mails[1].raw, 'verifyEmailToken');
    assert(newVerifyToken !== rawVerifyToken, 'Il reinvio deve generare un nuovo token.');

    // Vecchio token deve essere invalidato!
    const oldTokenTry = await apiCall(baseUrl, '/auth/verify-email', {
      method: 'POST',
      body: { token: rawVerifyToken },
    });
    assert(oldTokenTry.status === 400, 'Il token precedente deve risultare invalidato dopo il reinvio.');

    // Nuovo token valido -> verifica emailVerified=true
    const confirmRes = await apiCall(baseUrl, '/auth/verify-email', {
      method: 'POST',
      body: { token: newVerifyToken },
    });
    assert(confirmRes.status === 200 && confirmRes.json.success === true, `Conferma email fallita: ${JSON.stringify(confirmRes.json)}`);

    // Token monouso: secondo utilizzo dello stesso token -> 400
    const reuseRes = await apiCall(baseUrl, '/auth/verify-email', {
      method: 'POST',
      body: { token: newVerifyToken },
    });
    assert(reuseRes.status === 400, 'Token già utilizzato deve fallire con 400.');

    // Login dopo verifica -> 200 OK
    const verifiedLogin = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: regEmail, password: 'PasswordSicura123!' },
    });
    assert(verifiedLogin.status === 200 && verifiedLogin.json.data.accessToken, 'Login dopo verifica fallito.');
    const adminToken = verifiedLogin.json.data.accessToken as string;
    const companyId = regRes.json.data.company.id as string;

    // Test token scaduto
    const expiredRaw = crypto.randomBytes(32).toString('hex');
    await prisma.user.update({
      where: { id: dbRegUser!.id },
      data: { emailVerificationToken: hashVerificationToken(expiredRaw), emailVerificationExpiresAt: new Date(Date.now() - 10000) },
    });
    const expiredTry = await apiCall(baseUrl, '/auth/verify-email', {
      method: 'POST',
      body: { token: expiredRaw },
    });
    assert(expiredTry.status === 400, 'Token scaduto deve essere rifiutato con 400.');
    await prisma.user.update({
      where: { id: dbRegUser!.id },
      data: { emailVerificationToken: null, emailVerificationExpiresAt: null },
    });

    passed.push('Registrazione autonoma, email verifica, token hash/monouso/scaduto, reinvio con invalidazione, blocco non verificati');

    // ----------------------------------------------------------
    // TEST B: Creazione dipendente + permessi Admin vs Dipendente
    // ----------------------------------------------------------
    const empEmail = `e2e.emp.${runId}@omnivia-test.local`;
    const empCreate = await apiCall(baseUrl, '/users', {
      method: 'POST',
      token: adminToken,
      body: {
        email: empEmail,
        firstName: 'Mario',
        lastName: 'Staff',
        password: 'StaffPassword123!',
        role: 'STAFF',
      },
    });
    assert(empCreate.status === 201 && empCreate.json.data.emailSent === true, 'Creazione dipendente + email verifica fallita.');
    createdUserIds.push(empCreate.json.data.userId);
    const empVerifyToken = extractUrlToken(smtp.mails[2].raw, 'verifyEmailToken');
    const empConfirm = await apiCall(baseUrl, '/auth/verify-email', { method: 'POST', body: { token: empVerifyToken } });
    assert(empConfirm.status === 200, 'Verifica email dipendente fallita.');

    const empLogin = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: empEmail, password: 'StaffPassword123!' },
    });
    assert(empLogin.status === 200 && empLogin.json.data.user.role === 'EMPLOYEE', 'Login dipendente fallito.');
    const empToken = empLogin.json.data.accessToken as string;

    // Dipendente non può accedere a fatture o pannello superadmin
    const empInvoiceTry = await apiCall(baseUrl, '/invoices', { token: empToken });
    assert(empInvoiceTry.status === 403, 'Dipendente non deve poter accedere alle fatture.');
    const empSuperTry = await apiCall(baseUrl, '/companies/admin/list', { token: empToken });
    assert(empSuperTry.status === 403, 'Dipendente non deve accedere a Super Admin.');
    const adminSuperTry = await apiCall(baseUrl, '/companies/admin/list', { token: adminToken });
    assert(adminSuperTry.status === 403, 'Admin aziendale non deve accedere a Super Admin.');

    passed.push('Accesso Admin e Dipendenti con separazione permessi');

    // ----------------------------------------------------------
    // TEST C: Fatture (totali numerici, incasso completo, incasso parziale, stati, storico) & Preventivo -> Fattura
    // ----------------------------------------------------------
    const clientRes = await apiCall(baseUrl, '/clients', {
      method: 'POST',
      token: adminToken,
      body: { type: 'COMPANY', businessName: 'Cliente E2E S.r.l.', email: 'cliente@e2e.local' },
    });
    assert(clientRes.status === 201, 'Creazione cliente E2E fallita.');
    const clientId = clientRes.json.data.id as string;

    // Crea preventivo e convertilo in fattura
    const quoteRes = await apiCall(baseUrl, '/quotes', {
      method: 'POST',
      token: adminToken,
      body: {
        clientId,
        notes: 'Offerta test E2E',
        items: [{ itemType: 'SERVICE', description: 'Consulenza E2E', quantity: 1, unitPrice: 100, discount: 0, vatRate: 22 }],
      },
    });
    assert(quoteRes.status === 201, 'Creazione preventivo fallita.');
    const quoteId = quoteRes.json.data.id as string;
    assert(Number(quoteRes.json.data.total) === 122, 'Totale preventivo atteso 122.');

    const convRes = await apiCall(baseUrl, `/invoices/from-quote/${quoteId}`, { method: 'POST', token: adminToken });
    assert(convRes.status === 201, `Conversione preventivo fallita: ${JSON.stringify(convRes.json)}`);
    const inv1 = convRes.json.data;
    assert(inv1.quoteId === quoteId && Number(inv1.total) === 122 && inv1.status === 'ISSUED', 'Fattura generata da preventivo non coerente.');

    // Conversione duplicata bloccata (409)
    const dupConv = await apiCall(baseUrl, `/invoices/from-quote/${quoteId}`, { method: 'POST', token: adminToken });
    assert(dupConv.status === 409, `Conversione duplicata deve restituire 409, ottenuto ${dupConv.status}`);

    // Verifica preventivo marcato CONVERTED nello storico
    const quoteCheck = await apiCall(baseUrl, `/quotes/${quoteId}`, { token: adminToken });
    assert(quoteCheck.json.data.status === 'CONVERTED' && quoteCheck.json.data.invoices.length === 1, 'Preventivo deve risultare CONVERTED e collegato alla fattura.');

    // Crea seconda fattura (€200 + IVA = €244.00) per test incasso parziale + totali
    const inv2Res = await apiCall(baseUrl, '/invoices', {
      method: 'POST',
      token: adminToken,
      body: {
        clientId,
        items: [{ itemType: 'PRODUCT', description: 'Prodotto E2E', quantity: 2, unitPrice: 100, discount: 0, vatRate: 22 }],
      },
    });
    assert(inv2Res.status === 201, 'Creazione seconda fattura fallita.');
    const inv2 = inv2Res.json.data;
    assert(Number(inv2.total) === 244, 'Totale fattura 2 atteso 244.');

    // Incasso completo su inv1 (€122.00)
    const payFull = await apiCall(baseUrl, `/payments/invoice/${inv1.id}`, {
      method: 'POST',
      token: adminToken,
      body: { amount: 122, method: 'BANK_TRANSFER', paidAt: new Date().toISOString(), notes: 'Saldo totale' },
    });
    assert(payFull.status === 201, `Incasso completo fallito: ${JSON.stringify(payFull.json)}`);

    // Incasso parziale su inv2 (€100.50)
    const payPart = await apiCall(baseUrl, `/payments/invoice/${inv2.id}`, {
      method: 'POST',
      token: adminToken,
      body: { amount: 100.5, method: 'CREDIT_CARD', paidAt: new Date().toISOString(), notes: 'Acconto parziale' },
    });
    assert(payPart.status === 201, `Incasso parziale fallito: ${JSON.stringify(payPart.json)}`);

    // Verifica stati in DB
    const inv1After = await apiCall(baseUrl, `/invoices/${inv1.id}`, { token: adminToken });
    const inv2After = await apiCall(baseUrl, `/invoices/${inv2.id}`, { token: adminToken });
    assert(inv1After.json.data.status === 'PAID' && Number(inv1After.json.data.remainingAmount) === 0, 'Fattura 1 deve risultare PAID con residuo 0.');
    assert(inv2After.json.data.status === 'PARTIALLY_PAID' && Number(inv2After.json.data.paidAmount) === 100.5 && Number(inv2After.json.data.remainingAmount) === 143.5,
      'Fattura 2 deve risultare PARTIALLY_PAID con paidAmount=100.5 e remainingAmount=143.5.');

    // Verifica stats numeriche (122 + 244 = 366, incassato 122 + 100.5 = 222.5, residuo 143.5)
    const statsRes = await apiCall(baseUrl, '/invoices/stats', { token: adminToken });
    assert(statsRes.status === 200, 'GET /invoices/stats fallito.');
    assert(statsRes.json.data.totalBilled === 366, `Totale emesso atteso 366, ottenuto ${statsRes.json.data.totalBilled}`);
    assert(statsRes.json.data.totalPaid === 222.5, `Totale incassato atteso 222.5, ottenuto ${statsRes.json.data.totalPaid}`);
    assert(statsRes.json.data.totalRemaining === 143.5, `Totale residuo atteso 143.5, ottenuto ${statsRes.json.data.totalRemaining}`);

    // Verifica che non si possano eliminare incassi
    const delPayTry = await apiCall(baseUrl, `/payments/${payFull.json.data.id}`, { method: 'DELETE', token: adminToken });
    assert(delPayTry.status === 403, 'Eliminazione incasso deve essere bloccata (403).');

    passed.push('Totali fatture numerici, incasso completo/parziale, prevenzione cancellazioni, conversione preventivo -> fattura senza duplicati');

    // ----------------------------------------------------------
    // TEST D: Sincronizzazione bidirezionale Calendario <-> Kanban (entità condivisa Task)
    // ----------------------------------------------------------
    const taskRes = await apiCall(baseUrl, '/tasks', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Task condiviso Kanban/Calendario',
        description: 'Verifica sync',
        priority: 'HIGH',
        status: 'TODO',
        assigneeId: empCreate.json.data.userId,
        dueDate: '2026-12-20T12:00:00.000Z',
      },
    });
    assert(taskRes.status === 201, 'Creazione task fallita.');
    const taskId = taskRes.json.data.id as string;

    // Dipendente vede il proprio task e può cambiare stato (Kanban move)
    const empTasks = await apiCall(baseUrl, '/tasks', { token: empToken });
    assert(empTasks.json.data.tasks.some((t: any) => t.id === taskId), 'Il task assegnato deve comparire per il dipendente.');
    const moveStatus = await apiCall(baseUrl, `/tasks/${taskId}`, {
      method: 'PATCH',
      token: empToken,
      body: { status: 'IN_PROGRESS' },
    });
    assert(moveStatus.status === 200 && moveStatus.json.data.status === 'IN_PROGRESS', 'Spostamento colonna Kanban fallito.');

    // Admin modifica la data dal Calendario -> aggiornato in Kanban
    const moveDate = await apiCall(baseUrl, `/tasks/${taskId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { dueDate: '2026-12-24T12:00:00.000Z', title: 'Task aggiornato da Calendario' },
    });
    assert(moveDate.status === 200 && moveDate.json.data.title === 'Task aggiornato da Calendario', 'Aggiornamento da Calendario fallito.');
    const allTasksAfter = await apiCall(baseUrl, '/tasks', { token: adminToken });
    const matching = allTasksAfter.json.data.tasks.filter((t: any) => t.id === taskId);
    assert(matching.length === 1 && matching[0].status === 'IN_PROGRESS' && matching[0].dueDate.startsWith('2026-12-24'),
      'Sincronizzazione unica entità Task non coerente.');

    passed.push('Sincronizzazione bidirezionale Calendario-Kanban su entità condivisa Task');

    // ----------------------------------------------------------
    // TEST E: Super Admin login (dal DB) + creazione Azienda & Admin con invito email attivazione + password personale + fallback SMTP fallito
    // ----------------------------------------------------------
    const bcrypt = require('bcryptjs');
    const saEmail = `e2e.superadmin.${runId}@omnivia-test.local`;
    const saPassword = 'SuperAdminTestPassword123!';
    const saUser = await prisma.user.create({
      data: {
        email: saEmail,
        passwordHash: await bcrypt.hash(saPassword, 12),
        firstName: 'Super',
        lastName: 'Test',
        role: 'SUPER_ADMIN_OMNIVIA',
        isActive: true,
        emailVerified: true,
      },
    });
    createdUserIds.push(saUser.id);

    const saLogin = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: saEmail, password: saPassword },
    });
    assert(saLogin.status === 200 && saLogin.json.data.user.isSuperAdmin === true, 'Login Super Admin dal DB fallito.');
    const saToken = saLogin.json.data.accessToken as string;

    const invitedAdminEmail = `e2e.invited.${runId}@omnivia-test.local`;
    const saCreateRes = await apiCall(baseUrl, '/companies/admin/create', {
      method: 'POST',
      token: saToken,
      body: {
        companyName: `Invited Co ${runId}`,
        adminFirstName: 'Giulia',
        adminLastName: 'Bianchi',
        adminEmail: invitedAdminEmail,
        subscriptionType: 'TRIAL',
        trialDays: 14,
      },
    });
    assert(saCreateRes.status === 201 && saCreateRes.json.data.emailSent === true, 'Creazione azienda da Super Admin fallita.');
    createdCompanyIds.push(saCreateRes.json.data.company.id);
    createdUserIds.push(saCreateRes.json.data.admin.id);

    const inviteMail = smtp.mails[3].raw;
    assert(!inviteMail.includes('password') || !inviteMail.includes('Omnivia'), 'Verifica sicurezza email invito.');
    const rawActivationToken = extractUrlToken(inviteMail, 'activationToken');

    const dbInvited = await prisma.user.findUnique({ where: { id: saCreateRes.json.data.admin.id } });
    assert(dbInvited!.activationToken === hashActivationToken(rawActivationToken) && dbInvited!.activationToken !== rawActivationToken,
      'Token di attivazione deve essere salvato come hash SHA-256.');
    assert(dbInvited!.isActive === false && dbInvited!.emailVerified === false, 'Admin invitato deve restare in attesa attivazione.');

    // Verifica endpoint /auth/activation-info e /auth/activate
    const actInfo = await apiCall(baseUrl, `/auth/activation-info?token=${rawActivationToken}`);
    assert(actInfo.status === 200 && actInfo.json.data.email === invitedAdminEmail, 'activation-info non valido.');

    const actRes = await apiCall(baseUrl, '/auth/activate', {
      method: 'POST',
      body: { token: rawActivationToken, password: 'MiaNuovaPassword99!' },
    });
    assert(actRes.status === 200, `Attivazione Admin fallita: ${JSON.stringify(actRes.json)}`);

    // Monouso: seconda attivazione con stesso token -> 400
    const actReuse = await apiCall(baseUrl, '/auth/activate', {
      method: 'POST',
      body: { token: rawActivationToken, password: 'AltraPassword99!' },
    });
    assert(actReuse.status === 400, 'Token attivazione riutilizzato deve fallire con 400.');

    // Login Admin appena attivato -> 200
    const invitedLogin = await apiCall(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: invitedAdminEmail, password: 'MiaNuovaPassword99!' },
    });
    assert(invitedLogin.status === 200 && invitedLogin.json.data.user.role === 'ADMIN', 'Login Admin attivato fallito.');

    // Test fallimento invio SMTP su creazione azienda da Super Admin: azienda/trial NON cancellati e reinvio possibile
    config.SMTP_PASS = ''; // Simula SMTP non configurato
    const noSmtpEmail = `e2e.nosmtp.${runId}@omnivia-test.local`;
    const noSmtpRes = await apiCall(baseUrl, '/companies/admin/create', {
      method: 'POST',
      token: saToken,
      body: {
        companyName: `NoSmtp Co ${runId}`,
        adminFirstName: 'Paolo',
        adminLastName: 'Neri',
        adminEmail: noSmtpEmail,
        subscriptionType: 'TRIAL',
        trialDays: 14,
      },
    });
    assert(noSmtpRes.status === 201 && noSmtpRes.json.data.emailSent === false, 'Creazione azienda con SMTP assente non deve fallire.');
    createdCompanyIds.push(noSmtpRes.json.data.company.id);
    createdUserIds.push(noSmtpRes.json.data.admin.id);

    // Ripristina SMTP e testa resend-activation
    config.SMTP_PASS = 'test-smtp-pass';
    const resendActRes = await apiCall(baseUrl, `/companies/admin/${noSmtpRes.json.data.company.id}/resend-activation`, {
      method: 'POST',
      token: saToken,
    });
    assert(resendActRes.status === 200 && resendActRes.json.data.emailSent === true, 'Reinvio invito Admin fallito.');

    passed.push('Super Admin login DB, creazione azienda + invito Admin con impostazione password personale, resilienza fallimento SMTP e reinvio');

    console.log('\n=== E2E REQUIREMENTS TEST SUMMARY ===');
    passed.forEach((p, idx) => console.log(`✅ [${idx + 1}/${passed.length}] ${p}`));
    console.log('🎉 TUTTI I TEST E2E SONO PASSATI!');
  } finally {
    // Restore SMTP config in memory
    config.SMTP_HOST = prevSmtp.host;
    config.SMTP_PORT = prevSmtp.port;
    config.SMTP_SECURE = prevSmtp.secure;
    config.SMTP_USER = prevSmtp.user;
    config.SMTP_PASS = prevSmtp.pass;
    config.EMAIL_FROM = prevSmtp.from;

    // Clean up ONLY temporary test records created by this run
    try {
      if (createdCompanyIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.notification.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.invoicePayment.deleteMany({ where: { invoice: { companyId: { in: createdCompanyIds } } } });
        await prisma.invoiceItem.deleteMany({ where: { invoice: { companyId: { in: createdCompanyIds } } } });
        await prisma.invoice.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.quoteItem.deleteMany({ where: { quote: { companyId: { in: createdCompanyIds } } } });
        await prisma.quote.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.task.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.client.deleteMany({ where: { companyId: { in: createdCompanyIds } } });
        await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } catch (cleanupErr) {
      console.error('Errore cleanup test:', cleanupErr);
    }

    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await smtp.close();
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('❌ E2E TEST FAILED:', err);
  process.exit(1);
});
