// Subida directa del navegador a Bunny Stream por TUS. La usan los vídeos
// de los pins (useMediaUploads) y los de los cromos animados (formulario de
// staff). La firma la genera siempre el servidor (signTusUpload): aquí no
// hay ningún secreto.

import { BUNNY_TUS_ENDPOINT, TUS_RETRY_DELAYS_MS } from "./constants";

export interface TusAuth {
  videoId: string;
  libraryId: string;
  title: string;
  expires: number;
  signature: string;
}

export async function uploadToBunny(
  file: Blob,
  auth: TusAuth,
  mimeType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  // Import dinámico: tus-js-client solo hace falta cuando hay vídeos.
  const { Upload } = await import("tus-js-client");
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: BUNNY_TUS_ENDPOINT,
      retryDelays: TUS_RETRY_DELAYS_MS,
      headers: {
        AuthorizationSignature: auth.signature,
        AuthorizationExpire: String(auth.expires),
        VideoId: auth.videoId,
        LibraryId: auth.libraryId,
      },
      metadata: { filetype: mimeType, title: auth.title },
      removeFingerprintOnSuccess: true,
      onProgress: (sent, total) => onProgress(total > 0 ? Math.round((sent / total) * 100) : 0),
      onSuccess: () => resolve(),
      onError: (err) => reject(err),
    });
    upload.start();
  });
}
