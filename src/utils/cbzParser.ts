/**
 * Lightweight browser-native CBZ (ZIP) image extractor using the Web Compression Streams API.
 * Supports STORED (0) and DEFLATE (8) entries without external dependencies.
 */

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif)$/i;

function getMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/jpeg';
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  await writer.write(copy);
  await writer.close();
  const outBuf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(outBuf);
}

export async function extractImagesFromCbz(file: File): Promise<string[]> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (EOCD: 0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('El archivo .cbz/.zip no tiene una estructura válida.');
  }

  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);

  interface Entry {
    name: string;
    method: number;
    compressedSize: number;
    localHeaderOffset: number;
  }

  const entries: Entry[] = [];
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));

    if (!name.startsWith('__MACOSX/') && IMAGE_EXT_RE.test(name)) {
      entries.push({ name, method, compressedSize, localHeaderOffset });
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  entries.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );

  const pageUrls: string[] = [];
  for (const entry of entries.slice(0, 160)) {
    const lh = entry.localHeaderOffset;
    if (view.getUint32(lh, true) !== 0x04034b50) continue;
    const lhNameLen = view.getUint16(lh + 26, true);
    const lhExtraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + lhNameLen + lhExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + entry.compressedSize);

    let rawImage: Uint8Array;
    if (entry.method === 0) {
      rawImage = slice;
    } else if (entry.method === 8) {
      rawImage = await inflateRaw(slice);
    } else {
      continue;
    }

    const ownedCopy = new Uint8Array(rawImage.byteLength);
    ownedCopy.set(rawImage);
    const blob = new Blob([ownedCopy], { type: getMimeType(entry.name) });
    pageUrls.push(URL.createObjectURL(blob));
  }

  if (pageUrls.length === 0) {
    throw new Error('No se encontraron imágenes (.jpg, .png, .webp) dentro del archivo.');
  }

  return pageUrls;
}

export async function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer la imagen.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });
}

export async function resizeImageForUpload(
  file: File,
  maxSize = 960
): Promise<{ blob: Blob; dataUrl: string }> {
  const rawDataUrl = await readImageFileAsDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ blob: file, dataUrl: rawDataUrl });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        canvas.toBlob(
          (blob) => {
            resolve({
              blob: blob ?? file,
              dataUrl,
            });
          },
          'image/jpeg',
          0.85
        );
      } catch {
        resolve({ blob: file, dataUrl: rawDataUrl });
      }
    };
    img.onerror = () => resolve({ blob: file, dataUrl: rawDataUrl });
    img.src = rawDataUrl;
  });
}

export async function readAvatarImageAsDataUrl(
  file: File,
  maxSize = 256
): Promise<string> {
  const { dataUrl } = await resizeImageForUpload(file, maxSize);
  return dataUrl;
}

export async function urlToCompressedJpegBlob(
  url: string,
  maxDimension = 1200
): Promise<Blob> {
  const res = await fetch(url);
  const rawBlob = await res.blob();
  return new Promise((resolve) => {
    const img = new Image();
    const tempObjectUrl = URL.createObjectURL(rawBlob);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(tempObjectUrl);
          resolve(rawBlob);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (compressed) => {
            URL.revokeObjectURL(tempObjectUrl);
            resolve(compressed ?? rawBlob);
          },
          'image/jpeg',
          0.84
        );
      } catch {
        URL.revokeObjectURL(tempObjectUrl);
        resolve(rawBlob);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(tempObjectUrl);
      resolve(rawBlob);
    };
    img.src = tempObjectUrl;
  });
}
