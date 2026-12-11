type GraphemeSegmenter = { segment: (value: string) => Iterable<{ segment: string; }>; };
type GraphemeSegmenterConstructor = new (
  locale?: string | string[],
  options?: { granularity: 'grapheme'; },
) => GraphemeSegmenter;

const Segmenter = (Intl as typeof Intl & { Segmenter?: GraphemeSegmenterConstructor; }).Segmenter;
const graphemeSegmenter = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;

function isExtender(codePoint: number) {
  return (
    (codePoint >= 0x0300 && codePoint <= 0x036f) ||
    (codePoint >= 0x0483 && codePoint <= 0x0489) ||
    (codePoint >= 0x0591 && codePoint <= 0x05bd) ||
    codePoint === 0x05bf ||
    (codePoint >= 0x05c1 && codePoint <= 0x05c2) ||
    (codePoint >= 0x0610 && codePoint <= 0x061a) ||
    (codePoint >= 0x064b && codePoint <= 0x065f) ||
    (codePoint >= 0x06d6 && codePoint <= 0x06ed) ||
    (codePoint >= 0x0900 && codePoint <= 0x0903) ||
    (codePoint >= 0x093a && codePoint <= 0x094f) ||
    (codePoint >= 0x1ab0 && codePoint <= 0x1aff) ||
    (codePoint >= 0x1dc0 && codePoint <= 0x1dff) ||
    (codePoint >= 0x20d0 && codePoint <= 0x20ff) ||
    (codePoint >= 0xfe00 && codePoint <= 0xfe0f) ||
    (codePoint >= 0xfe20 && codePoint <= 0xfe2f) ||
    (codePoint >= 0x1f3fb && codePoint <= 0x1f3ff) ||
    (codePoint >= 0xe0100 && codePoint <= 0xe01ef) ||
    codePoint === 0x20e3
  );
}

function fallbackGraphemes(value: string) {
  const points = Array.from(value);
  const result: string[] = [];
  let regionalIndicators = 0;
  for (const point of points) {
    const codePoint = point.codePointAt(0)!;
    const previousCluster = result.length ? Array.from(result[result.length - 1]) : [];
    const previous = previousCluster[previousCluster.length - 1]?.codePointAt(0);
    const isRegionalIndicator = codePoint >= 0x1f1e6 && codePoint <= 0x1f1ff;
    if (
      result.length &&
      (isExtender(codePoint) ||
        codePoint === 0x200d ||
        previous === 0x200d ||
        (isRegionalIndicator && regionalIndicators % 2 === 1))
    ) {
      result[result.length - 1] += point;
    } else {
      result.push(point);
    }
    regionalIndicators = isRegionalIndicator ? regionalIndicators + 1 : 0;
  }
  return result;
}

function graphemes(value: string) {
  return graphemeSegmenter
    ? Array.from(graphemeSegmenter.segment(value), (part) => part.segment)
    : fallbackGraphemes(value);
}

export function countGraphemes(value: string) {
  return graphemes(value).length;
}

export function firstCharacter(value: string, fallback = 'V') {
  return graphemes(value.trim())[0] ?? fallback;
}

export function normalizeUserText(value: string) {
  return value.normalize('NFC').trim();
}

export function normalizeSearchText(value: string) {
  return normalizeUserText(value).toLocaleLowerCase();
}
