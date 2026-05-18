export function userUploadPath(uid: string, ...parts: string[]) {
  return [uid, ...parts].join('/');
}

export const STORAGE_BUCKET = 'user-uploads';
