// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { createSupabaseTestAdapter } from './helpers/supabaseTestAdapter';
import { setSupabaseClientForTest } from '@/lib/server/db';
import { setAiPipelineHooksForTest, runAnalyzePipeline, runMatchingPipeline } from '@/lib/server/ai/investigator';

import { GET as healthGet } from '@/app/api/v1/health/route';
import { GET as campusConfigGet } from '@/app/api/v1/config/campus/route';
import { POST as registerPost } from '@/app/api/v1/auth/register/route';
import { POST as loginPost } from '@/app/api/v1/auth/login/route';
import { POST as logoutPost } from '@/app/api/v1/auth/logout/route';
import { GET as meGet } from '@/app/api/v1/auth/me/route';
import { POST as belongingsPost, GET as belongingsGet } from '@/app/api/v1/belongings/route';
import { POST as lostPost } from '@/app/api/v1/lost-reports/route';
import { GET as lostBrowseGet } from '@/app/api/v1/lost-reports/browse/route';
import { POST as foundPost } from '@/app/api/v1/found-reports/route';
import { GET as foundBrowseGet } from '@/app/api/v1/found-reports/browse/route';
import { GET as matchesGet } from '@/app/api/v1/matches/route';
import { POST as verifInitiatePost } from '@/app/api/v1/verifications/initiate/route';
import { POST as verifSubmitPost } from '@/app/api/v1/verifications/[verificationId]/submit/route';
import { POST as recoverySetupPost } from '@/app/api/v1/recovery/[id]/setup/route';
import { POST as recoveryMessagePost } from '@/app/api/v1/recovery/[id]/messages/route';
import { POST as recoveryConfirmPost } from '@/app/api/v1/recovery/[id]/confirm-handoff/route';
import { GET as adminOverviewGet } from '@/app/api/v1/admin/overview/route';
import { POST as adminEventsPost } from '@/app/api/v1/admin/events/route';
import { POST as adminResolveReviewPost } from '@/app/api/v1/admin/reviews/[reviewId]/resolve/route';
import { PATCH as adminUserRolePatch } from '@/app/api/v1/admin/users/[id]/role/route';

function makeJsonReq(url: string, method: string, body?: unknown, token?: string) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function makeFormReq(url: string, fields: Record<string, string>, token?: string) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  const headers = new Headers();
  if (token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(url, {
    method: 'POST',
    headers,
    body: fd,
  });
}

describe('FINDORA Next.js API Route Handlers & Security E2E', () => {
  const mockSb = createSupabaseTestAdapter();

  beforeAll(() => {
    process.env.JWT_SECRET = 'test_jwt_secret_minimum_32_characters_long_12345';
    process.env.INTERNAL_API_SECRET = 'test_internal_secret_minimum_32_chars_12345';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
    setSupabaseClientForTest(mockSb);
  });

  beforeEach(() => {
    mockSb.__reset();
    setAiPipelineHooksForTest(null);
  });

  async function createUserAndLogin(email: string, name: string, role: 'USER' | 'ADMIN' = 'USER') {
    const regRes = await registerPost(
      makeJsonReq('http://localhost/api/v1/auth/register', 'POST', {
        name,
        email,
        password: 'Password123!',
        campusZone: 'Academic Block A',
      })
    );
    const regJson = await regRes.json();
    expect(regRes.status).toBe(201);
    const userId = regJson.data.user.id;

    if (role === 'ADMIN') {
      // Elevate inside test store directly, then re-login for ADMIN token claim
      await (mockSb.from('users').update({ role: 'ADMIN' }).eq('id', userId).execute());
      const loginRes = await loginPost(
        makeJsonReq('http://localhost/api/v1/auth/login', 'POST', {
          email,
          password: 'Password123!',
        })
      );
      const loginJson = await loginRes.json();
      return { token: loginJson.data.token as string, userId };
    }

    return { token: regJson.data.token as string, userId };
  }

  it('returns NIAT campus config and health status cleanly', async () => {
    const hRes = await healthGet(new NextRequest('http://localhost/api/v1/health?probe=false'));
    const hJson = await hRes.json();
    expect(hRes.status).toBe(200);
    expect(hJson.data.campus).toBe('NIAT');

    const cRes = await campusConfigGet(new NextRequest('http://localhost/api/v1/config/campus'));
    const cJson = await cRes.json();
    expect(cRes.status).toBe(200);
    expect(cJson.data.campus.code).toBe('NIAT');
  });

  it('enforces token revocation on logout and blocks suspended accounts', async () => {
    const { token, userId } = await createUserAndLogin('alice@niat.edu', 'Alice');
    const admin = await createUserAndLogin('admin@niat.edu', 'Admin', 'ADMIN');

    const meOk = await meGet(makeJsonReq('http://localhost/api/v1/auth/me', 'GET', undefined, token));
    expect(meOk.status).toBe(200);

    const outRes = await logoutPost(
      makeJsonReq('http://localhost/api/v1/auth/logout', 'POST', {}, token)
    );
    expect(outRes.status).toBe(200);

    const meRevoked = await meGet(
      makeJsonReq('http://localhost/api/v1/auth/me', 'GET', undefined, token)
    );
    expect(meRevoked.status).toBe(401);

    // Suspend user via admin endpoint
    const susRes = await adminUserRolePatch(
      makeJsonReq(
        `http://localhost/api/v1/admin/users/${userId}/role`,
        'PATCH',
        { status: 'SUSPENDED' },
        admin.token
      ),
      { params: Promise.resolve({ id: userId }) }
    );
    expect(susRes.status).toBe(200);

    const suspendedLogin = await loginPost(
      makeJsonReq('http://localhost/api/v1/auth/login', 'POST', {
        email: 'alice@niat.edu',
        password: 'Password123!',
      })
    );
    expect(suspendedLogin.status).toBe(403);
  });

  it('enforces RBAC so standard users receive 403 on admin routes', async () => {
    const { token } = await createUserAndLogin('student@niat.edu', 'Student');
    const res = await adminOverviewGet(
      makeJsonReq('http://localhost/api/v1/admin/overview', 'GET', undefined, token)
    );
    expect(res.status).toBe(403);
  });

  it('redacts private proof clues from public browse feeds', async () => {
    const finder = await createUserAndLogin('finder@niat.edu', 'Finder');
    const owner = await createUserAndLogin('owner@niat.edu', 'Owner');

    const foundRes = await foundPost(
      makeFormReq(
        'http://localhost/api/v1/found-reports',
        {
          title: 'Matte Black Sony Headphones',
          category: 'ELECTRONICS',
          brand: 'Sony',
          primaryColor: 'Black',
          description: 'Found near central library study pods inside dark case.',
          foundLocation: 'Central Library 2nd Floor',
          eventTimeStart: new Date().toISOString(),
          custodyType: 'WITH_FINDER',
          finderPrivateClue: 'Tiny golden sticker inside right earpad',
        },
        finder.token
      )
    );
    expect(foundRes.status).toBe(201);

    const browseRes = await foundBrowseGet(
      makeJsonReq('http://localhost/api/v1/found-reports/browse', 'GET', undefined, owner.token)
    );
    const browseJson = await browseRes.json();
    expect(browseRes.status).toBe(200);
    expect(browseJson.data.length).toBe(1);
    expect(browseJson.data[0].finderPrivateClue).toBeUndefined();
    expect(JSON.stringify(browseJson.data[0])).not.toContain('golden sticker');

    const lostRes = await lostPost(
      makeFormReq(
        'http://localhost/api/v1/lost-reports',
        {
          title: 'Sony WH-1000XM5',
          category: 'ELECTRONICS',
          brand: 'Sony',
          primaryColor: 'Black',
          description: 'Lost wireless headphones at library study pod.',
          distinctiveFeatures: 'Gold emblem under earpad cushion',
          lastSeenLocation: 'Central Library',
          eventTimeStart: new Date().toISOString(),
          privateProofNote: 'Serial ends 992K',
        },
        owner.token
      )
    );
    expect(lostRes.status).toBe(201);

    const lostBrowseRes = await lostBrowseGet(
      makeJsonReq('http://localhost/api/v1/lost-reports/browse', 'GET', undefined, finder.token)
    );
    const lostBrowseJson = await lostBrowseRes.json();
    expect(lostBrowseRes.status).toBe(200);
    expect(JSON.stringify(lostBrowseJson.data[0])).not.toContain('992K');
  });

  it('supports multi-event isolation and belonging pre-registration', async () => {
    const admin = await createUserAndLogin('admin2@niat.edu', 'Admin Two', 'ADMIN');
    const student = await createUserAndLogin('stud2@niat.edu', 'Student Two');

    const evRes = await adminEventsPost(
      makeJsonReq(
        'http://localhost/api/v1/admin/events',
        'POST',
        {
          name: 'NIAT Hackathon',
          code: 'HACK26',
          venue: 'Main Auditorium',
          startTime: new Date().toISOString(),
          endTime: new Date(Date.now() + 86400000).toISOString(),
        },
        admin.token
      )
    );
    expect(evRes.status).toBe(201);
    const eventId = (await evRes.json()).data._id;

    const belRes = await belongingsPost(
      makeFormReq(
        'http://localhost/api/v1/belongings',
        {
          title: 'Silver MacBook Pro',
          category: 'ELECTRONICS',
          brand: 'Apple',
          primaryColor: 'Silver',
          description: 'Work laptop taken to hackathon desk.',
          distinctiveFeatures: 'Blue hex sticker on top lid',
          campusLocation: 'Main Auditorium',
          eventId,
        },
        student.token
      )
    );
    expect(belRes.status).toBe(201);

    const listBelRes = await belongingsGet(
      makeJsonReq('http://localhost/api/v1/belongings', 'GET', undefined, student.token)
    );
    const belJson = await listBelRes.json();
    expect(belJson.data.length).toBe(1);
    expect(belJson.data[0].eventId).toBe(eventId);
  });

  it('runs deterministic TypeScript AI analyzer & matcher fallback cleanly', async () => {
    delete process.env.GEMINI_API_KEY;
    const analyzed = await runAnalyzePipeline({
      reportType: 'LOST',
      title: 'Blue Denim Backpack',
      category: 'BAG',
      description: 'Lost blue canvas backpack with brass pin badge and hidden zip pocket.',
    });
    expect(analyzed.degradedMode).toBe(true);
    expect((analyzed.mainColor || '').toLowerCase()).toBe('blue');

    const matched = await runMatchingPipeline({
      targetReport: {
        id: 'r1',
        reportType: 'LOST',
        title: 'Blue Denim Backpack',
        category: 'BAG',
        primaryColor: 'blue',
        description: 'Lost blue canvas backpack with brass pin badge near cafeteria.',
        locationLabel: 'Cafeteria Block',
        timestamp: new Date().toISOString(),
      },
      candidates: [
        {
          id: 'r2',
          reportType: 'FOUND',
          title: 'Found Blue Canvas Bag',
          category: 'BAG',
          primaryColor: 'blue',
          description: 'Found blue denim backpack with brass badge left outside cafeteria.',
          locationLabel: 'Cafeteria Block',
          timestamp: new Date().toISOString(),
        },
      ],
    });
    expect(matched.matches.length).toBe(1);
    expect(matched.matches[0].overallScore).toBeGreaterThan(0.5);
  });

  it('handles full E2E lost -> found -> match -> verification -> admin approval -> safe recovery handoff', async () => {
    const admin = await createUserAndLogin('sec-admin@niat.edu', 'Security Admin', 'ADMIN');
    const owner = await createUserAndLogin('real-owner@niat.edu', 'Real Owner');
    const finder = await createUserAndLogin('honest-finder@niat.edu', 'Honest Finder');

    const foundRes = await foundPost(
      makeFormReq(
        'http://localhost/api/v1/found-reports',
        {
          title: 'Apple Watch Series 9',
          category: 'ACCESSORIES',
          brand: 'Apple',
          primaryColor: 'Midnight',
          description: 'Found black Apple Watch outside Seminar Hall 2.',
          foundLocation: 'Seminar Hall 2',
          eventTimeStart: new Date().toISOString(),
          custodyType: 'CAMPUS_SECURITY',
          custodyLocation: 'Main Gate Desk',
          finderPrivateClue: 'Braided solo loop strap with scratch on crown',
        },
        finder.token
      )
    );
    expect(foundRes.status).toBe(201);

    const lostRes = await lostPost(
      makeFormReq(
        'http://localhost/api/v1/lost-reports',
        {
          title: 'Apple Watch Series 9',
          category: 'ACCESSORIES',
          brand: 'Apple',
          primaryColor: 'Midnight',
          description: 'Lost midnight Apple Watch near Seminar Hall 2 after lecture.',
          distinctiveFeatures: 'Braided loop strap and small crown scratch',
          lastSeenLocation: 'Seminar Hall 2',
          eventTimeStart: new Date().toISOString(),
          privateProofNote: 'Health card contact says NIAT-99',
        },
        owner.token
      )
    );
    const lostJson = await lostRes.json();
    expect(lostRes.status).toBe(201);
    expect(lostJson.data.matchedCount).toBeGreaterThan(0);

    const matchesRes = await matchesGet(
      makeJsonReq('http://localhost/api/v1/matches', 'GET', undefined, owner.token)
    );
    const matchesJson = await matchesRes.json();
    expect(matchesJson.data.length).toBeGreaterThan(0);
    const matchId = matchesJson.data[0]._id;

    const initRes = await verifInitiatePost(
      makeJsonReq(
        'http://localhost/api/v1/verifications/initiate',
        'POST',
        { matchId },
        owner.token
      )
    );
    expect(initRes.status).toBe(201);
    const initJson = await initRes.json();
    const verificationId = initJson.data._id;

    const submitRes = await verifSubmitPost(
      makeJsonReq(
        `http://localhost/api/v1/verifications/${verificationId}/submit`,
        'POST',
        {
          answers: initJson.data.challenges.map((c: { challengeId: string }) => ({
            challengeId: c.challengeId,
            answer: 'Braided solo loop strap and scratch on crown',
          })),
          secondaryProofNote: 'Purchased Oct 2024',
        },
        owner.token
      ),
      { params: Promise.resolve({ verificationId }) }
    );
    const submitJson = await submitRes.json();
    expect(submitRes.status).toBe(200);
    expect(submitJson.data.verdict).toBe('NEEDS_HUMAN_REVIEW');
    expect(submitJson.data.neverImageOnlyChecked).toBe(true);

    // Admin approves ownership verification review
    const approveRes = await adminResolveReviewPost(
      makeJsonReq(
        `http://localhost/api/v1/admin/reviews/${verificationId}/resolve`,
        'POST',
        { decision: 'APPROVE', notes: 'Confirmed ownership clues match' },
        admin.token
      ),
      { params: Promise.resolve({ reviewId: verificationId }) }
    );
    expect(approveRes.status).toBe(200);

    // Setup recovery session
    const recRes = await recoverySetupPost(
      makeJsonReq(
        `http://localhost/api/v1/recovery/${matchId}/setup`,
        'POST',
        {
          handoffMethod: 'CAMPUS_SECURITY_DESK',
          preferredLocation: 'Main Gate Desk',
          scheduledStart: new Date(Date.now() + 3600000).toISOString(),
        },
        owner.token
      ),
      { params: Promise.resolve({ id: matchId }) }
    );
    expect(recRes.status).toBe(201);
    const recJson = await recRes.json();
    const sessionId = recJson.data._id;
    const handoffCode = recJson.data.handoffCodeDisplay;
    expect(handoffCode).toBeTruthy();

    // Send recovery message
    const msgRes = await recoveryMessagePost(
      makeJsonReq(
        `http://localhost/api/v1/recovery/${sessionId}/messages`,
        'POST',
        { body: 'Arriving at Main Gate Desk in 10 minutes.' },
        owner.token
      ),
      { params: Promise.resolve({ id: sessionId }) }
    );
    expect(msgRes.status).toBe(200);

    // Confirm handoff using one-time code
    const confirmRes = await recoveryConfirmPost(
      makeJsonReq(
        `http://localhost/api/v1/recovery/${sessionId}/confirm-handoff`,
        'POST',
        { handoffCode },
        finder.token
      ),
      { params: Promise.resolve({ id: sessionId }) }
    );
    const confirmJson = await confirmRes.json();
    expect(confirmRes.status).toBe(200);
    expect(confirmJson.data.status).toBe('COMPLETED');
  });

  it('propagates simulated Supabase failures cleanly with structured JSON error', async () => {
    mockSb.__setSimulatedError({ code: '57P03', message: 'Database connection temporarily paused' });
    const res = await campusConfigGet(new NextRequest('http://localhost/api/v1/config/campus'));
    expect(res.status).toBe(500);
  });
});
