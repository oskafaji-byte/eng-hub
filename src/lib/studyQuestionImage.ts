const maxStoredBytes = 160 * 1024;
const jpegPrefix = 'data:image/jpeg;base64,';

export function questionImageUrl(value?: string) {
  if (!value || value.length > jpegPrefix.length + 4 * Math.ceil(maxStoredBytes / 3)) return undefined;
  return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : undefined;
}

export async function prepareQuestionImage(file: File, limit = maxStoredBytes) {
  if (file.size > 12 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error('Unsupported question image');
  }
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Invalid question image');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing unavailable');
    const compact = limit < maxStoredBytes;
    const edges = compact ? [1800, 1400, 1100, 850, 650, 480, 360, 280] : [1800, 1400, 1100];
    const qualities = compact ? [.9, .8, .68, .55] : [.9, .8, .68];
    for (const edge of edges) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of qualities) {
        const dataUrl = questionImageUrl(canvas.toDataURL('image/jpeg', quality));
        if (!dataUrl) continue;
        const data = dataUrl.slice(jpegPrefix.length);
        const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
        if ((data.length * 3) / 4 - padding <= limit) return dataUrl;
      }
    }
    throw new Error('Question image is too large');
  } finally {
    URL.revokeObjectURL(source);
  }
}
