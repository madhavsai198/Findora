import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse, type NextRequest } from 'next/server';
import { LOCAL_UPLOAD_ROOT } from '@/lib/server/storage';

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export async function GET(_req: NextRequest, context: { params: Promise<{ filename: string }> }) {
  try {
    const { filename } = await context.params;
    const safeName = path.basename(filename);
    const ext = path.extname(safeName).toLowerCase();
    const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';
    const fileBuffer = await fs.readFile(path.join(LOCAL_UPLOAD_ROOT, safeName));
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: 'Media file not found.' } },
      { status: 404 }
    );
  }
}
