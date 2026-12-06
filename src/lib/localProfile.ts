export interface LocalProfile {
  nickname: string;
  avatar?: string;
}

const PROFILE_KEY = 'bodyig_tibetan_profile_v1';
export const NICKNAME_LIMIT = 24;
const AVATAR_SIZE = 192;
const MAX_IMAGE_SIZE = 20 * 1024 * 1024;

export function loadLocalProfile(): LocalProfile {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null');
    return {
      nickname: typeof saved?.nickname === 'string' ? saved.nickname.slice(0, NICKNAME_LIMIT) : '',
      avatar: typeof saved?.avatar === 'string' && saved.avatar.length <= 256_000 &&
        /^data:image\/jpeg;base64,[\w+/]+=*$/.test(saved.avatar) ? saved.avatar : undefined,
    };
  } catch {
    return { nickname: '' };
  }
}

export function saveLocalProfile(profile: LocalProfile): boolean {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export async function prepareProfileAvatar(file: File): Promise<string> {
  if (file.size > MAX_IMAGE_SIZE) throw new Error('请选择 20 MB 以内的图片。');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_SIZE;
    const context = canvas.getContext('2d');
    if (!context || !side) throw new Error('无法读取这张图片。');
    context.fillStyle = '#FAF7F2';
    context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const avatar = canvas.toDataURL('image/jpeg', 0.85);
    if (!avatar.startsWith('data:image/jpeg;base64,')) throw new Error('无法生成头像。');
    return avatar;
  } finally {
    URL.revokeObjectURL(url);
  }
}
