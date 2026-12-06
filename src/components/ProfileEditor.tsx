import { useId, useRef, useState } from 'react';
import { UserRound } from 'lucide-react';
import { type LocalProfile, NICKNAME_LIMIT, prepareProfileAvatar } from '../lib/localProfile';

export function ProfileAvatar({ avatar, className }: { avatar?: string; className: string }) {
  return <span aria-hidden="true"
    className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-app-subtle text-app-lapis ${className}`}>
    {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-1/2 w-1/2" />}
  </span>;
}

export function ProfileEditor({ initial, onSave }: {
  initial: LocalProfile;
  onSave: (profile: LocalProfile) => boolean;
}) {
  const [nickname, setNickname] = useState(initial.nickname);
  const [avatar, setAvatar] = useState(initial.avatar);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const nicknameId = useId();

  const selectImage = async (file: File) => {
    setBusy(true);
    setError('');
    try {
      setAvatar(await prepareProfileAvatar(file));
    } catch {
      setError('无法读取图片，请选择一张 20 MB 以内的常见格式照片。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      if (busy) return;
      if (!onSave({ nickname: nickname.trim(), avatar })) setError('保存失败，请检查本机存储空间。');
    }} className="space-y-4 rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ProfileAvatar avatar={avatar} className="h-16 w-16" />
        <button type="button" disabled={busy} onClick={() => picker.current?.click()}
          className="min-h-11 rounded-xl border border-app-warm-border bg-app-canvas px-3 text-sm font-semibold text-app-lapis disabled:opacity-50">
          {busy ? '读取中…' : '选择头像'}
        </button>
        {avatar && <button type="button" disabled={busy} onClick={() => { setAvatar(undefined); setError(''); }}
          className="min-h-11 px-2 text-xs text-app-secondary disabled:opacity-50">移除头像</button>}
        <input ref={picker} type="file" accept="image/*" aria-label="头像图片" className="hidden"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) void selectImage(file);
          }} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={nicknameId} className="text-sm font-semibold text-app-ink">昵称</label>
        <input id={nicknameId} value={nickname} maxLength={NICKNAME_LIMIT} autoComplete="nickname"
          onChange={(e) => setNickname(e.target.value)} placeholder="填写一个昵称"
          className="w-full min-h-11 rounded-xl border border-app-warm-border bg-app-canvas px-3 text-base focus:outline-2 focus:outline-app-crimson/50" />
      </div>
      <p className="text-xs text-app-secondary">头像和昵称保存在当前设备。</p>
      {error && <p role="alert" className="text-sm text-app-crimson">{error}</p>}
      <button type="submit" disabled={busy}
        className="min-h-11 w-full rounded-xl bg-app-action-crimson px-4 text-sm font-semibold text-white disabled:opacity-50">
        保存资料
      </button>
    </form>
  );
}
