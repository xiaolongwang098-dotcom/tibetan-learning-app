import type { DictTuple, VocabWord } from '../types';
import { analyzeWord, getDisplayZhou } from './tibetanEngine';
import { wordKey } from './srs';

export interface ExampleWordInfo {
  tibetan: string;
  zhou: string;
  wylie: string;
  zh: string;
  grammarNote?: string;
}

export interface SentenceToken {
  surface: string; // Exact display text including trailing tsheg/punctuation
  clean: string; // Clean Tibetan word without trailing tsheg/shad
  info: ExampleWordInfo | null;
}

// Common grammatical particles, auxiliaries, and colloquial forms appearing in example sentences
const COMMON_PARTICLES: Record<string, { zh: string; zhou?: string; wylie?: string }> = {
  'ལ': { zh: '向格/位格助词（向、在、给、对）', zhou: 'lav', wylie: 'la' },
  'ནས': { zh: '从格助词（从、自；表示先后动作）', zhou: 'naev', wylie: 'nas' },
  'དང': { zh: '和、与、同（并列连词）', zhou: 'tangv', wylie: 'dang' },
  'ནི': { zh: '话题助词（至于、强调主语）', zhou: 'niv', wylie: 'ni' },
  'གི': { zh: '属格助词（的）；动词连接助词', zhou: 'kiv', wylie: 'gi' },
  'ཀྱི': { zh: '属格助词（的）；动词连接助词', zhou: 'gyif', wylie: 'kyi' },
  'གྱི': { zh: '属格助词（的）；动词连接助词', zhou: 'kyiv', wylie: 'gyi' },
  'ཡི': { zh: '属格助词（的）', zhou: 'yiv', wylie: 'yi' },
  'གིས': { zh: '具格/作格助词（用、由、因为）', zhou: 'kiw', wylie: 'gis' },
  'ཀྱིས': { zh: '具格/作格助词（用、由、因为）', zhou: 'gyih', wylie: 'kyis' },
  'གྱིས': { zh: '具格/作格助词（用、由、因为）', zhou: 'kyiw', wylie: 'gyis' },
  'ཡིས': { zh: '具格/作格助词（用、由）', zhou: 'yiw', wylie: 'yis' },
  'སུ': { zh: '向格/位格助词（向、在）', zhou: 'suf', wylie: 'su' },
  'ཏུ': { zh: '向格/位格助词（向、在）', zhou: 'duf', wylie: 'tu' },
  'དུ': { zh: '向格/位格助词（向、在）', zhou: 'tuv', wylie: 'du' },
  'རུ': { zh: '向格/位格助词（向、在）', zhou: 'ruv', wylie: 'ru' },
  'ར': { zh: '向格/位格助词（在、到、向）', zhou: 'rav', wylie: 'ra' },
  'ན': { zh: '在……里；如果（条件连词）', zhou: 'nav', wylie: 'na' },
  'ཡང': { zh: '也、还、虽然', zhou: 'yangv', wylie: 'yang' },
  'ཀྱང': { zh: '也、还、即使', zhou: 'gyangf', wylie: 'kyang' },
  'འང': { zh: '也、还', zhou: 'angv', wylie: "'ang" },
  'ཚོ': { zh: '复数助词（们、些）', zhou: 'cof', wylie: 'tsho' },
  'ཞིག': { zh: '不定冠词（一个、一些）', zhou: 'xiw', wylie: 'zhig' },
  'ཅིག': { zh: '不定冠词（一个、一些）', zhou: 'jih', wylie: 'cig' },
  'ཤིག': { zh: '不定冠词（一个、一些）', zhou: 'xih', wylie: 'shig' },
  'ཡིན': { zh: '是（第一人称判断动词）', zhou: 'yinv', wylie: 'yin' },
  'མིན': { zh: '不是（第一人称否定）', zhou: 'minv', wylie: 'min' },
  'རེད': { zh: '是（客观/第三人称判断动词）', zhou: 'raew', wylie: 'red' },
  'མ་རེད': { zh: '不是（客观否定）', zhou: 'mav raeh', wylie: 'ma red' },
  'ཡོད': { zh: '有；在（自我/确知存在动词）', zhou: 'yoew', wylie: 'yod' },
  'མེད': { zh: '没有；不在', zhou: 'maew', wylie: 'med' },
  'འདུག': { zh: '有；在（亲见/感官助动词）', zhou: 'duw', wylie: "'dug" },
  'མི་འདུག': { zh: '没有；不在（亲见否定）', zhou: 'miv duw', wylie: "mi 'dug" },
  'སོང': { zh: '去了；已完成（过去亲见助动词）', zhou: 'songf', wylie: 'song' },
  'བྱུང': { zh: '发生、得到（向心过去助动词）', zhou: 'qungv', wylie: 'byung' },
  'བཞག': { zh: '（结果已成/推测助动词）', zhou: 'xaw', wylie: 'bzhag' },
  'གི་ཡོད': { zh: '正在…… / 经常……（现在助动词）', zhou: 'kiv yoeh', wylie: 'gi yod' },
  'གི་འདུག': { zh: '正在……（亲见现在助动词）', zhou: 'kiv duw', wylie: "gi 'dug" },
  'གི་རེད': { zh: '将会…… / 一般会……（将来/习惯）', zhou: 'kiv raeh', wylie: 'gi red' },
  'ཀྱི་ཡོད': { zh: '正在…… / 经常……（现在助动词）', zhou: 'gyif yoeh', wylie: 'kyi yod' },
  'ཀྱི་འདུག': { zh: '正在……（亲见现在助动词）', zhou: 'gyif duw', wylie: "kyi 'dug" },
  'ཀྱི་རེད': { zh: '将会……（将来/习惯助动词）', zhou: 'gyif raeh', wylie: 'kyi red' },
  'པས': { zh: '疑问助词（吗）；因为', zhou: 'baeh', wylie: 'pas' },
  'བས': { zh: '疑问助词（吗）；因为', zhou: 'paew', wylie: 'bas' },
  'དངོས་གནས': { zh: '真的、确实', zhou: 'ngoef naeh', wylie: 'dngos gnas' },
  'ཞེ་དྲགས': { zh: '非常、很（拉萨口语）', zhou: 'xev chah', wylie: 'zhe drags' },
  'དཔེ་མི་སྲིད་པ': { zh: '非常、了不得', zhou: 'bef miv sif baf', wylie: 'dpe mi srid pa' },
  'ཨེ': { zh: '疑问副词（是否、……吗）', zhou: 'ef', wylie: 'e' },
  'མ': { zh: '不、别（过去/祈使否定副词）；母亲', zhou: 'mav', wylie: 'ma' },
  'མི': { zh: '不（现在/将来否定副词）；人', zhou: 'miv', wylie: 'mi' },
  'པ': { zh: '名词化/完成体助词', zhou: 'baf', wylie: 'pa' },
  'བ': { zh: '名词化助词', zhou: 'pav', wylie: 'ba' },
  'པོ': { zh: '形容词/名词后缀', zhou: 'bof', wylie: 'po' },
  'མོ': { zh: '阴性/形容词后缀；她', zhou: 'mov', wylie: 'mo' },
  'ཅི': { zh: '什么', zhou: 'jif', wylie: 'ci' },
  'ག': { zh: '哪、什么（疑问词根）', zhou: 'kav', wylie: 'ga' },
  'རྒྱག': { zh: '打、做、施（轻动词）；胖', zhou: 'gyaw', wylie: 'rgyag' },
  'གྱོན': { zh: '穿、戴', zhou: 'kyoenf', wylie: 'gyon' },
  'བླུགས': { zh: '倒、注入、倾泻', zhou: 'luh', wylie: 'blugs' },
  'རྩེད': { zh: '玩耍、游戏', zhou: 'zaeh', wylie: 'rtsed' },
  'བྲོ': { zh: '味道；舞蹈', zhou: 'chov', wylie: 'bro' },
  'སྒྲིལ': { zh: '卷、包裹、聚集', zhou: 'zhiiv', wylie: 'sgril' },
};

export interface LookupIndex {
  vocabMap: Map<string, ExampleWordInfo>;
  dictMap: Map<string, ExampleWordInfo>;
  examplesByKey: Map<string, { tb: string; zh: string }>;
}

export function buildLookupIndex(
  allKnownWords: VocabWord[],
  dictionary: DictTuple[] | null
): LookupIndex {
  const vocabMap = new Map<string, ExampleWordInfo>();
  const examplesByKey = new Map<string, { tb: string; zh: string }>();

  for (const w of allKnownWords) {
    const k = wordKey(w);
    if (!k) continue;
    if (!vocabMap.has(k)) {
      vocabMap.set(k, {
        tibetan: w.tibetan,
        zhou: getDisplayZhou(w),
        wylie: w.wylie,
        zh: w.zh,
      });
    }
    if (w.example && w.example.tb && !examplesByKey.has(k)) {
      examplesByKey.set(k, w.example);
    }
  }

  const dictMap = new Map<string, ExampleWordInfo>();
  if (dictionary) {
    for (let i = 0; i < dictionary.length; i++) {
      const [tb, wy, zhou, shortZh] = dictionary[i];
      const k = wordKey(tb);
      if (!k || vocabMap.has(k) || dictMap.has(k)) continue;
      dictMap.set(k, {
        tibetan: tb,
        zhou,
        wylie: wy,
        zh: shortZh,
      });
    }
  }
  return { vocabMap, dictMap, examplesByKey };
}

export function resolveWordExample(
  word: VocabWord,
  idx: LookupIndex
): { tb: string; zh: string } | undefined {
  if (word.example && word.example.tb) return word.example;
  return idx.examplesByKey.get(wordKey(word));
}

function directLookup(clean: string, idx: LookupIndex): ExampleWordInfo | null {
  const k = wordKey(clean);
  if (!k) return null;
  const fromVocab = idx.vocabMap.get(k);
  if (fromVocab) return fromVocab;
  const fromParticle = COMMON_PARTICLES[k];
  if (fromParticle) {
    const an = fromParticle.zhou ? null : analyzeWord(k);
    return {
      tibetan: k,
      zhou: fromParticle.zhou ?? (an ? (an.sylCount === 2 ? an.zhouSandhi : an.zhouBase) : ''),
      wylie: fromParticle.wylie ?? an?.wylie ?? '',
      zh: fromParticle.zh,
    };
  }
  const fromDict = idx.dictMap.get(k);
  if (fromDict) return fromDict;
  return null;
}

// Handle fused Tibetan case suffixes (-འི, -འིས, -འོ, -འམ, -ར, -ས)
const FUSED_CLITICS: Array<{ suffix: string; label: string }> = [
  { suffix: 'འིས', label: '具格 -འིས（用/由）' },
  { suffix: 'འི', label: '属格 -འི（的）' },
  { suffix: 'འམ', label: '疑问/选择 -འམ（吗/或者）' },
  { suffix: 'འོ', label: '句末终结 -འོ' },
  { suffix: 'ར', label: '向格/位格 -ར（在/到/向）' },
  { suffix: 'ས', label: '具格/作格 -ས（由/用）' },
];

function lookupWithClitic(clean: string, idx: LookupIndex): ExampleWordInfo | null {
  const exact = directLookup(clean, idx);
  if (exact) return exact;

  for (const { suffix, label } of FUSED_CLITICS) {
    if (clean.endsWith(suffix) && clean.length > suffix.length) {
      const stem = clean.slice(0, -suffix.length);
      // Avoid stripping suffix if stem doesn't end in a valid syllable letter
      if (!stem || stem.endsWith('་')) continue;
      const base = directLookup(stem, idx);
      if (base) {
        const an = analyzeWord(clean);
        return {
          tibetan: clean,
          zhou: an.valid ? (an.sylCount === 2 ? an.zhouSandhi : an.zhouBase) : base.zhou,
          wylie: an.wylie || base.wylie,
          zh: base.zh,
          grammarNote: `${base.tibetan} + ${label}`,
        };
      }
    }
  }
  return null;
}

/**
 * Segments a Tibetan example sentence into clickable/long-pressable word tokens
 * using greedy longest-match (up to 4 syllables) against vocab + particles + dictionary.
 */
export function segmentTibetanSentence(sentence: string, idx: LookupIndex): SentenceToken[] {
  if (!sentence.trim()) return [];

  // Split into raw chunks keeping punctuation/spaces attached cleanly
  // First split by whitespace or shad/punctuation boundaries, then by tsheg
  const tokens: SentenceToken[] = [];
  const clauses = sentence.split(/([།༏༐༑༔\s,，。？！?!\/—\-]+)/).filter(Boolean);

  for (const clause of clauses) {
    if (/^[།༏༐༑༔\s,，。？！?!\/—\-]+$/.test(clause)) {
      if (tokens.length > 0) {
        tokens[tokens.length - 1].surface += clause;
      } else {
        tokens.push({ surface: clause, clean: '', info: null });
      }
      continue;
    }

    const hadTrailingTsheg = clause.endsWith('་');
    const syls = clause.split('་').filter(Boolean);
    let i = 0;
    while (i < syls.length) {
      let matchedLen = 0;
      let matchedInfo: ExampleWordInfo | null = null;

      const maxLen = Math.min(4, syls.length - i);
      for (let len = maxLen; len >= 1; len--) {
        const cand = syls.slice(i, i + len).join('་');
        const info = lookupWithClitic(cand, idx);
        if (info) {
          matchedLen = len;
          matchedInfo = info;
          break;
        }
      }

      if (matchedLen === 0) {
        matchedLen = 1;
        const single = syls[i];
        const an = analyzeWord(single);
        matchedInfo = an.valid
          ? {
              tibetan: single,
              zhou: an.zhouBase,
              wylie: an.wylie,
              zh: '（词库未收录此单音节，可前往词典查询）',
            }
          : null;
      }

      const rawWord = syls.slice(i, i + matchedLen).join('་');
      const isLastInClause = i + matchedLen >= syls.length;
      const surface = rawWord + (!isLastInClause || hadTrailingTsheg ? '་' : '');
      tokens.push({
        surface,
        clean: rawWord,
        info: matchedInfo,
      });
      i += matchedLen;
    }
  }

  return tokens;
}
