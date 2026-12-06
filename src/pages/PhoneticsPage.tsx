import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { analyzeWord } from '../lib/tibetanEngine';
import {
  CONSONANT_TABLE,
  DEMO_WORDS,
  VOWEL_LIST,
} from '../data/phoneticsData';
import {
  ComponentLegend,
  SyllableBreakdown,
} from '../components/TibetanText';

export type PhoneticsToolTab = 'lab' | 'alphabet' | 'rules';
export type PhoneticsRuleTab = 'suffix' | 'sub' | 'super' | 'prefix' | 'sandhi';

interface Props {
  toolTab: PhoneticsToolTab;
  labInput: string;
  activeConsonant: string;
  activeVowel: string;
  ruleTab: PhoneticsRuleTab;
  onChangeToolTab: (t: PhoneticsToolTab) => void;
  onChangeLabInput: (v: string) => void;
  onChangeConsonant: (c: string) => void;
  onChangeVowel: (v: string) => void;
  onChangeRuleTab: (r: PhoneticsRuleTab) => void;
}

export const PhoneticsPage: React.FC<Props> = ({
  toolTab,
  labInput,
  activeConsonant,
  activeVowel,
  ruleTab,
  onChangeToolTab,
  onChangeLabInput,
  onChangeConsonant,
  onChangeVowel,
  onChangeRuleTab,
}) => {
  const [showMoreDemos, setShowMoreDemos] = useState(false);
  const [showLegend, setShowLegend] = useState(false);

  const labResult = useMemo(() => analyzeWord(labInput), [labInput]);
  const labNaturalPron = labResult.sylCount === 2 ? labResult.zhouSandhi : labResult.zhouBase;

  const combinedDemo = `${activeConsonant}${activeVowel}`;
  const combinedResult = useMemo(() => analyzeWord(combinedDemo), [combinedDemo]);
  const isSingleSyl = labResult.syllables.length === 1;

  return (
    <div className="w-full min-w-0 mx-auto max-w-3xl space-y-3.5">
      {/* 3-Tab Switch */}
      <div className="grid grid-cols-3 rounded-2xl border border-app-warm-border bg-app-surface p-1 text-sm font-medium">
        {[
          { id: 'lab' as PhoneticsToolTab, label: '拆词实验' },
          { id: 'alphabet' as PhoneticsToolTab, label: '30 字母表' },
          { id: 'rules' as PhoneticsToolTab, label: '拼读规则' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => onChangeToolTab(t.id)}
            className={`rounded-xl py-2.5 transition ${
              toolTab === t.id ? 'bg-app-action-ink text-white' : 'text-app-secondary hover:bg-app-canvas'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Word Decomposer Lab — ZERO redundant headers/legend; full breakdown fits 320px first screen */}
      {toolTab === 'lab' && (
        <section className="w-full min-w-0 overflow-hidden rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 shadow-xs space-y-3.5">
          <input
            type="text"
            lang="bo"
            aria-label="输入藏文拆词"
            value={labInput}
            onChange={(e) => onChangeLabInput(e.target.value)}
            placeholder="输入任意藏文，如：བོད་ཡིག、སངས་རྒྱས"
            className="phonetics-lab-input font-tibetan w-full min-w-0 rounded-2xl border border-app-warm-border bg-app-canvas text-app-ink focus:border-app-crimson focus:bg-app-surface focus:outline-none"
          />

          {labInput.trim() && (
            <div className="w-full min-w-0 rounded-2xl border border-app-warm-border bg-app-canvas/60 p-3.5 space-y-3">
              {/* Compact single summary row + collapsible legend toggle */}
              <div className="flex flex-wrap items-center gap-1.5">
                {labResult.valid ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> 规范
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-xs font-medium text-app-crimson">
                    <AlertTriangle className="h-3.5 w-3.5" /> {labResult.errors.join('；')}
                  </span>
                )}
                {labNaturalPron && (
                  <span className="rounded-xl bg-app-surface border border-app-warm-border px-2 py-0.5 font-mono text-sm sm:text-base font-bold text-app-crimson">
                    {labNaturalPron}
                  </span>
                )}
                {labResult.wylie && (
                  <span className="rounded-xl bg-sky-50 border border-sky-200 px-2 py-0.5 font-mono text-xs sm:text-sm font-semibold text-app-lapis">
                    {labResult.wylie}
                  </span>
                )}

                {labResult.valid && (
                  <button
                    type="button"
                    onClick={() => setShowLegend((v) => !v)}
                    className="ml-auto inline-flex items-center gap-0.5 rounded-lg border border-app-warm-border bg-app-surface px-2 py-0.5 text-[11px] font-medium text-app-secondary hover:bg-app-subtle"
                  >
                    图例
                    {showLegend ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                )}
              </div>

              {showLegend && labResult.valid && <ComponentLegend />}

              {labResult.valid && (
                <>
                  {/* Component Breakdown Chips — ALWAYS displays original syllable Tibetan word */}
                  <SyllableBreakdown
                    syls={labResult.syllables}
                    showWylie={!isSingleSyl}
                  />

                  {/* Phonetic Deduction Steps */}
                  <div className={`grid grid-cols-1 ${isSingleSyl ? '' : 'md:grid-cols-2'} gap-2.5`}>
                    {labResult.syllables.map((s, idx) => (
                      <div key={idx} className="min-w-0 rounded-xl border border-app-warm-border bg-app-surface p-3">
                        {!isSingleSyl && (
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="font-tibetan !leading-[1.6] text-2xl font-medium text-app-ink">
                              {s.r}
                            </span>
                            <span className="font-mono text-sm font-bold text-app-crimson">{s.z}</span>
                          </div>
                        )}
                        <ul className="space-y-1 text-sm text-app-secondary leading-relaxed">
                          {s.steps.map((st, si) => (
                            <li key={si} className="flex items-start gap-1.5">
                              <ArrowRight className="h-4 w-4 shrink-0 text-app-crimson mt-0.5" />
                              <span className="break-words">{st}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {labResult.sandhiNotes.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-950 leading-relaxed">
                      <div className="font-bold mb-1">
                        连读变调（{labResult.zhouBase} → {labResult.zhouSandhi}）
                      </div>
                      <ul className="space-y-1 list-disc list-inside">
                        {labResult.sandhiNotes.map((n, i) => (
                          <li key={i}>{n}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Compact Collapsible Demo Word Strip BELOW result */}
          <div className="pt-0.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-app-secondary">典型拼读示例</span>
              <button
                type="button"
                onClick={() => setShowMoreDemos((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-app-lapis"
              >
                {showMoreDemos ? '收起' : `展开全部 (${DEMO_WORDS.length})`}
                {showMoreDemos ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(showMoreDemos ? DEMO_WORDS : DEMO_WORDS.slice(0, 4)).map((d) => (
                <button
                  key={d.tb}
                  onClick={() => onChangeLabInput(d.tb)}
                  aria-pressed={labInput === d.tb}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs transition ${
                    labInput === d.tb
                      ? 'border-app-crimson bg-red-50 text-app-crimson'
                      : 'border-app-warm-border bg-app-canvas text-app-secondary'
                  }`}
                >
                  <span lang="bo" className="font-tibetan !leading-[1.65] !pt-0 text-base">{d.tb}</span>
                  <span>{d.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: Clean 30 Consonants + 4 Vowel Marks (suffix bar removed for clarity) */}
      {toolTab === 'alphabet' && (
        <section className="w-full min-w-0 overflow-hidden rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 shadow-xs space-y-3.5">
          <div className="w-full min-w-0 rounded-2xl border border-app-warm-border bg-app-canvas p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span lang="bo" className="phonetics-letter-preview font-tibetan font-medium text-app-ink">
                  {combinedDemo}
                </span>
                <div className="min-w-0">
                  <div className="font-mono text-xl font-bold text-app-crimson truncate">
                    {combinedResult.zhouBase}
                  </div>
                  <div className="text-sm font-mono text-app-lapis truncate">
                    {combinedResult.wylie}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 gap-1.5 text-xs">
                <span className="rounded-lg bg-red-50 border border-red-200 px-2 py-1 text-app-crimson font-medium">高 f</span>
                <span className="rounded-lg bg-sky-50 border border-sky-200 px-2 py-1 text-app-lapis font-medium">低 v</span>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {VOWEL_LIST.map((v) => (
                <button
                  key={v.sound}
                  onClick={() => onChangeVowel(v.mark)}
                  aria-pressed={activeVowel === v.mark}
                  className={`min-h-11 rounded-xl border px-0.5 text-center text-sm font-medium ${
                    activeVowel === v.mark
                      ? 'border-app-ink bg-app-action-ink text-white'
                      : 'border-app-warm-border bg-app-surface text-app-secondary'
                  }`}
                >
                  {v.sound}
                  {v.mark && (
                    <span className="font-tibetan !leading-none !pt-0 text-base ml-1">
                      {`${activeConsonant}${v.mark}`}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {CONSONANT_TABLE.map((c) => {
              const active = activeConsonant === c.ch;
              const isHigh = c.tone === 'f';
              return (
                <button
                  key={c.ch}
                  onClick={() => onChangeConsonant(c.ch)}
                  aria-pressed={active}
                  className={`min-w-0 rounded-2xl border px-1 py-2 text-center transition ${
                    active
                      ? 'border-app-ink ring-2 ring-app-crimson/30 bg-app-surface shadow-xs'
                      : isHigh
                      ? 'border-red-100 bg-red-50/40 hover:bg-red-50'
                      : 'border-sky-100 bg-sky-50/40 hover:bg-sky-50'
                  }`}
                >
                  <div lang="bo" className="phonetics-letter font-tibetan font-medium text-app-ink">
                    {c.ch}
                  </div>
                  <div className={`font-mono text-sm font-bold truncate ${isHigh ? 'text-app-crimson' : 'text-app-lapis'}`}>
                    {c.zhou}
                  </div>
                  <div className="text-xs font-mono text-app-secondary/80 truncate">{c.wylie}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: Rules Quick Sheet */}
      {toolTab === 'rules' && (
        <section className="w-full min-w-0 overflow-hidden rounded-3xl border border-app-warm-border bg-app-surface p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'suffix' as const, label: '后加/再后加' },
              { id: 'sub' as const, label: '下加字' },
              { id: 'super' as const, label: '上加字' },
              { id: 'prefix' as const, label: '前加字' },
              { id: 'sandhi' as const, label: '双音节连读' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => onChangeRuleTab(t.id)}
                className={`rounded-xl px-3.5 py-2 text-sm font-medium ${
                  ruleTab === t.id ? 'bg-app-action-ink text-white' : 'bg-app-subtle text-app-secondary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {ruleTab === 'suffix' && (
            <div className="space-y-3 text-sm sm:text-base leading-relaxed">
              <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border">
                <div className="font-bold text-app-ink mb-2">
                  十个后加字：<span className="font-tibetan text-xl">ག་ང་ད་ན་བ་མ་འ་ར་ལ་ས</span>
                </div>
                <ul className="space-y-1.5 text-app-secondary">
                  <li>• <strong>短促变调（f→h, v→w）</strong>：<span className="font-tibetan text-lg">ག、བ、ད、ས</span></li>
                  <li>• <strong>元音前化（a→ae, o→oe, u→ue）</strong>：<span className="font-tibetan text-lg">ད、ན、ལ、ས</span>（及 <span className="font-tibetan text-lg">-འི</span>）</li>
                  <li>• <strong>舒长不断</strong>：<span className="font-tibetan text-lg">ང</span>(-ng)、<span className="font-tibetan text-lg">ན</span>(-n)、<span className="font-tibetan text-lg">མ</span>(-m)、<span className="font-tibetan text-lg">ར</span>(长音双写)、<span className="font-tibetan text-lg">ལ</span>(前化拉长)</li>
                  <li>• <strong>仅提示基字不发音</strong>：<span className="font-tibetan text-lg">འ</span>（如 <span className="font-tibetan text-lg">དགའ</span>）</li>
                </ul>
              </div>
              <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border">
                <div className="font-bold text-app-ink mb-2">
                  再后加字：<span className="font-tibetan text-xl">ས</span>（及古藏文 <span className="font-tibetan text-xl">ད</span>）
                </div>
                <ul className="space-y-1.5 text-app-secondary">
                  <li>• <span className="font-tibetan text-lg">ས</span> 仅接在 <span className="font-tibetan text-lg">ག、ང、བ、མ</span> 后，只变降调（f→h, v→w）</li>
                  <li>• 古再后加字 <span className="font-tibetan text-lg">ད</span> 接在 <span className="font-tibetan text-lg">ན、ར、ལ</span> 后，同样只变降调</li>
                </ul>
              </div>
            </div>
          )}

          {ruleTab === 'sub' && (
            <div className="space-y-3 text-sm sm:text-base leading-relaxed">
              <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border">
                <div className="font-bold text-app-ink mb-2">下加字 ཡ（◌ྱ）与 ར（◌ྲ）</div>
                <ul className="space-y-1.5 text-app-secondary">
                  <li>• <span className="font-tibetan text-lg">ཀྱ</span> gyaf / <span className="font-tibetan text-lg">ཁྱ</span> kyaf / <span className="font-tibetan text-lg">གྱ</span> kyav；<span className="font-tibetan text-lg">པྱ ཕྱ བྱ མྱ</span> 同 <span className="font-tibetan text-lg">ཅ ཆ ཇ ཉ</span></li>
                  <li>• <span className="font-tibetan text-lg">ཀྲ ཏྲ པྲ</span> → zhaf；<span className="font-tibetan text-lg">ཁྲ ཕྲ</span> → chaf；<span className="font-tibetan text-lg">གྲ དྲ བྲ</span> → chav</li>
                  <li>• <span className="font-tibetan text-lg">ཧྲ</span> → shaf；<span className="font-tibetan text-lg">སྲ</span> → saf</li>
                </ul>
              </div>
              <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border">
                <div className="font-bold text-app-ink mb-2">下加字 ལ（◌ླ）与 ཝ（◌ྭ）</div>
                <ul className="space-y-1.5 text-app-secondary">
                  <li>• <span className="font-tibetan text-lg">ཀླ གླ བླ རླ སླ</span> 统一读高平 laf</li>
                  <li>• <strong>特例 <span className="font-tibetan text-lg">ཟླ</span></strong> 读低升鼻冠 ndav</li>
                  <li>• 下加字 <span className="font-tibetan text-lg">ཝ</span> 不变音，仅区别字形</li>
                </ul>
              </div>
            </div>
          )}

          {ruleTab === 'super' && (
            <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border text-sm sm:text-base leading-relaxed space-y-2 text-app-secondary">
              <div className="font-bold text-app-ink">三个上加字：<span className="font-tibetan text-xl">ར、ལ、ས</span></div>
              <p>• 加在 <span className="font-tibetan text-lg">ཀ ཅ ཏ པ ཙ</span> 上：读音不变</p>
              <p>• 加在 <span className="font-tibetan text-lg">ག ཇ ད བ ཛ</span> 上：送气变不送气（k→g, q→j, t→d, p→b, c→z）</p>
              <p>• 加在 <span className="font-tibetan text-lg">ང ཉ ན མ</span> 上：低升调升为高平调（v→f）</p>
              <p>• <strong>特例 <span className="font-tibetan text-lg">ལྷ</span></strong>：清边音高平调 lhaf</p>
            </div>
          )}

          {ruleTab === 'prefix' && (
            <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border text-sm sm:text-base leading-relaxed space-y-2 text-app-secondary">
              <div className="font-bold text-app-ink">五个前加字：<span className="font-tibetan text-xl">ག、ད、བ、མ、འ</span></div>
              <p>• 加在高平字母及 <span className="font-tibetan text-lg">ཞ ཟ</span> 上：读音不变</p>
              <p>• 加在 <span className="font-tibetan text-lg">ག ཇ ད བ ཛ</span> 上：送气变不送气；<span className="font-tibetan text-lg">མ འ</span> 带鼻冠音</p>
              <p>• 加在 <span className="font-tibetan text-lg">ང ཉ ན མ ཡ</span> 上：低升调升为高平调（v→f）</p>
              <p>• <strong>特例 <span className="font-tibetan text-lg">ད+བ</span></strong>：<span className="font-tibetan text-lg">དབ</span>→waf（<span className="font-tibetan text-lg">དབུ</span>→uf）、<span className="font-tibetan text-lg">དབྱ</span>→yaf、<span className="font-tibetan text-lg">དབྲ</span>→raf</p>
            </div>
          )}

          {ruleTab === 'sandhi' && (
            <div className="space-y-3 text-sm sm:text-base leading-relaxed">
              <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border">
                <div className="font-bold text-app-ink mb-2">双音节连读变调</div>
                <ul className="space-y-1.5 text-app-secondary">
                  <li>• 第一音节：h → f，w → v（保留 f / v）</li>
                  <li>• 第二音节：v → f，w → h（保留 f / h）</li>
                  <li>• 例：<span className="font-tibetan text-lg">ཨ་མ</span> → <strong>af maf</strong>，<span className="font-tibetan text-lg">བོད་ཡིག</span> → <strong>poev yih</strong></li>
                </ul>
              </div>
              <div className="rounded-2xl bg-app-canvas p-4 border border-app-warm-border">
                <div className="font-bold text-app-ink mb-2">声母与韵尾连读音变</div>
                <ul className="space-y-1.5 text-app-secondary">
                  <li>• 后音节单字 <span className="font-tibetan text-lg">བ/བོ</span> → w（<span className="font-tibetan text-lg">རེ་བ</span> → rev waf）</li>
                  <li>• 后音节裸基字 <span className="font-tibetan text-lg">ག ཇ ད བ ཛ</span> → 送气变不送气</li>
                  <li>• 前音节带 <span className="font-tibetan text-lg">ག</span> 韵尾时连读常留 -g（<span className="font-tibetan text-lg">ལག་པ</span> → lagv baf）</li>
                </ul>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
