import { createServerSupabase } from '@/lib/supabase/server';

/** Download a private storage image as a data URI for the PDF renderer (undefined if missing). */
export async function assetDataUri(path: string | null): Promise<string | undefined> {
  if (!path) return undefined;
  const supabase = await createServerSupabase();
  const { data } = await supabase.storage.from('assets').download(path);
  if (!data) return undefined;
  const type = path.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `data:${type};base64,${Buffer.from(await data.arrayBuffer()).toString('base64')}`;
}

export function pdfResponse(buf: Buffer, filename: string): Response {
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
