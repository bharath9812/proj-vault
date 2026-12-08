import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { requireAuthenticatedUser } from '@/lib/auth/server-auth';

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const candidatePaths = [
      path.join(process.cwd(), 'temp-project-data', 'drawio_file.xml'),
      path.join(process.cwd(), 'src', 'drawio_file.xml'),
    ];

    for (const filePath of candidatePaths) {
      if (fs.existsSync(filePath)) {
        const xmlContent = fs.readFileSync(filePath, 'utf8');
        return new NextResponse(xmlContent, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml',
            'Cache-Control': 'private, max-age=3600',
          },
        });
      }
    }

    return NextResponse.json({ error: 'Diagram file not found' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'Failed to read drawio file' }, { status: 500 });
  }
}
