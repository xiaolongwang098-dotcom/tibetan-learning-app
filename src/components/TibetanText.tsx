import React from 'react';
import { SyllablePart } from '../types';

const PART_STYLES = {
  prefix: { label: '前加', bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200' },
  super: { label: '上加', bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
  root: { label: '基字', bg: 'bg-red-50', text: 'text-app-crimson', border: 'border-red-200' },
  sub: { label: '下加', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  vowel: { label: '元音', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  suffix: { label: '后加', bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  post: { label: '再后', bg: 'bg-pink-50', text: 'text-pink-700', border: 'border-pink-200' },
  clitic: { label: '连写', bg: 'bg-stone-100', text: 'text-stone-700', border: 'border-stone-300' },
};

export const SyllableBreakdown: React.FC<{
  syls: SyllablePart[];
  showWylie?: boolean;
  compact?: boolean;
  hideHeader?: boolean;
}> = ({ syls, showWylie = true, compact = false, hideHeader = false }) => {
  if (!syls || !syls.length) return null;

  return (
    <div className="flex flex-wrap items-stretch justify-center gap-2">
      {syls.map((s, idx) => {
        const blocks: Array<{ kind: keyof typeof PART_STYLES; char: string }> = [];
        if (s.p) blocks.push({ kind: 'prefix', char: s.p });
        if (s.sp) blocks.push({ kind: 'super', char: s.sp });
        if (s.rt) blocks.push({ kind: 'root', char: s.rt });
        if (s.sb) {
          for (const ch of s.sb) blocks.push({ kind: 'sub', char: ch });
        }
        if (s.vc) blocks.push({ kind: 'vowel', char: `◌${s.vc}` });
        if (s.sf) blocks.push({ kind: 'suffix', char: s.sf });
        if (s.ps) blocks.push({ kind: 'post', char: s.ps });
        if (s.cl) blocks.push({ kind: 'clitic', char: s.cl });

        return (
          <div
            key={`${s.r}-${idx}`}
            className={`flex flex-col items-center rounded-xl border border-app-warm-border bg-app-surface ${
              compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
            }`}
          >
            {!hideHeader && (
              <div className="flex items-center gap-2 mb-1.5">
                <span className={`font-tibetan !leading-[1.85] font-semibold text-app-ink ${compact ? 'text-xl' : 'text-2xl'}`}>
                  {s.r}
                </span>
                <span className="font-mono text-xs font-semibold text-app-crimson bg-red-50 px-1.5 py-0.5 rounded">
                  {s.z}
                </span>
              </div>
            )}

            {(blocks.length > 1 || hideHeader) && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {blocks.map((b, bi) => {
                  const st = PART_STYLES[b.kind];
                  return (
                    <span
                      key={bi}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${st.bg} ${st.text} ${st.border}`}
                    >
                      <span className="opacity-75 text-[11px]">{st.label}</span>
                      <span className="font-tibetan inline-block !leading-[1.85] !pt-0 pb-0.5 text-base font-semibold">
                        {b.char}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}

            {showWylie && s.w && (
              <div className="mt-1 text-[11px] font-mono text-app-lapis">{s.w}</div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const ComponentLegend: React.FC = () => (
  <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
    {(Object.entries(PART_STYLES) as Array<[keyof typeof PART_STYLES, (typeof PART_STYLES)['root']]>).map(
      ([k, st]) =>
        k !== 'clitic' && (
          <span key={k} className={`rounded border px-1.5 py-0.5 ${st.bg} ${st.text} ${st.border}`}>
            {st.label}
          </span>
        )
    )}
  </div>
);
