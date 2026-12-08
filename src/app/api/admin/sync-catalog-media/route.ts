import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getServiceRoleClient, requireAdminUser } from '@/lib/auth/server-auth';

export async function POST() {
  return handleSyncCatalogMedia();
}

export async function GET() {
  return handleSyncCatalogMedia();
}

async function handleSyncCatalogMedia() {
  const auth = await requireAdminUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const supabase = getServiceRoleClient();
    const results: any[] = [];

    const { data: buckets } = await supabase.storage.listBuckets();
    const hasBucket = buckets?.some((b) => b.name === 'product-media');
    if (!hasBucket) {
      await supabase.storage.createBucket('product-media', { public: true });
    }

    // Dynamically load products from database instead of hardcoded product IDs
    const { data: products, error: prodErr } = await supabase
      .from('products')
      .select('id, slug, model_name');

    if (prodErr) {
      return NextResponse.json({ error: prodErr.message }, { status: 500 });
    }

    const mediaDir = path.join(process.cwd(), 'public', 'products', 'real');
    if (!fs.existsSync(mediaDir)) {
      return NextResponse.json({
        success: true,
        message: 'No local product media directory found; nothing to sync.',
        results: [],
      });
    }

    const availableFiles = fs.readdirSync(mediaDir);

    for (const product of products || []) {
      const normalizedSlug = (product.slug || '').replace(/-/g, '_');
      const matchedFile = availableFiles.find((f) => {
        const base = f.replace(/\.[^.]+$/, '').toLowerCase();
        return base === normalizedSlug.toLowerCase() || base === (product.slug || '').toLowerCase();
      });

      if (!matchedFile) {
        results.push({ id: product.id, model: product.model_name, status: 'skipped_no_local_file' });
        continue;
      }

      const filePath = path.join(mediaDir, matchedFile);
      const fileBuffer = fs.readFileSync(filePath);
      const storagePath = `products/real/${matchedFile}`;
      const ext = path.extname(matchedFile).toLowerCase();
      const contentType =
        ext === '.svg'
          ? 'image/svg+xml'
          : ext === '.webp'
          ? 'image/webp'
          : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : 'image/png';

      const { error: uploadError } = await supabase.storage
        .from('product-media')
        .upload(storagePath, fileBuffer, {
          contentType,
          upsert: true,
        });

      if (uploadError) {
        results.push({ file: matchedFile, error: uploadError.message });
        continue;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from('product-media').getPublicUrl(storagePath);

      const { error: pError } = await supabase
        .from('products')
        .update({ hero_image_url: publicUrl })
        .eq('id', product.id);

      const { error: pmError } = await supabase
        .from('product_media')
        .update({ url: publicUrl })
        .eq('product_id', product.id)
        .eq('is_featured', true);

      results.push({
        file: matchedFile,
        status: 'uploaded',
        publicUrl,
        productUpdated: !pError,
        mediaUpdated: !pmError,
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Local product media synced dynamically against database products.',
      results,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Sync error' }, { status: 500 });
  }
}
