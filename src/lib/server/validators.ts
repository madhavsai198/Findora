import { z } from 'zod';

export const ITEM_CATEGORIES = [
  'ELECTRONICS',
  'WALLET_ID',
  'KEYS',
  'BAG',
  'ACCESSORIES',
  'DOCUMENTS',
  'OTHER',
] as const;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().email('Please provide a valid email address.').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  campusZone: z.string().trim().max(120).optional().default(''),
  phoneMasked: z.string().trim().max(30).optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').toLowerCase(),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100).optional(),
  campusZone: z.string().trim().max(120).optional(),
  phoneMasked: z.string().trim().max(30).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.').toLowerCase(),
});

const categoryEnum = z.enum(ITEM_CATEGORIES);
const optionalUuid = z
  .union([z.string().trim().uuid(), z.literal(''), z.null()])
  .optional()
  .transform((val) => (!val ? null : val));

export const createBelongingSchema = z.object({
  title: z.string().trim().min(3, 'Item name must be at least 3 characters.').max(140),
  category: categoryEnum,
  brand: z.string().trim().max(80).optional().default(''),
  model: z.string().trim().max(80).optional().default(''),
  primaryColor: z.string().trim().min(1, 'Primary color is required.').max(60),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(2000),
  distinctiveFeatures: z.string().trim().min(2, 'Distinctive features are required.').max(500),
  campusLocation: z.string().trim().min(2, 'Campus or event location is required.').max(160),
  additionalInfo: z.string().trim().max(500).optional().default(''),
  privateSerialLast4: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{3,8}$/, 'Serial suffix must be 3–8 alphanumeric characters.')
    .optional()
    .or(z.literal(''))
    .default(''),
  privateProofMark: z.string().trim().max(500).optional().default(''),
  eventId: optionalUuid,
  eventLocationId: optionalUuid,
});

export const updateBelongingSchema = createBelongingSchema.partial();

export const createLostReportSchema = z.object({
  belongingId: optionalUuid,
  title: z.string().trim().min(3, 'Item name must be at least 3 characters.').max(140),
  category: categoryEnum,
  brand: z.string().trim().max(80).optional().default(''),
  primaryColor: z.string().trim().min(1, 'Color is required.').max(60),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(2000),
  distinctiveFeatures: z.string().trim().min(2, 'Distinctive features are required.').max(500),
  lastSeenLocation: z.string().trim().min(2, 'Last-seen location is required.').max(160),
  campusZone: z.string().trim().max(80).optional().default(''),
  eventTimeStart: z.coerce.date({ invalid_type_error: 'Valid approximate lost date/time is required.' }),
  eventTimeEnd: z.coerce.date().optional().nullable(),
  privateProofNote: z.string().trim().max(500).optional().default(''),
  eventId: optionalUuid,
  eventLocationId: optionalUuid,
});

export const updateLostReportSchema = createLostReportSchema.partial();

export const createFoundReportSchema = z.object({
  title: z.string().trim().min(3, 'Item name or label must be at least 3 characters.').max(140),
  category: categoryEnum,
  brand: z.string().trim().max(80).optional().default(''),
  primaryColor: z.string().trim().max(60).optional().default(''),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(2000),
  additionalObservations: z.string().trim().max(1000).optional().default(''),
  foundLocation: z.string().trim().min(2, 'Found location is required.').max(160),
  campusZone: z.string().trim().max(80).optional().default(''),
  eventTimeStart: z.coerce.date({ invalid_type_error: 'Valid found date/time is required.' }),
  custodyType: z.enum(['WITH_FINDER', 'CAMPUS_SECURITY', 'HELP_DESK']).optional().default('WITH_FINDER'),
  custodyLocation: z.string().trim().max(160).optional().default(''),
  finderPrivateClue: z.string().trim().max(500).optional().default(''),
  eventId: optionalUuid,
  eventLocationId: optionalUuid,
});

export const updateFoundReportSchema = createFoundReportSchema.partial();

export const createEventSchema = z
  .object({
    name: z.string().trim().min(2, 'Event name must be at least 2 characters.').max(140),
    code: z
      .string()
      .trim()
      .min(2, 'Event code must be at least 2 characters.')
      .max(40)
      .transform((v) => v.toUpperCase()),
    description: z.string().trim().max(500).optional().default(''),
    venue: z.string().trim().min(2, 'Venue is required.').max(160),
    startTime: z.coerce.date({ invalid_type_error: 'Valid start time is required.' }),
    endTime: z.coerce.date({ invalid_type_error: 'Valid end time is required.' }),
    active: z.boolean().optional().default(true),
    campusId: optionalUuid,
  })
  .refine((data) => data.endTime >= data.startTime, {
    message: 'Event end time must be on or after start time.',
    path: ['endTime'],
  });

export const updateEventSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase())
    .optional(),
  description: z.string().trim().max(500).optional(),
  venue: z.string().trim().min(2).max(160).optional(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  active: z.boolean().optional(),
});

export const toggleEventStatusSchema = z.object({
  active: z.boolean(),
});

export const createLocationSchema = z.object({
  name: z.string().trim().min(2, 'Location name is required.').max(140),
  zoneCode: z
    .string()
    .trim()
    .min(2, 'Zone code is required.')
    .max(40)
    .transform((v) => v.toUpperCase()),
  building: z.string().trim().max(120).optional().default(''),
  instructions: z.string().trim().max(500).optional().default(''),
  isSafeHandoffDesk: z.boolean().optional().default(true),
  active: z.boolean().optional().default(true),
  eventId: optionalUuid,
  campusId: optionalUuid,
});

export const updateLocationSchema = createLocationSchema.partial();

export const createCampusSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(100),
  fullName: z.string().trim().min(2).max(160),
  domain: z.string().trim().max(120).optional().default(''),
  isActive: z.boolean().optional().default(true),
  isDefault: z.boolean().optional().default(false),
});

export const submitVerificationSchema = z.object({
  answers: z
    .array(
      z.object({
        challengeId: z.string().trim().min(1),
        answer: z.string().trim().min(1, 'Answer cannot be empty.').max(500),
      })
    )
    .min(1, 'At least one verification answer is required.'),
  secondaryProofNote: z.string().trim().max(500).optional().default(''),
});

export const setupRecoverySchema = z.object({
  handoffMethod: z.enum(['CAMPUS_SECURITY_DESK', 'PUBLIC_MEETUP', 'HELPDESK_PICKUP']),
  preferredLocation: z.string().trim().min(2).max(160),
  scheduledStart: z.coerce.date().optional(),
});

export const recoveryMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty.').max(500),
});

export const confirmHandoffSchema = z.object({
  handoffCode: z.string().trim().min(4).max(20),
});

export const adminResolveReviewSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'ESCALATE']),
  notes: z.string().trim().max(500).optional().default(''),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(['USER', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

export const updateReportStatusSchema = z.object({
  status: z.enum([
    'OPEN',
    'MATCH_FOUND',
    'VERIFYING',
    'RECOVERY_IN_PROGRESS',
    'RESOLVED',
    'CANCELLED',
    'WITHDRAWN',
  ]),
  notes: z.string().trim().max(500).optional().default(''),
});

export function formDataToObject(formData: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === 'string') {
      obj[key] = value;
    }
  });
  return obj;
}
