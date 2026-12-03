
let savedImageBase64: string | null = null;
let savedImageMimeType = "image/jpeg";
let savedImageUri: string | null = null;

export function setScanImageBase64(
  base64: string,
  mimeType?: string | null,
  imageUri?: string | null,
): void {
  savedImageBase64 = base64;
  savedImageMimeType = mimeType || "image/jpeg";
  savedImageUri = imageUri || null;
}

export function getScanImageBase64(): string | null {
  return savedImageBase64;
}

export function getScanImageMimeType(): string {
  return savedImageMimeType;
}

export function getScanImageUri(): string | null {
  return savedImageUri;
}

export function getScanImageDisplayUri(): string | null {
  if (savedImageBase64) {
    return `data:${savedImageMimeType};base64,${savedImageBase64}`;
  }

  return savedImageUri;
}

export function clearScanImageBase64(): void {
  savedImageBase64 = null;
  savedImageMimeType = "image/jpeg";
  savedImageUri = null;
}
