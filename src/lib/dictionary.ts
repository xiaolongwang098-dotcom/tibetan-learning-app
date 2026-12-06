import type { DictTuple, VocabWord } from '../types';
import { wordKey } from './srs';
import { analyzeWord } from './tibetanEngine';

export function dictTupleToVocab(entry: DictTuple, idx: number): VocabWord {
  const [tb, wy, zhou, shortZh, fullDef, src] = entry;
  const an = analyzeWord(tb);
  const pron = an.valid ? (an.sylCount === 2 ? an.zhouSandhi : an.zhouBase) : zhou;
  return {
    id: `d_${idx}_${wordKey(tb).slice(0, 6)}`,
    tibetan: tb,
    zh: shortZh || fullDef.slice(0, 20),
    pos: '词汇',
    stage: 0,
    topic: '词典拓展',
    register: src,
    wylie: an.wylie || wy,
    zhouBase: an.zhouBase || pron,
    zhouSandhi: pron,
    sylCount: an.sylCount,
    tier: an.tier,
    syls: an.syllables,
    dictDef: fullDef,
    source: src,
  };
}
