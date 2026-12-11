import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function provisionSuperAdmin() {
  const args = process.argv.slice(2);
  const email = args[0] || process.env.SUPER_ADMIN_EMAIL;
  const password = args[1] || process.env.SUPER_ADMIN_PASSWORD;
  const firstName = args[2] || process.env.SUPER_ADMIN_FIRSTNAME || 'Super';
  const lastName = args[3] || process.env.SUPER_ADMIN_LASTNAME || 'Admin';

  if (!email || !password) {
    console.error('❌ Errore: Fornire email e password.');
    console.error('   Uso: npx ts-node src/utils/provisionSuperAdmin.ts <email> <password> [firstName] [lastName]');
    console.error('   Oppure imposta le variabili d\'ambiente SUPER_ADMIN_EMAIL e SUPER_ADMIN_PASSWORD');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('❌ La password del Super Admin deve contenere almeno 8 caratteri.');
    process.exit(1);
  }

  console.log(`🔐 Provisioning Super Admin per ${email}...`);

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      role: UserRole.SUPER_ADMIN_OMNIVIA,
      isActive: true,
      emailVerified: true,
    },
    create: {
      email,
      passwordHash,
      firstName,
      lastName,
      role: UserRole.SUPER_ADMIN_OMNIVIA,
      isActive: true,
      emailVerified: true,
    },
  });

  console.log(`✅ Super Admin OMNIVIA configurato con successo: ${user.email} (ID: ${user.id})`);
}

provisionSuperAdmin()
  .catch((err) => {
    console.error('❌ Errore provisioning Super Admin:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

