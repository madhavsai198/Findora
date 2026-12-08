import fs from 'fs/promises';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_16_chars_long';
process.env.ALLOW_LOCAL_UPLOAD_FALLBACK = 'true';
// Do not hit external Cloudinary during automated tests
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';

const { createApp } = await import('../src/app.js');
const { setSupabaseClientForTest, getSupabase } = await import('../src/config/db.js');
const { LOCAL_UPLOAD_ROOT } = await import('../src/services/storageService.js');
const { setAiFetchForTest } = await import('../src/services/aiInvestigationService.js');
const { createSupabaseTestAdapter } = await import('./helpers/supabaseTestAdapter.js');

// Valid 1x1 PNG buffer (magic bytes: 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

describe('FINDORA Backend Integration Suite (Supabase)', () => {
  let app;
  let sbAdapter;

  beforeAll(() => {
    sbAdapter = createSupabaseTestAdapter();
    setSupabaseClientForTest(sbAdapter);
    app = createApp();
  });

  afterAll(async () => {
    await fs.rm(LOCAL_UPLOAD_ROOT, { recursive: true, force: true });
  });

  beforeEach(() => {
    sbAdapter.__reset();
    setAiFetchForTest(async () => {
      throw new Error('AI service offline in unit test');
    });
  });

  async function registerUser(overrides = {}) {
    const payload = {
      name: 'Test Student',
      email: `student_${Math.random().toString(36).slice(2)}@campus.edu`,
      password: 'Password123!',
      campusZone: 'North Campus',
      ...overrides,
    };
    const res = await request(app).post('/api/v1/auth/register').send(payload);
    return { res, payload };
  }

  it('registers, logs in, reads/updates profile, and invalidates token on logout', async () => {
    const { res: regRes, payload } = await registerUser({ email: 'aarav@campus.edu' });
    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.token).toBeTruthy();
    expect(regRes.body.data.user.passwordHash).toBeUndefined();
    expect(regRes.body.data.user.role).toBe('USER');

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: payload.email, password: payload.password });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.token;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('aarav@campus.edu');

    const patchRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ campusZone: 'Library Block' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.campusZone).toBe('Library Block');

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.code).toBe('TOKEN_REVOKED');

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nonexistent@campus.edu' });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.data.message).toContain('If an account matches');
  });

  it('rejects invalid credentials and unauthorized requests', async () => {
    await registerUser({ email: 'valid@campus.edu', password: 'Password123!' });

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'valid@campus.edu', password: 'WrongPassword!' });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    const noAuth = await request(app).get('/api/v1/belongings');
    expect(noAuth.status).toBe(401);

    const badToken = await request(app)
      .get('/api/v1/belongings')
      .set('Authorization', 'Bearer not.a.valid.jwt');
    expect(badToken.status).toBe(401);
  });

  it('enforces belonging CRUD, image upload security, and strict user isolation', async () => {
    const { res: userARes } = await registerUser({ email: 'ownera@campus.edu' });
    const { res: userBRes } = await registerUser({ email: 'otherb@campus.edu' });
    const tokenA = userARes.body.data.token;
    const tokenB = userBRes.body.data.token;

    const createRes = await request(app)
      .post('/api/v1/belongings')
      .set('Authorization', `Bearer ${tokenA}`)
      .field('title', 'Sony XM5 Headphones')
      .field('category', 'ELECTRONICS')
      .field('brand', 'Sony')
      .field('primaryColor', 'Black')
      .field('description', 'Matte black wireless headphones in gray fabric pouch.')
      .field('distinctiveFeatures', 'Small scratch on right hinge')
      .field('campusLocation', 'Engineering Building')
      .field('privateSerialLast4', '8492')
      .field('privateProofMark', 'Blue guitar sticker inside case')
      .attach('images', VALID_PNG_BUFFER, {
        filename: '../../evil-path-attempt.png',
        contentType: 'image/png',
      });

    expect(createRes.status).toBe(201);
    const belonging = createRes.body.data.belonging;
    expect(belonging.images).toHaveLength(1);
    expect(belonging.images[0].publicId).toMatch(/^findora_belongings_[a-f0-9-]+\.png$/);
    expect(belonging.images[0].publicId).not.toContain('evil');

    const getB = await request(app)
      .get(`/api/v1/belongings/${belonging._id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(getB.status).toBe(403);

    const patchB = await request(app)
      .patch(`/api/v1/belongings/${belonging._id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ title: 'Hijacked' });
    expect(patchB.status).toBe(403);

    const delB = await request(app)
      .delete(`/api/v1/belongings/${belonging._id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(delB.status).toBe(403);

    const listA = await request(app)
      .get('/api/v1/belongings')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(listA.body.data).toHaveLength(1);
    expect(listA.body.meta.total).toBe(1);

    const updateA = await request(app)
      .patch(`/api/v1/belongings/${belonging._id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ campusLocation: 'Central Library' });
    expect(updateA.status).toBe(200);
    expect(updateA.body.data.campusLocation).toBe('Central Library');

    const delA = await request(app)
      .delete(`/api/v1/belongings/${belonging._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(delA.status).toBe(200);
  });

  it('supports LostReport CRUD and FoundReport CRUD (staying available for future matching)', async () => {
    const { res: ownerRes } = await registerUser({ email: 'lostowner@campus.edu' });
    const { res: finderRes } = await registerUser({ email: 'finder@campus.edu' });
    const ownerToken = ownerRes.body.data.token;
    const finderToken = finderRes.body.data.token;

    const foundCreate = await request(app)
      .post('/api/v1/found-reports')
      .set('Authorization', `Bearer ${finderToken}`)
      .field('title', 'Found Silver Keys with Red Tag')
      .field('category', 'KEYS')
      .field('description', 'Found three silver keys on a metal ring near cafe.')
      .field('foundLocation', 'Campus Cafe Patio')
      .field('eventTimeStart', new Date().toISOString())
      .field('custodyType', 'CAMPUS_SECURITY')
      .field('finderPrivateClue', 'Small brass 402 tag attached');

    expect(foundCreate.status).toBe(201);
    const foundId = foundCreate.body.data.report._id;
    expect(foundCreate.body.data.report.status).toBe('OPEN');
    expect(foundCreate.body.data.report.availableForFutureMatching).toBe(true);

    const forbiddenFound = await request(app)
      .get(`/api/v1/found-reports/${foundId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(forbiddenFound.status).toBe(403);

    const lostCreate = await request(app)
      .post('/api/v1/lost-reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Lost Room Keys',
        category: 'KEYS',
        primaryColor: 'Silver',
        description: 'Three silver keys on keyring lost near student cafe.',
        distinctiveFeatures: 'Brass room tag',
        lastSeenLocation: 'Student Union Cafe',
        eventTimeStart: new Date().toISOString(),
      });
    expect(lostCreate.status).toBe(201);
    const lostId = lostCreate.body.data.report._id;

    const lostPatch = await request(app)
      .patch(`/api/v1/lost-reports/${lostId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ lastSeenLocation: 'Student Union Patio' });
    expect(lostPatch.status).toBe(200);
    expect(lostPatch.body.data.location.label).toBe('Student Union Patio');

    const lostCancel = await request(app)
      .patch(`/api/v1/lost-reports/${lostId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(lostCancel.status).toBe(200);
    expect(lostCancel.body.data.status).toBe('CANCELLED');

    const foundPatch = await request(app)
      .patch(`/api/v1/found-reports/${foundId}`)
      .set('Authorization', `Bearer ${finderToken}`)
      .send({ custodyLocation: 'Main Gate Security' });
    expect(foundPatch.status).toBe(200);

    const foundWithdraw = await request(app)
      .patch(`/api/v1/found-reports/${foundId}/withdraw`)
      .set('Authorization', `Bearer ${finderToken}`);
    expect(foundWithdraw.status).toBe(200);
    expect(foundWithdraw.body.data.status).toBe('WITHDRAWN');
    expect(foundWithdraw.body.data.availableForFutureMatching).toBe(false);
  });

  it('rejects invalid uploads (wrong MIME, spoofed magic bytes) and invalid request bodies', async () => {
    const { res } = await registerUser({ email: 'uploadtest@campus.edu' });
    const token = res.body.data.token;

    const badBody = await request(app)
      .post('/api/v1/lost-reports')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'ab', category: 'INVALID_CAT' });
    expect(badBody.status).toBe(400);
    expect(badBody.body.error.code).toBe('VALIDATION_ERROR');

    const badId = await request(app)
      .get('/api/v1/belongings/not-a-uuid')
      .set('Authorization', `Bearer ${token}`);
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe('INVALID_ID');

    const badMime = await request(app)
      .post('/api/v1/belongings')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Test Item')
      .field('category', 'OTHER')
      .field('primaryColor', 'Blue')
      .field('description', 'A valid description over ten characters.')
      .field('distinctiveFeatures', 'Sticker')
      .field('campusLocation', 'Library')
      .attach('images', Buffer.from('not an image'), {
        filename: 'script.txt',
        contentType: 'text/plain',
      });
    expect(badMime.status).toBe(400);

    const spoofedMagic = await request(app)
      .post('/api/v1/belongings')
      .set('Authorization', `Bearer ${token}`)
      .field('title', 'Test Item')
      .field('category', 'OTHER')
      .field('primaryColor', 'Blue')
      .field('description', 'A valid description over ten characters.')
      .field('distinctiveFeatures', 'Sticker')
      .field('campusLocation', 'Library')
      .attach('images', Buffer.from('<!DOCTYPE html><script>alert(1)</script>'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      });
    expect(spoofedMagic.status).toBe(400);
    expect(spoofedMagic.body.error.code).toBe('INVALID_IMAGE_CONTENT');
  });

  it('protects admin routes with RBAC and logs audit events', async () => {
    const { res: userRes } = await registerUser({ email: 'regular@campus.edu' });
    const userToken = userRes.body.data.token;

    const denied = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${userToken}`);
    expect(denied.status).toBe(403);

    const passwordHash = await bcrypt.hash('AdminSecret123!', 12);
    await getSupabase().from('users').insert({
      name: 'Campus Admin',
      email: 'admin@campus.edu',
      password_hash: passwordHash,
      role: 'ADMIN',
    });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@campus.edu', password: 'AdminSecret123!' });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.token;

    const overview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.totalUsers).toBe(2);

    const auditRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.some((l) => l.action === 'ACCESS_DENIED')).toBe(true);
  });

  it('enforces non-visual verification gate before recovery setup', async () => {
    const { res: ownerRes } = await registerUser({ email: 'claimant@campus.edu' });
    const { res: finderRes } = await registerUser({ email: 'holder@campus.edu' });
    const ownerToken = ownerRes.body.data.token;

    const { data: found } = await getSupabase()
      .from('found_reports')
      .insert({
        reporter_id: finderRes.body.data.user.id,
        title: 'Black Laptop Sleeve',
        category: 'BAG',
        description: 'Neoprene sleeve found in lab.',
        location_label: 'CS Lab 1',
        found_at: new Date().toISOString(),
        finder_private_clue: 'Contains wireless mouse dongle',
      })
      .select('*')
      .single();

    const { data: match } = await getSupabase()
      .from('matches')
      .insert({
        lost_source_type: 'LOST_REPORT',
        found_report_id: found.id,
        lost_user_id: ownerRes.body.data.user.id,
        found_user_id: finderRes.body.data.user.id,
        scores: { overall: 0.85, imageVisualScore: 0.9 },
        explanation: ['Visual similarity 0.90'],
        status: 'PENDING_REVIEW',
      })
      .select('*')
      .single();

    const blockedRecovery = await request(app)
      .post(`/api/v1/recovery/${match.id}/setup`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        handoffMethod: 'CAMPUS_SECURITY_DESK',
        preferredLocation: 'Main Gate Desk',
      });
    expect(blockedRecovery.status).toBe(403);
    expect(blockedRecovery.body.error.code).toBe('VERIFICATION_REQUIRED');

    const initVer = await request(app)
      .post('/api/v1/verifications/initiate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ matchId: match.id });
    expect(initVer.status).toBe(201);

    const submitVer = await request(app)
      .post(`/api/v1/verifications/${initVer.body.data._id}/submit`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        answers: [{ challengeId: 'proof-1', answer: 'Wireless mouse dongle inside sleeve' }],
      });
    expect(submitVer.status).toBe(200);
    expect(submitVer.body.data.verdict).toBe('PENDING_AI_EVALUATION');
  });

  it('handles database/schema failures gracefully with 503 health and safe 500/503 errors', async () => {
    sbAdapter.__setSimulatedError({ code: 'PGRST205', message: 'table missing in schema cache' });
    try {
      const health = await request(app).get('/api/v1/health');
      expect(health.status).toBe(503);
      expect(health.body.data.status).toBe('degraded');

      const loginDuringOutage = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'a@b.com', password: 'Password123!' });
      expect(loginDuringOutage.status).toBe(503);
      expect(loginDuringOutage.body.success).toBe(false);
      expect(loginDuringOutage.body.error.code).toBe('DATABASE_SCHEMA_NOT_READY');
    } finally {
      sbAdapter.__setSimulatedError(null);
    }
  });

  it('supports NIAT campus config, multiple simultaneous events, configurable safe handoff locations, and event vs campus-wide reports', async () => {
    const configRes = await request(app).get('/api/v1/config/campus');
    expect(configRes.status).toBe(200);
    expect(configRes.body.data.campus.code).toBe('NIAT');
    expect(configRes.body.data.campus.name).toBe('NIAT');

    // Regular user cannot manage events or locations
    const { res: userRes } = await registerUser({ email: 'student@niat.edu' });
    const userToken = userRes.body.data.token;

    const deniedEvent = await request(app)
      .post('/api/v1/admin/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Unauthorized Event',
        code: 'UNAUTH',
        venue: 'Hall A',
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString(),
      });
    expect(deniedEvent.status).toBe(403);

    // Admin creates two simultaneous events and a configurable safe handoff desk
    const passwordHash = await bcrypt.hash('AdminSecret123!', 12);
    await getSupabase().from('users').insert({
      name: 'NIAT Admin',
      email: 'admin@niat.edu',
      password_hash: passwordHash,
      role: 'ADMIN',
    });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@niat.edu', password: 'AdminSecret123!' });
    const adminToken = adminLogin.body.data.token;

    const ev1 = await request(app)
      .post('/api/v1/admin/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Orientation Week',
        code: 'ORIENT-1',
        venue: 'Auditorium',
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(ev1.status).toBe(201);

    const ev2 = await request(app)
      .post('/api/v1/admin/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Annual Symposium',
        code: 'SYMP-2',
        venue: 'Main Block',
        startTime: new Date().toISOString(),
        endTime: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(ev2.status).toBe(201);

    const activeEvents = await request(app).get('/api/v1/events');
    expect(activeEvents.status).toBe(200);
    expect(activeEvents.body.data).toHaveLength(2);

    // Admin creates configurable safe handoff location
    const locRes = await request(app)
      .post('/api/v1/admin/locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'NIAT Main Gate Security Desk',
        zoneCode: 'GATE-1',
        building: 'Main Entrance',
        isSafeHandoffDesk: true,
      });
    expect(locRes.status).toBe(201);

    // Report associated with Event 1
    const eventLost = await request(app)
      .post('/api/v1/lost-reports')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Water Bottle at Orientation',
        category: 'OTHER',
        primaryColor: 'Steel',
        description: 'Insulated metal bottle left near front row seats.',
        distinctiveFeatures: 'Black silicone sleeve',
        lastSeenLocation: 'Auditorium Row B',
        eventTimeStart: new Date().toISOString(),
        eventId: ev1.body.data._id,
      });
    expect(eventLost.status).toBe(201);
    expect(eventLost.body.data.report.scope).toBe('EVENT');
    expect(eventLost.body.data.report.eventSummary.code).toBe('ORIENT-1');

    // Campus-wide report without any eventId
    const campusLost = await request(app)
      .post('/api/v1/lost-reports')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Campus ID Lanyard',
        category: 'WALLET_ID',
        primaryColor: 'Blue',
        description: 'Blue campus lanyard dropped near parking walkway.',
        distinctiveFeatures: 'Metal clip with card sleeve',
        lastSeenLocation: 'Main Walkway',
        eventTimeStart: new Date().toISOString(),
      });
    expect(campusLost.status).toBe(201);
    expect(campusLost.body.data.report.scope).toBe('CAMPUS_WIDE');
    expect(campusLost.body.data.report.eventId).toBeNull();

    // Admin deactivates Event 2; subsequent report referencing Event 2 is rejected
    const deact = await request(app)
      .patch(`/api/v1/admin/events/${ev2.body.data._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false });
    expect(deact.status).toBe(200);
    expect(deact.body.data.active).toBe(false);

    const inactiveEventReport = await request(app)
      .post('/api/v1/found-reports')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Found Umbrella',
        category: 'OTHER',
        description: 'Compact black umbrella found near stairs.',
        foundLocation: 'Main Block Stairs',
        eventTimeStart: new Date().toISOString(),
        eventId: ev2.body.data._id,
      });
    expect(inactiveEventReport.status).toBe(400);
    expect(inactiveEventReport.body.error.code).toBe('EVENT_INACTIVE');
  });

  it('supports search/filtering, report deletion permissions, AI matching persistence, and AI outage recovery', async () => {
    const { res: ownerRes } = await registerUser({ email: 'aimatch_owner@niat.edu' });
    const { res: finderRes } = await registerUser({ email: 'aimatch_finder@niat.edu' });
    const ownerToken = ownerRes.body.data.token;
    const finderToken = finderRes.body.data.token;

    // 1. Submit found report while AI service is down -> report is preserved with AI_RETRY_PENDING
    const foundRes = await request(app)
      .post('/api/v1/found-reports')
      .set('Authorization', `Bearer ${finderToken}`)
      .send({
        title: 'Found Black Sony Headphones',
        category: 'ELECTRONICS',
        brand: 'Sony',
        primaryColor: 'Black',
        description: 'Black Sony WH-1000XM5 headphones in gray pouch found in NIAT library.',
        foundLocation: 'NIAT Library 2nd Floor',
        eventTimeStart: new Date().toISOString(),
        custodyType: 'CAMPUS_SECURITY',
      });
    expect(foundRes.status).toBe(201);
    expect(foundRes.body.data.aiStatus).toBe('AI_RETRY_PENDING');
    const foundId = foundRes.body.data.report._id;

    // 2. Restore AI service handler and submit matching campus-wide lost report
    setAiFetchForTest(async (url, opts) => {
      const body = JSON.parse(opts.body);
      if (url.endsWith('/analyze')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            identifiedItemType: 'headphones',
            mainColor: 'black',
            brand: 'Sony',
            distinctiveVisualFeatures: ['gray pouch'],
            relevantKeywords: ['sony', 'black', 'headphones'],
            summary: `Analyzed ${body.category} report.`,
            analysisStatus: 'COMPLETED',
            degradedMode: false,
            degradedReason: null,
            provider: 'google-gemini',
            modelUsed: 'gemini-3.5-flash-lite',
          }),
        };
      }
      if (url.endsWith('/match')) {
        expect(body.candidates.some((c) => c.id === body.targetReport.id)).toBe(false);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            targetId: body.targetReport.id,
            totalCandidatesEvaluated: body.candidates.length,
            matches: body.candidates.map((c) => ({
              candidateId: c.id,
              candidateReportType: c.reportType,
              overallScore: 0.91,
              signalBreakdown: {
                categoryScore: 1,
                descriptionScore: 0.92,
                colorScore: 1,
                brandScore: 1,
                distinctiveFeaturesScore: 0.9,
                imageScore: null,
                spatioTemporalScore: 0.8,
              },
              explanation: ['Brand and color match (Sony, Black).'],
              summary: 'Potential match requiring verification.',
              claimStatus: 'POTENTIAL_MATCH_REQUIRES_VERIFICATION',
              requiresHumanVerification: true,
            })),
            degradedMode: false,
            provider: 'google-gemini',
            modelUsed: 'gemini-3.5-flash-lite',
          }),
        };
      }
      throw new Error(`Unexpected AI URL: ${url}`);
    });

    const lostRes = await request(app)
      .post('/api/v1/lost-reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Lost Black Sony Headphones',
        category: 'ELECTRONICS',
        brand: 'Sony',
        primaryColor: 'Black',
        description: 'Lost my black Sony WH-1000XM5 headphones inside gray pouch at library.',
        distinctiveFeatures: 'Gray carrying pouch',
        lastSeenLocation: 'NIAT Library',
        eventTimeStart: new Date().toISOString(),
      });
    expect(lostRes.status).toBe(201);
    expect(lostRes.body.data.aiStatus).toBe('COMPLETED');
    expect(lostRes.body.data.matchedCount).toBe(1);
    expect(lostRes.body.data.report.status).toBe('MATCH_FOUND');
    const lostId = lostRes.body.data.report._id;

    // 3. Retry AI on the earlier found report cleanly
    const retryRes = await request(app)
      .post(`/api/v1/found-reports/${foundId}/retry-ai`)
      .set('Authorization', `Bearer ${finderToken}`);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.aiStatus).toBe('COMPLETED');

    // 4. Verify match persisted as PENDING_REVIEW (not auto-confirmed) & notification emitted
    const matchesRes = await request(app)
      .get('/api/v1/matches')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.data).toHaveLength(1);
    expect(matchesRes.body.data[0].status).toBe('PENDING_REVIEW');

    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.some((n) => n.type === 'MATCH_FOUND')).toBe(true);

    // 5. Search & filter reports
    const searchRes = await request(app)
      .get('/api/v1/lost-reports?q=Sony&category=ELECTRONICS&scope=CAMPUS_WIDE')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data).toHaveLength(1);

    // 6. Unauthorized delete blocked (403); owner delete allowed (200)
    const forbiddenDel = await request(app)
      .delete(`/api/v1/lost-reports/${lostId}`)
      .set('Authorization', `Bearer ${finderToken}`);
    expect(forbiddenDel.status).toBe(403);

    const ownerDel = await request(app)
      .delete(`/api/v1/lost-reports/${lostId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerDel.status).toBe(200);
    expect(ownerDel.body.data.deleted).toBe(true);
  });

  it('completes full E2E lost-to-return lifecycle, browse privacy filtering, duplicate guard, and admin user management', async () => {
    const { res: ownerRes } = await registerUser({ email: 'e2e_owner@niat.edu', name: 'E2E Owner' });
    const { res: finderRes } = await registerUser({ email: 'e2e_finder@niat.edu', name: 'E2E Finder' });
    const ownerToken = ownerRes.body.data.token;
    const finderToken = finderRes.body.data.token;
    const ownerId = ownerRes.body.data.user.id;
    const finderId = finderRes.body.data.user.id;

    // Seed an admin user via register + promote in store
    const { res: adminReg } = await registerUser({ email: 'e2e_admin@niat.edu', name: 'E2E Admin' });
    await sbAdapter.from('users').update({ role: 'ADMIN' }).eq('id', adminReg.body.data.user.id);
    const adminToken = adminReg.body.data.token;

    // Admin creates event + safe handoff desk
    const ev = await request(app)
      .post('/api/v1/admin/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'NIAT Campus Expo',
        code: 'EXPO-E2E',
        venue: 'NIAT Auditorium',
        startTime: '2026-10-01T08:00:00Z',
        endTime: '2026-10-05T18:00:00Z',
        active: true,
      });
    expect(ev.status).toBe(201);
    const eventId = ev.body.data._id;

    const desk = await request(app)
      .post('/api/v1/admin/locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'NIAT Security Gate 1',
        zoneCode: 'GATE-1',
        building: 'Main Gate',
        isSafeHandoffDesk: true,
        active: true,
      });
    expect(desk.status).toBe(201);

    // Mock AI service for matching lost + found
    setAiFetchForTest(async (url, opts) => {
      const body = JSON.parse(opts.body);
      if (url.endsWith('/analyze')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            identifiedItemType: 'laptop sleeve',
            mainColor: 'navy',
            brand: 'Tomtoc',
            distinctiveVisualFeatures: ['red zipper'],
            relevantKeywords: ['tomtoc', 'navy', 'sleeve'],
            summary: 'Navy Tomtoc laptop sleeve.',
            analysisStatus: 'COMPLETED',
            degradedMode: false,
            provider: 'google-gemini',
          }),
        };
      }
      if (url.endsWith('/match')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            targetId: body.targetReport.id,
            matches: body.candidates.map((c) => ({
              candidateId: c.id,
              candidateReportType: c.reportType,
              overallScore: 0.94,
              signalBreakdown: {
                categoryScore: 1,
                descriptionScore: 0.95,
                colorScore: 1,
                brandScore: 1,
                distinctiveFeaturesScore: 0.9,
                imageScore: null,
                spatioTemporalScore: 0.85,
              },
              explanation: ['Navy Tomtoc sleeve with red zipper pull matches closely.'],
              claimStatus: 'POTENTIAL_MATCH_REQUIRES_VERIFICATION',
              requiresHumanVerification: true,
            })),
            degradedMode: false,
            provider: 'google-gemini',
          }),
        };
      }
      throw new Error(`Unexpected AI URL: ${url}`);
    });

    // Finder logs found item with confidential finderPrivateClue
    const foundRes = await request(app)
      .post('/api/v1/found-reports')
      .set('Authorization', `Bearer ${finderToken}`)
      .send({
        title: 'Found Navy Tomtoc Sleeve',
        category: 'ELECTRONICS',
        brand: 'Tomtoc',
        primaryColor: 'Navy',
        description: 'Found a navy Tomtoc 14-inch laptop sleeve with red zipper at Auditorium.',
        foundLocation: 'NIAT Auditorium Row C',
        eventTimeStart: new Date().toISOString(),
        custodyType: 'CAMPUS_SECURITY',
        custodyLocation: 'NIAT Security Gate 1',
        finderPrivateClue: 'Contains silver SanDisk 64GB flash drive inside',
        eventId,
      });
    expect(foundRes.status).toBe(201);

    // Duplicate submission guard triggers 409 within 15 seconds
    const dupFound = await request(app)
      .post('/api/v1/found-reports')
      .set('Authorization', `Bearer ${finderToken}`)
      .send({
        title: 'Found Navy Tomtoc Sleeve',
        category: 'ELECTRONICS',
        description: 'Duplicate accidental click test description.',
        foundLocation: 'NIAT Auditorium Row C',
        eventTimeStart: new Date().toISOString(),
      });
    expect(dupFound.status).toBe(409);
    expect(dupFound.body.error.code).toBe('DUPLICATE_SUBMISSION');

    // Browse found reports strips finderPrivateClue & filters by color/brand
    const browseFound = await request(app)
      .get('/api/v1/found-reports/browse?color=Navy&brand=Tomtoc')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(browseFound.status).toBe(200);
    expect(browseFound.body.data).toHaveLength(1);
    expect(browseFound.body.data[0].finderPrivateClue).toBeUndefined();

    // Owner files matching lost report -> AI creates candidate match (PENDING_REVIEW)
    const lostRes = await request(app)
      .post('/api/v1/lost-reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Lost Navy Tomtoc Sleeve',
        category: 'ELECTRONICS',
        brand: 'Tomtoc',
        primaryColor: 'Navy',
        description: 'Lost my navy Tomtoc sleeve with red zipper pull near Auditorium.',
        distinctiveFeatures: 'Red zipper pull and sticker inside',
        lastSeenLocation: 'NIAT Auditorium',
        eventTimeStart: new Date().toISOString(),
        privateProofNote: 'Silver SanDisk USB flash drive inside',
        eventId,
      });
    expect(lostRes.status).toBe(201);
    expect(lostRes.body.data.matchedCount).toBe(1);

    // Owner lists candidate matches & initiates ownership verification
    const ownerMatches = await request(app)
      .get('/api/v1/matches')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerMatches.status).toBe(200);
    expect(ownerMatches.body.data).toHaveLength(1);
    const matchId = ownerMatches.body.data[0]._id;

    // Update admin review test: initiate verification
    const initVerif = await request(app)
      .post('/api/v1/verifications/initiate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ matchId });
    expect(initVerif.status).toBe(201);
    const verifId = initVerif.body.data._id;
    const challenges = initVerif.body.data.challenges;
    expect(challenges.length).toBeGreaterThan(0);

    // Submit answers -> goes to NEEDS_HUMAN_REVIEW or VERIFIED; handle both cleanly
    const submitVerif = await request(app)
      .post(`/api/v1/verifications/${verifId}/submit`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        answers: challenges.map((c) => ({
          challengeId: c.challengeId,
          answer: 'Silver SanDisk 64GB USB flash drive inside pocket',
        })),
        secondaryProofNote: 'SanDisk USB',
      });
    expect(submitVerif.status).toBe(200);

    if (submitVerif.body.data.verdict !== 'VERIFIED') {
      const approveRes = await request(app)
        .post(`/api/v1/admin/reviews/${verifId}/resolve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'APPROVE', notes: 'Proof clue verified by desk admin' });
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.data.status).toBe('VERIFIED');
    }

    // Recovery setup + handoff code confirmation
    const setupRec = await request(app)
      .post(`/api/v1/recovery/${matchId}/setup`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        handoffMethod: 'CAMPUS_SECURITY_DESK',
        preferredLocation: 'NIAT Security Gate 1',
      });
    expect(setupRec.status).toBe(201);
    const sessionId = setupRec.body.data._id;
    const handoffCode = setupRec.body.data.handoffCodeDisplay;
    expect(handoffCode).toBeTruthy();

    const confirmRec = await request(app)
      .post(`/api/v1/recovery/${sessionId}/confirm-handoff`)
      .set('Authorization', `Bearer ${finderToken}`)
      .send({ handoffCode });
    expect(confirmRec.status).toBe(200);
    expect(confirmRec.body.data.status).toBe('COMPLETED');

    // Admin inspects returns, event activity, overview, and manages users
    const [returnsRes, activityRes, overviewRes, usersRes] = await Promise.all([
      request(app).get('/api/v1/admin/returns').set('Authorization', `Bearer ${adminToken}`),
      request(app).get(`/api/v1/admin/events/${eventId}/activity`).set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${adminToken}`),
      request(app).get('/api/v1/admin/users?q=E2E').set('Authorization', `Bearer ${adminToken}`),
    ]);
    expect(returnsRes.status).toBe(200);
    expect(returnsRes.body.data.some((r) => r._id === sessionId && r.status === 'COMPLETED')).toBe(true);
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.data.summary.lostCount).toBe(1);
    expect(activityRes.body.data.summary.foundCount).toBe(1);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.returnedItems).toBeGreaterThanOrEqual(1);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.data.length).toBeGreaterThanOrEqual(2);

    // Admin suspends finder account & verifies 403 on subsequent protected call
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${finderId}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.status).toBe('SUSPENDED');

    const blockedCall = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${finderToken}`);
    expect(blockedCall.status).toBe(403);
    expect(blockedCall.body.error.code).toBe('ACCOUNT_SUSPENDED');

    // Notifications check for owner lifecycle
    const ownerNotifs = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerNotifs.status).toBe(200);
    expect(ownerNotifs.body.data.some((n) => n.type === 'RECOVERY_UPDATE')).toBe(true);
    expect(ownerId).toBeTruthy();
  });
});
