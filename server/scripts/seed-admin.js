import bcrypt from 'bcryptjs';
import { getSupabase } from '../src/config/db.js';
import { env } from '../src/config/env.js';

async function seedInitialCampusAndAdmin() {
  const sb = getSupabase();

  // 1. Ensure initial campus (NIAT by default) exists without hardcoding any event
  const { data: existingCampus, error: campusLookupErr } = await sb
    .from('campuses')
    .select('id, code, name')
    .eq('code', env.CAMPUS_CODE.toUpperCase())
    .maybeSingle();

  if (campusLookupErr) {
    throw new Error(`Supabase campus lookup failed (${campusLookupErr.code}): ${campusLookupErr.message}`);
  }

  let campusId = existingCampus?.id || null;
  if (!existingCampus) {
    const { data: createdCampus, error: campusCreateErr } = await sb
      .from('campuses')
      .insert({
        code: env.CAMPUS_CODE.toUpperCase(),
        name: env.CAMPUS_NAME,
        full_name: env.CAMPUS_FULL_NAME,
        is_active: true,
        is_default: true,
      })
      .select('id')
      .single();
    if (campusCreateErr) {
      throw new Error(`Failed to seed campus (${campusCreateErr.code}): ${campusCreateErr.message}`);
    }
    campusId = createdCampus.id;
    console.log(`Seeded campus: ${env.CAMPUS_NAME} (${env.CAMPUS_CODE})`);
  } else {
    console.log(`Campus ${existingCampus.name} (${existingCampus.code}) already exists.`);
  }

  // 2. Ensure admin account exists
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@findora.niat.edu').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'AdminPass123!';

  const { data: existingUser, error: lookupError } = await sb
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (lookupError) {
    throw new Error(`Supabase user lookup failed (${lookupError.code}): ${lookupError.message}`);
  }

  if (existingUser) {
    console.log(`Admin user ${email} already exists.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const { error: insertError } = await sb.from('users').insert({
    campus_id: campusId,
    name: `${env.CAMPUS_NAME} FINDORA Admin`,
    email,
    password_hash: passwordHash,
    role: 'ADMIN',
    campus_zone: `${env.CAMPUS_NAME} Central Desk`,
  });

  if (insertError) {
    throw new Error(`Failed to seed admin (${insertError.code}): ${insertError.message}`);
  }

  console.log(`Created admin account: ${email}`);
}

seedInitialCampusAndAdmin().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
