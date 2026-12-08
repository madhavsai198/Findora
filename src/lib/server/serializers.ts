/* eslint-disable @typescript-eslint/no-explicit-any */
import { getSupabase } from './db';

export function serializeAdminEvent(row: Record<string, any>) {
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    name: row.name,
    code: row.code,
    description: row.description || '',
    venue: row.venue,
    startTime: row.start_time,
    endTime: row.end_time,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function serializeAdminLocation(row: Record<string, any>) {
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    name: row.name,
    zoneCode: row.zone_code,
    building: row.building || '',
    instructions: row.instructions || '',
    isSafeHandoffDesk: row.is_safe_handoff_desk,
    active: row.active,
    eventId: row.event_id || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function serializeBelonging(row: Record<string, any>, eventMap: Map<string, any> | null = null) {
  const eventSummary = row.event_id && eventMap ? eventMap.get(row.event_id) || null : null;
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    ownerId: row.owner_id,
    title: row.title,
    category: row.category,
    brand: row.brand,
    model: row.model,
    primaryColor: row.primary_color,
    description: row.description,
    distinctiveFeatures: row.distinctive_features,
    campusLocation: row.campus_location,
    additionalInfo: row.additional_info,
    eventId: row.event_id || null,
    scope: row.event_id ? 'EVENT' : 'CAMPUS_WIDE',
    eventSummary,
    images: row.images || [],
    status: row.status,
    activeLostReportId: row.active_lost_report_id || null,
    privateProofSummary: {
      hasSerial: Boolean(row.private_serial_last4 || row.private_serial_hash),
      serialLast4: row.private_serial_last4 || '',
      hasHiddenMarks: Boolean(row.private_hidden_marks),
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function serializeLostReport(
  row: Record<string, any>,
  eventMap: Map<string, any> | null = null,
  { includePrivateMeta = true } = {}
) {
  const eventSummary = row.event_id && eventMap ? eventMap.get(row.event_id) || null : null;
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    reportType: 'LOST' as const,
    ...(includePrivateMeta ? { reporterId: row.reporter_id, belongingId: row.belonging_id || null } : {}),
    eventId: row.event_id || null,
    scope: row.event_id ? ('EVENT' as const) : ('CAMPUS_WIDE' as const),
    eventSummary,
    title: row.title,
    category: row.category,
    brand: row.brand,
    primaryColor: row.primary_color,
    description: row.description,
    distinctiveFeatures: row.distinctive_features,
    images: row.images || [],
    location: {
      label: row.location_label,
      zone: row.location_zone || '',
    },
    eventTimeStart: row.lost_at_start,
    eventTimeEnd: row.lost_at_end,
    ...(includePrivateMeta ? { hasPrivateProofNote: Boolean(row.private_proof_note) } : {}),
    status: row.status,
    investigationStatus: row.investigation_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function serializeFoundReport(
  row: Record<string, any>,
  {
    includeReporterMetadata = true,
    eventMap = null,
  }: { includeReporterMetadata?: boolean; eventMap?: Map<string, any> | null } = {}
) {
  const publicImages = (row.images || []).filter(
    (img: Record<string, any>) => includeReporterMetadata || img.visibility !== 'VERIFIED_ONLY'
  );
  const eventSummary = row.event_id && eventMap ? eventMap.get(row.event_id) || null : null;

  return {
    _id: row.id,
    campusId: row.campus_id || null,
    reportType: 'FOUND' as const,
    ...(includeReporterMetadata ? { reporterId: row.reporter_id } : {}),
    eventId: row.event_id || null,
    scope: row.event_id ? ('EVENT' as const) : ('CAMPUS_WIDE' as const),
    eventSummary,
    title: row.title,
    category: row.category,
    brand: row.brand,
    primaryColor: row.primary_color,
    description: row.description,
    additionalObservations: row.additional_observations,
    images: publicImages,
    location: {
      label: row.location_label,
      zone: row.location_zone || '',
    },
    eventTimeStart: row.found_at,
    custodyType: row.custody_type,
    custodyLocation: row.custody_location,
    ...(includeReporterMetadata
      ? { hasFinderPrivateClue: Boolean(row.finder_private_clue) }
      : {}),
    availableForFutureMatching: row.available_for_future_matching,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function serializeMatch(match: Record<string, any>) {
  const sb = getSupabase();

  const [{ data: found }, { data: lost }, { data: latestVerification }] = await Promise.all([
    sb.from('found_reports').select('*').eq('id', match.found_report_id).maybeSingle(),
    match.lost_report_id
      ? sb.from('lost_reports').select('*').eq('id', match.lost_report_id).maybeSingle()
      : Promise.resolve({ data: null }),
    sb
      .from('verifications')
      .select('verdict')
      .eq('match_id', match.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    _id: match.id,
    lostSourceType: match.lost_source_type,
    lostSourceId: match.lost_report_id || match.belonging_id || '',
    foundReportId: match.found_report_id,
    scores: match.scores || {},
    explanation: match.explanation || [],
    ambiguityGroupSize: match.ambiguity_group_size || 1,
    status: match.status,
    verificationStatus: latestVerification ? latestVerification.verdict : 'NOT_STARTED',
    foundSummary: found
      ? {
          title: found.title,
          category: found.category,
          locationLabel: found.location_label || '',
          foundAt: found.found_at,
          images: (found.images || []).filter(
            (img: Record<string, any>) => img.visibility !== 'VERIFIED_ONLY'
          ),
          custodyType: found.custody_type,
        }
      : undefined,
    lostSummary: lost
      ? {
          title: lost.title,
          category: lost.category,
          locationLabel: lost.location_label || '',
          lostAt: lost.lost_at_start,
        }
      : undefined,
    createdAt: match.created_at,
    updatedAt: match.updated_at,
  };
}

export function serializeRecovery(row: Record<string, any>, userId: string) {
  const isOwner = row.owner_id === userId;
  return {
    _id: row.id,
    matchId: row.match_id,
    handoffMethod: row.handoff_method,
    suggestedLocations: row.suggested_locations || [],
    scheduledWindow: row.scheduled_window,
    ...(isOwner ? { handoffCodeDisplay: row.handoff_code_display } : {}),
    status: row.status,
    messages: (row.messages || []).map((m: Record<string, any>) => ({
      senderRole: m.senderRole,
      body: m.body,
      sentAt: m.sentAt,
    })),
    completedAt: row.completed_at,
    updatedAt: row.updated_at,
  };
}

export function sanitizeVerification(row: Record<string, any>) {
  return {
    _id: row.id,
    matchId: row.match_id,
    attemptNumber: row.attempt_number,
    challenges: (row.challenges || []).map((c: Record<string, any>) => ({
      challengeId: c.challengeId,
      question: c.question,
      claimantAnswer: c.claimantAnswer || '',
    })),
    verdict: row.verdict,
    neverImageOnlyChecked: row.never_image_only_checked,
    updatedAt: row.updated_at,
  };
}
