import { Volume2 } from 'lucide-react';
import type { MeaningGroup } from '../utils/meaning';
import { analyzeMorphemes } from '../utils/morphemes';
import {
  MORANDI_BUBBLE_PALETTE,
  getPosPalette,
  splitParentheticals,
} from '../utils/posColors';

const MORPHEME_TEXT_CLS: Record<'prefix' | 'root' | 'suffix', string> = {
  prefix: 'text-amber-600 dark:text-amber-400',
  root: 'text-[#9e2a2b] dark:text-[#f07172]',
  suffix: 'text-teal-700 dark:text-teal-300',
};

const MORPHEME_BADGE_CLS: Record<'prefix' | 'root' | 'suffix', string> = {
  prefix:
    'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  root: 'bg-[#9e2a2b]/10 text-[#9e2a2b] dark:text-[#f07172] border-[#9e2a2b]/25',
  suffix:
    'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800',
};

export function WordHeading({
  word,
  phonetic,
  pos,
  mnemonicBook,
  colorMorphemes,
  colorPos,
  primaryPosPalette,
  showGloss = true,
  sizeCls = 'text-[2.15rem] leading-tight sm:text-5xl lg:text-6xl',
  onSpeak,
}: {
  word: string;
  phonetic?: string;
  pos?: string;
  mnemonicBook?: string;
  colorMorphemes: boolean;
  colorPos: boolean;
  primaryPosPalette: ReturnType<typeof getPosPalette>;
  showGloss?: boolean;
  sizeCls?: string;
  onSpeak?: () => void;
}) {
  const morphemeInfo = analyzeMorphemes(word, mnemonicBook || '');

  return (
    <div className="space-y-1.5 sm:space-y-3 text-center">
      <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 flex-wrap">
        {colorMorphemes && morphemeInfo.hasSplit ? (
          <h2 className={`font-serif-word ${sizeCls} font-bold tracking-tight break-words max-w-full`}>
            {morphemeInfo.parts.map((part, i) => (
              <span key={i} className={MORPHEME_TEXT_CLS[part.role]}>
                {part.text}
              </span>
            ))}
          </h2>
        ) : (
          <h2
            className={`font-serif-word ${sizeCls} font-bold tracking-tight break-words max-w-full ${
              colorPos ? primaryPosPalette.wordTextCls : ''
            }`}
          >
            {word}
          </h2>
        )}

        {onSpeak && (
          <button
            type="button"
            onClick={onSpeak}
            title="朗读发音 (快捷键 R)"
            className="p-2 sm:p-2.5 rounded-full bg-[var(--bg-muted)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        )}
      </div>

      {(phonetic || pos) && (
        <div className="text-xs sm:text-base text-[var(--text-muted)] flex items-center justify-center gap-2 sm:gap-2.5 flex-wrap">
          {phonetic && <span className="font-mono">{phonetic}</span>}
          {pos && (
            <span
              className={`font-serif-word font-bold px-2 sm:px-2.5 py-0.5 rounded-lg text-xs sm:text-sm ${
                colorPos
                  ? primaryPosPalette.badgeCls
                  : 'bg-[var(--bg-muted)] text-[var(--text-main)]'
              }`}
            >
              {pos}
            </span>
          )}
        </div>
      )}

      {colorMorphemes && morphemeInfo.hasSplit && (
        <div className="flex items-center justify-center gap-1 sm:gap-1.5 flex-wrap text-[11px] sm:text-xs">
          {morphemeInfo.parts.map((part, i) => (
            <span key={i} className="inline-flex items-center gap-1">
              {i > 0 && <span className="text-[var(--text-muted)]">+</span>}
              <span
                className={`px-1.5 sm:px-2 py-0.5 rounded-lg border font-medium whitespace-nowrap ${
                  MORPHEME_BADGE_CLS[part.role]
                }`}
              >
                <span className="font-mono font-bold">{part.text}</span>
                {showGloss && part.gloss && (
                  <span className="ml-1 opacity-85">({part.gloss})</span>
                )}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function SenseTextSegments({
  sense,
  tintedBubble,
}: {
  sense: string;
  tintedBubble: boolean;
}) {
  return (
    <>
      {splitParentheticals(sense).map((seg, sIdx) =>
        seg.kind === 'tag' ? (
          <span
            key={sIdx}
            className={`inline-block px-1.5 py-0.5 rounded-md text-xs font-medium whitespace-nowrap self-center ${
              tintedBubble
                ? 'bg-black/[0.07] dark:bg-white/[0.12] text-current opacity-80'
                : 'bg-black/[0.06] dark:bg-white/[0.1] text-[var(--text-muted)]'
            }`}
          >
            {seg.text}
          </span>
        ) : seg.kind === 'paren' ? (
          <span
            key={sIdx}
            className={`text-xs sm:text-sm font-normal break-words ${
              tintedBubble ? 'text-current opacity-75' : 'text-[var(--text-muted)]'
            } ${
              seg.text.length <= 7
                ? 'whitespace-nowrap'
                : seg.text.length <= 14
                ? 'sm:whitespace-nowrap'
                : ''
            }`}
          >
            {seg.text}
          </span>
        ) : (
          <span key={sIdx}>{seg.text}</span>
        )
      )}
    </>
  );
}

export function MeaningRows({
  groups,
  colorPos,
  senseDividerBar = true,
  senseColorBubbles = true,
}: {
  groups: MeaningGroup[];
  colorPos: boolean;
  senseDividerBar?: boolean;
  senseColorBubbles?: boolean;
}) {
  return (
    <div className="space-y-2 sm:space-y-2.5 text-left">
      {groups.map((g, idx) => {
        const palette = getPosPalette(g.pos, g.isPolysemy);
        const senses = g.senses.length > 0 ? g.senses : [g.text];
        const barColorCls = colorPos ? palette.dividerBarCls : 'bg-[var(--accent)]';

        return (
          <div
            key={idx}
            className={`flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-3.5 rounded-2xl px-3 py-2 sm:px-4 sm:py-3 ${
              colorPos
                ? palette.rowCls
                : g.isPolysemy
                ? 'bg-[var(--accent)]/10 border border-[var(--accent)]/30 border-l-4 border-l-[var(--accent)]'
                : 'bg-[var(--bg-muted)]/75 border border-[var(--border-soft)] border-l-4 border-l-[var(--text-main)]/40'
            }`}
          >
            <span
              className={`self-start shrink-0 sm:min-w-[3.75rem] whitespace-nowrap text-center px-2 py-0.5 sm:px-3 sm:py-1 rounded-lg sm:rounded-xl font-serif-word font-extrabold text-xs sm:text-base tracking-wide sm:mt-0.5 ${
                colorPos
                  ? palette.badgeCls
                  : g.isPolysemy
                  ? 'bg-[var(--accent)] text-white shadow-xs'
                  : 'bg-[var(--text-main)] text-[var(--bg-paper)] shadow-xs'
              }`}
            >
              {g.pos}
            </span>

            <div className="flex-1 min-w-0 w-full space-y-1.5">
              {(g.phonetic || g.formNote) && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
                  {g.phonetic && <span>{g.phonetic}</span>}
                  {g.formNote && <span>{g.formNote}</span>}
                </div>
              )}

              {senseDividerBar ? (
                <div className="overflow-x-clip py-0.5">
                  <div className="flex flex-wrap items-center gap-y-1.5 sm:gap-y-2.5 -ml-[17px] sm:-ml-[23px]">
                    {senses.map((sense, senseIdx) => {
                      const bubbleCls =
                        MORANDI_BUBBLE_PALETTE[
                          (idx * 2 + senseIdx) % MORANDI_BUBBLE_PALETTE.length
                        ];
                      return (
                        <span
                          key={senseIdx}
                          className="inline-flex items-center max-w-full"
                        >
                          <span
                            aria-hidden="true"
                            className={`w-[3px] h-4 sm:h-5 rounded-full mx-[7px] sm:mx-[10px] shrink-0 ${barColorCls}`}
                          />
                          {senseColorBubbles ? (
                            <span
                              className={`inline-flex flex-wrap items-baseline gap-x-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.04)] max-w-[calc(100%-17px)] sm:max-w-[calc(100%-23px)] text-[0.96rem] sm:text-[1.22rem] font-bold leading-snug ${bubbleCls}`}
                            >
                              <SenseTextSegments sense={sense} tintedBubble />
                            </span>
                          ) : (
                            <span
                              className={`inline-flex flex-wrap items-baseline gap-x-1.5 py-0.5 max-w-[calc(100%-17px)] sm:max-w-[calc(100%-23px)] text-[1rem] sm:text-[1.26rem] font-bold leading-snug ${
                                colorPos ? palette.meaningTextCls : 'text-[var(--text-main)]'
                              }`}
                            >
                              <SenseTextSegments sense={sense} tintedBubble={false} />
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-1.5 sm:gap-y-2">
                  {senses.map((sense, senseIdx) => {
                    const bubbleCls = senseColorBubbles
                      ? MORANDI_BUBBLE_PALETTE[
                          (idx * 2 + senseIdx) % MORANDI_BUBBLE_PALETTE.length
                        ]
                      : `bg-white/92 dark:bg-white/[0.08] border-black/15 dark:border-white/15 ${
                          colorPos ? palette.meaningTextCls : 'text-[var(--text-main)]'
                        }`;
                    return (
                      <span
                        key={senseIdx}
                        className={`inline-flex flex-wrap items-baseline gap-x-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-xl border shadow-[0_1px_2px_rgba(0,0,0,0.04)] max-w-full text-[0.96rem] sm:text-[1.22rem] font-bold leading-snug ${bubbleCls}`}
                      >
                        <SenseTextSegments
                          sense={sense}
                          tintedBubble={senseColorBubbles}
                        />
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
