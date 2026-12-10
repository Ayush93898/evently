import bcrypt from 'bcryptjs';
import { AdminSeedConflictError, seedAdminFromEnv } from '../../src/database/seedAdmin';
import { UserModel } from '../../src/modules/auth/user.model';

describe('Admin Seeder Security & Idempotency (seedAdminFromEnv)', () => {
  const originalEnv = {
    ADMIN_NAME: process.env.ADMIN_NAME,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  };

  afterEach(() => {
    process.env.ADMIN_NAME = originalEnv.ADMIN_NAME;
    process.env.ADMIN_EMAIL = originalEnv.ADMIN_EMAIL;
    process.env.ADMIN_PASSWORD = originalEnv.ADMIN_PASSWORD;
  });

  it('fails clearly when required environment variables are missing or password is too weak', async () => {
    delete process.env.ADMIN_NAME;
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;

    await expect(seedAdminFromEnv()).rejects.toThrow(/ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD/);

    process.env.ADMIN_NAME = 'Ops Admin';
    process.env.ADMIN_EMAIL = 'ops@evently.in';
    process.env.ADMIN_PASSWORD = 'short';

    await expect(seedAdminFromEnv()).rejects.toThrow(/at least 12 characters/);

    // Long enough, but missing required character classes (no uppercase/digit/symbol)
    process.env.ADMIN_PASSWORD = 'alllowercasepassword';
    await expect(seedAdminFromEnv()).rejects.toThrow(/uppercase, lowercase, number, and special/);
  });

  it('rejects recognizable placeholder admin passwords', async () => {
    process.env.ADMIN_NAME = 'Ops Admin';
    process.env.ADMIN_EMAIL = 'placeholder.check@evently.in';

    const placeholders = [
      'replace-with-strong-admin-password',
      'Replace-With-Admin!2027',
      'Change-Me-Admin!2027',
      'Placeholder-Admin!2027',
      'Password123!',
    ];

    for (const candidate of placeholders) {
      process.env.ADMIN_PASSWORD = candidate;
      await expect(seedAdminFromEnv()).rejects.toThrow(/placeholder or weak default/i);
    }

    const created = await UserModel.findOne({ email: 'placeholder.check@evently.in' });
    expect(created).toBeNull();
  });

  it('creates an admin account on first execution with a properly configured strong password', async () => {
    process.env.ADMIN_NAME = 'Evently Admin';
    process.env.ADMIN_EMAIL = 'Admin.Seed@Evently.IN';
    process.env.ADMIN_PASSWORD = 'StrongAdminPassword!1';

    const result = await seedAdminFromEnv();
    expect(result).toEqual({ created: true, email: 'admin.seed@evently.in' });

    const adminDoc = await UserModel.findOne({ email: 'admin.seed@evently.in' }).select(
      '+passwordHash',
    );
    expect(adminDoc).not.toBeNull();
    expect(adminDoc?.role).toBe('admin');
    expect(adminDoc?.passwordHash).not.toBe('StrongAdminPassword!1');
    expect(await bcrypt.compare('StrongAdminPassword!1', adminDoc!.passwordHash)).toBe(true);
  });

  it('is idempotent on repeated execution when an admin account already exists', async () => {
    process.env.ADMIN_NAME = 'Evently Admin';
    process.env.ADMIN_EMAIL = 'existing.admin@evently.in';
    process.env.ADMIN_PASSWORD = 'InitialAdminPassword!1';

    const first = await seedAdminFromEnv();
    expect(first).toEqual({ created: true, email: 'existing.admin@evently.in' });
    const initialDoc = await UserModel.findOne({ email: 'existing.admin@evently.in' }).select(
      '+passwordHash',
    );

    const second = await seedAdminFromEnv();
    expect(second).toEqual({ created: false, email: 'existing.admin@evently.in' });

    const count = await UserModel.countDocuments({ email: 'existing.admin@evently.in' });
    expect(count).toBe(1);
    const afterDoc = await UserModel.findOne({ email: 'existing.admin@evently.in' }).select(
      '+passwordHash',
    );
    expect(afterDoc?.passwordHash).toBe(initialDoc?.passwordHash);
    expect(afterDoc?.role).toBe('admin');
  });

  it('refuses to promote an existing normal user matching ADMIN_EMAIL and preserves user role', async () => {
    const userHash = await bcrypt.hash('NormalUserPass!1', 10);
    await UserModel.create({
      name: 'Regular Attendee',
      email: 'regular.user@evently.in',
      passwordHash: userHash,
      role: 'user',
    });

    process.env.ADMIN_NAME = 'Attempted Escalation';
    process.env.ADMIN_EMAIL = 'regular.user@evently.in';
    process.env.ADMIN_PASSWORD = 'NewAdminPassword!9';

    await expect(seedAdminFromEnv()).rejects.toThrow(AdminSeedConflictError);
    await expect(seedAdminFromEnv()).rejects.toThrow(/already belongs to a non-admin user/);

    const userDoc = await UserModel.findOne({ email: 'regular.user@evently.in' }).select(
      '+passwordHash',
    );
    expect(userDoc?.role).toBe('user');
    expect(userDoc?.passwordHash).toBe(userHash);
  });
});
