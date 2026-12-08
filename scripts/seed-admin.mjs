import 'dotenv/config';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CAMPUS_CODE = (process.env.CAMPUS_CODE || 'NIAT').toUpperCase();
const CAMPUS_NAME = process.env.CAMPUS_NAME || 'NIAT';
const CAMPUS_FULL_NAME = process.env.CAMPUS_FULL_NAME || 'NIAT – Institute of Advanced Technologies';

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  const { data: existingCampus } = await sb
    .from('campuses')
    .select('id, code, name')
    .eq('code', CAMPUS_CODE)
    .maybeSingle();

  let campusId = existingCampus?.id || null;
  if (!existingCampus) {
    const { data: created, error } = await sb
      .from('campuses')
      .insert({
        code: CAMPUS_CODE,
        name: CAMPUS_NAME,
        full_name: CAMPUS_FULL_NAME,
        is_active: true,
        is_default: true,
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    campusId = created.id;
    console.log(`Seeded campus: ${CAMPUS_NAME} (${CAMPUS_CODE})`);
  } else {
    console.log(`Campus ${existingCampus.name} (${existingCampus.code}) already exists.`);
  }

  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@findora.niat.edu').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'AdminPass123!';

  const { data: existingUser } = await sb
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existingUser) {
    console.log(`Admin user ${email} already exists.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const { error: insertErr } = await sb.from('users').insert({
    campus_id: campusId,
    name: `${CAMPUS_NAME} FINDORA Admin`,
    email,
    password_hash: passwordHash,
    role: 'ADMIN',
    campus_zone: `${CAMPUS_NAME} Central Desk`,
  });

  if (insertErr) throw new Error(insertErr.message);
  console.log(`Created admin account: ${email}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
