export type ChatLanguage = 'fr' | 'ar' | 'darija' | 'mixed' | 'unknown';

const DARIJA_LATIN_MARKERS = new Set([
  'wach',
  'wesh',
  'kifach',
  'kifech',
  'chno',
  'chnou',
  '3lach',
  '3lash',
  'bghit',
  'bghiti',
  'bghina',
  'bghaw',
  'kayn',
  'kayna',
  'kaynin',
  'daba',
  'db',
  'safi',
  'mzyan',
  '3ndi',
  '3ndek',
  'm3a',
  '3lik',
  '3likom',
  'ndir',
  'ndiro',
  'ghadi',
  'achno',
]);

const FRENCH_MARKERS = new Set([
  'bonjour',
  'bonsoir',
  'salut',
  'comment',
  'pourquoi',
  'quand',
  'combien',
  'quel',
  'quelle',
  'quels',
  'quelles',
  'je',
  'tu',
  'vous',
  'nous',
  'est',
  'sont',
  'avec',
  'pour',
  'dans',
  'une',
  'des',
  'les',
  'mon',
  'ma',
  'mes',
  'passeport',
  'naissance',
  'demande',
  'obtenir',
  'faire',
  'besoin',
  'document',
  'documents',
]);

const DARIJA_ARABIC_MARKERS = [
  'كيفاش',
  'واش',
  'شنو',
  'فين',
  'علاش',
  'بغيت',
  'بغيتي',
  'بغينا',
  'دابا',
  'كاين',
  'كاينة',
  'عندي',
  'عندك',
  'ندير',
  'نديرو',
  'باش',
  'غادي',
];

function hasTokenFromSet(value: string, markers: Set<string>): boolean {
  const tokens = value.match(/[\p{Script=Latin}\p{N}]+/gu) ?? [];
  return tokens.some((token) => markers.has(token.toLowerCase()));
}

/**
 * Conservative, rule-based language hint for the API scaffold.
 * This is not a production language detector; the RAG/LLM layer will replace it.
 */
export function detectChatLanguage(question: string): ChatLanguage {
  const normalized = question.normalize('NFKC').trim();
  const hasArabicScript = /\p{Script=Arabic}/u.test(normalized);
  const hasLatinScript = /\p{Script=Latin}/u.test(normalized);

  if (hasArabicScript && hasLatinScript) {
    return 'mixed';
  }

  if (hasArabicScript) {
    return DARIJA_ARABIC_MARKERS.some((marker) => normalized.includes(marker)) ? 'darija' : 'ar';
  }

  if (hasLatinScript) {
    if (hasTokenFromSet(normalized, DARIJA_LATIN_MARKERS)) {
      return 'darija';
    }

    if (/[àâçéèêëîïôùûüÿœæ]/iu.test(normalized) || hasTokenFromSet(normalized, FRENCH_MARKERS)) {
      return 'fr';
    }
  }

  return 'unknown';
}