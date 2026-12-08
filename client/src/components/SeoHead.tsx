import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface RouteSeoMeta {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string) {
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', url);
}

export function RouteSeoManager() {
  const location = useLocation();
  const { campus } = useAuth();

  useEffect(() => {
    const campusName = campus?.name || 'NIAT';
    const path = location.pathname;

    const ROUTE_META: Record<string, RouteSeoMeta> = {
      '/': {
        title: `FINDORA (${campusName}) – AI-Powered Lost & Found Detective`,
        description: `Every Lost Item Has a Way Back. Register belongings, report lost or found items across ${campusName} and live campus events, and verify ownership safely.`,
        robots: 'index, follow',
      },
      '/about': {
        title: `About Findora | ${campusName} Lost & Found`,
        description: `Learn how Findora supports campus-wide and multi-event Lost & Found recovery at ${campusName} with Gemini Vision and privacy-first verification.`,
        robots: 'index, follow',
      },
      '/how-it-works': {
        title: `How It Works | FINDORA (${campusName})`,
        description: `Understand Findora's five-step Lost & Found workflow: item vault, AI matching, private proof challenges, and safe campus desk handoff.`,
        robots: 'index, follow',
      },
      '/login': {
        title: `Sign In | FINDORA (${campusName})`,
        description: `Sign in to your FINDORA account at ${campusName} to manage belongings, active reports, and ownership verifications.`,
        robots: 'index, follow',
      },
      '/register': {
        title: `Create Account | FINDORA (${campusName})`,
        description: `Create a FINDORA account at ${campusName} to pre-register valuables and track lost or found investigations.`,
        robots: 'index, follow',
      },
      '/forgot-password': {
        title: `Reset Password | FINDORA (${campusName})`,
        description: `Request password reset instructions for your FINDORA account at ${campusName}.`,
        robots: 'index, follow',
      },
      '/dashboard': {
        title: `User Dashboard | FINDORA (${campusName})`,
        description: 'View registered belongings, lost reports, found reports, possible matches, and notifications.',
        robots: 'noindex, nofollow',
      },
      '/register-item': {
        title: `Register a Belonging | FINDORA (${campusName})`,
        description: 'Pre-register personal belongings with private ownership proof clues before anything goes missing.',
        robots: 'noindex, nofollow',
      },
      '/report-lost': {
        title: `Report a Lost Item | FINDORA (${campusName})`,
        description: 'Submit a campus-wide or event-linked lost item report to start investigation and matching.',
        robots: 'noindex, nofollow',
      },
      '/report-found': {
        title: `Report a Found Item | FINDORA (${campusName})`,
        description: 'Log photographs, discovery context, and private verification clues for a found item.',
        robots: 'noindex, nofollow',
      },
      '/investigations': {
        title: `AI Match Investigation | FINDORA (${campusName})`,
        description: 'Inspect candidate matches, matching signal breakdowns, and complete ownership verification.',
        robots: 'noindex, nofollow',
      },
      '/my-reports': {
        title: `My Reports & Belongings | FINDORA (${campusName})`,
        description: 'Manage pre-registered belongings, lost reports, and found reports.',
        robots: 'noindex, nofollow',
      },
      '/notifications': {
        title: `Notifications | FINDORA (${campusName})`,
        description: 'Real-time match alerts, verification prompts, and recovery handoff notifications.',
        robots: 'noindex, nofollow',
      },
      '/profile': {
        title: `Profile & Settings | FINDORA (${campusName})`,
        description: 'Manage your campus zone, notification preferences, and trust metrics.',
        robots: 'noindex, nofollow',
      },
      '/recovery': {
        title: `Recovery Status & Safe Handoff | FINDORA (${campusName})`,
        description: 'Coordinate verified item returns at configured safe handoff desks with one-time codes.',
        robots: 'noindex, nofollow',
      },
      '/lost-items': {
        title: `Lost Items Directory | FINDORA (${campusName})`,
        description: `Search and filter open campus-wide and event-specific lost item reports at ${campusName}.`,
        robots: 'noindex, nofollow',
      },
      '/found-items': {
        title: `Found Items Directory | FINDORA (${campusName})`,
        description: `Browse sanitized found item listings at ${campusName} with private proof protection.`,
        robots: 'noindex, nofollow',
      },
      '/admin': {
        title: `Admin Overview | FINDORA (${campusName})`,
        description: 'Platform-wide statistics, pending reviews, and audit logs.',
        robots: 'noindex, nofollow',
      },
      '/admin/users': {
        title: `User Management | FINDORA (${campusName})`,
        description: 'Manage campus user roles, accounts, and access status.',
        robots: 'noindex, nofollow',
      },
      '/admin/reports': {
        title: `Reports & Analytics | FINDORA (${campusName})`,
        description: 'Manage lost reports, found reports, completed returns, and platform analytics.',
        robots: 'noindex, nofollow',
      },
      '/admin/reviews': {
        title: `Moderation & Disputes | FINDORA (${campusName})`,
        description: 'Manage flagged reports, ambiguous matches, and disputed ownership claims.',
        robots: 'noindex, nofollow',
      },
      '/admin/events-locations': {
        title: `Events & Safe Handoff Desks | FINDORA (${campusName})`,
        description: 'Create and manage multiple events, safe handoff desks, and campus deployment settings.',
        robots: 'noindex, nofollow',
      },
    };

    const matchedMeta =
      ROUTE_META[path] ||
      (path.startsWith('/items/')
        ? {
            title: `Item Details | FINDORA (${campusName})`,
            description: 'Inspect belonging or report metadata with private proof protection.',
            robots: 'noindex, nofollow' as const,
          }
        : path.startsWith('/verification/')
          ? {
              title: `Ownership Verification | FINDORA (${campusName})`,
              description: 'Complete non-visual ownership challenges before safe handoff begins.',
              robots: 'noindex, nofollow' as const,
            }
          : {
              title: `Page Not Found | FINDORA (${campusName})`,
              description: 'The requested FINDORA page could not be found.',
              robots: 'noindex, nofollow' as const,
            });

    document.title = matchedMeta.title;
    upsertMetaTag('name', 'description', matchedMeta.description);
    upsertMetaTag('name', 'robots', matchedMeta.robots);
    upsertMetaTag('property', 'og:title', matchedMeta.title);
    upsertMetaTag('property', 'og:description', matchedMeta.description);
    upsertMetaTag('name', 'twitter:title', matchedMeta.title);
    upsertMetaTag('name', 'twitter:description', matchedMeta.description);

    const canonicalUrl = `${window.location.origin}${path}`;
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertCanonical(canonicalUrl);
  }, [location.pathname, campus?.name]);

  return null;
}
