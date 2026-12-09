"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Word } from "../types";
import { CardData } from "../utils/fallbackGenerator";
import { diffWordLists, isRealGeneratedCard, normalizeWordToken, WordDiffResult } from "../utils/quizDiff";
import SentenceThreeFieldNote, { hasSentenceNoteContent } from "./SentenceThreeFieldNote";

type PatternPlayMode = "listening" | "fillBlank" | "translate";

interface PatternSentenceItem {
  id: string; // `${wordId}::s${sentenceIdx}`
  wordId: string;
  wordLabel: string;
  sentenceIdx: number;
  structure: string;
  sentence: string;
  translation: string;
}

interface PatternTrainerGameProps {
  vocab: Word[];
  cardCache: Record<string, CardData>;
  masteredIds: string[];
  notes: Record<string, string>;
  onSaveNote: (noteKey: string, value: string) => void;
  onWordClick: (cleanWord: string, sourceWordId: string) => void;
  speakWord: (rawText: string, customVoice?: string, customRate?: string) => void;
  ttsSpeakingText: string | null;
  onScoreResult?: (isCorrect: boolean) => void;
  onGoToFlashcards: () => void;
}

const GRAMMAR_PRIORITY_WORDS = new Set([
  "is", "am", "are", "was", "were", "will", "would", "can", "could",
  "should", "must", "have", "has", "had", "did", "do", "does", "been", "being",
]);

function buildFillBlanks(sentence: string, distractorPool: string[]) {
  const tokens = sentence.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { tokens: [], blankIndices: [] as number[], options: [] as { id: string; word: string }[] };
  }

  // Pick 1–2 indices to blank out (prioritize grammar auxiliaries/verbs or mid-sentence content words)
  const targetCount = tokens.length >= 6 ? 2 : 1;
  const candidateIndices: number[] = [];

  tokens.forEach((tok, idx) => {
    const norm = normalizeWordToken(tok);
    if (GRAMMAR_PRIORITY_WORDS.has(norm)) {
      candidateIndices.push(idx);
    }
  });

  // Also add content words (length >= 3)
  const fallbackIndices = tokens
    .map((tok, idx) => ({ idx, len: normalizeWordToken(tok).length }))
    .filter((x) => x.len >= 3 && !candidateIndices.includes(x.idx))
    .sort(() => 0.5 - Math.random())
    .map((x) => x.idx);

  const combined = [...candidateIndices, ...fallbackIndices];
  const chosen = combined.slice(0, targetCount).sort((a, b) => a - b);
  if (chosen.length === 0) chosen.push(Math.min(1, tokens.length - 1));

  const correctAnswers = chosen.map((idx) => tokens[idx]);
  const correctNormSet = new Set(correctAnswers.map(normalizeWordToken));

  // Add up to 3 distractors from other sentences
  const distractors = distractorPool
    .filter((w) => {
      const n = normalizeWordToken(w);
      return n.length >= 2 && !correctNormSet.has(n);
    })
    .sort(() => 0.5 - Math.random())
    .slice(0, 3);

  const options = [...correctAnswers, ...distractors]
    .map((word, i) => ({ id: `opt-${i}-${Math.random().toString(36).slice(2, 6)}`, word }))
    .sort(() => 0.5 - Math.random());

  return { tokens, blankIndices: chosen, options };
}

export default function PatternTrainerGame({
  vocab,
  cardCache,
  masteredIds,
  notes,
  onSaveNote,
  onWordClick,
  speakWord,
  ttsSpeakingText,
  onScoreResult,
  onGoToFlashcards,
}: PatternTrainerGameProps) {
  const [playMode, setPlayMode] = useState<PatternPlayMode>("listening");
  const [selectedPatterns, setSelectedPatterns] = useState<string[]>([]); // empty = ALL patterns
  const [autoPlayAudio, setAutoPlayAudio] = useState(true);

  const [sessionItems, setSessionItems] = useState<PatternSentenceItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isRetryWrongMode, setIsRetryWrongMode] = useState(false);
  const [roundFinished, setRoundFinished] = useState(false);

  // Per-question states
  const [typedAnswer, setTypedAnswer] = useState("");
  const [filledBlanks, setFilledBlanks] = useState<(string | null)[]>([]);
  const [diffResult, setDiffResult] = useState<WordDiffResult | null>(null);
  const [showReveal, setShowReveal] = useState(false);
  const [showThaiHint, setShowThaiHint] = useState(false);
  const [showSentenceNote, setShowSentenceNote] = useState(false);

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [wrongIds, setWrongIds] = useState<string[]>([]);

  // Collect ALL real sentences from MASTERED cards
  const { allMasteredSentences, patternCounts, distractorWords } = useMemo(() => {
    const masteredSet = new Set(masteredIds);
    const items: PatternSentenceItem[] = [];
    const countsMap = new Map<string, number>();
    const allWordsSet = new Set<string>();

    for (const key of Object.keys(cardCache)) {
      if (!masteredSet.has(key)) continue;
      const card = cardCache[key];
      if (!isRealGeneratedCard(card)) continue;
      const vocabMatch = vocab.find((v) => v.id === key);

      card.sentences.forEach((s, idx) => {
        const cleanSentence = (s.sentence || "").trim();
        const cleanStructure = (s.structure || "Other").trim();
        if (!cleanSentence) return;

        items.push({
          id: `${key}::s${idx}`,
          wordId: key,
          wordLabel: vocabMatch?.word || key,
          sentenceIdx: idx,
          structure: cleanStructure,
          sentence: cleanSentence,
          translation: (s.translation || "").trim(),
        });

        countsMap.set(cleanStructure, (countsMap.get(cleanStructure) || 0) + 1);
        cleanSentence.split(/\s+/).forEach((w) => {
          if (w.trim()) allWordsSet.add(w.trim());
        });
      });
    }

    const sortedPatterns = Array.from(countsMap.entries()).sort((a, b) => b[1] - a[1]);
    return {
      allMasteredSentences: items,
      patternCounts: sortedPatterns,
      distractorWords: Array.from(allWordsSet),
    };
  }, [cardCache, masteredIds, vocab]);

  const startSession = useCallback(
    (patternsOverride?: string[], customSubset?: PatternSentenceItem[]) => {
      const activePatterns = patternsOverride ?? selectedPatterns;
      const filtered = customSubset
        ? [...customSubset]
        : activePatterns.length === 0
        ? [...allMasteredSentences]
        : allMasteredSentences.filter((item) => activePatterns.includes(item.structure));

      const shuffled = filtered.sort(() => 0.5 - Math.random());

      setIsRetryWrongMode(Boolean(customSubset));
      setSessionItems(shuffled);
      setCurrentIdx(0);
      setTypedAnswer("");
      setFilledBlanks([]);
      setDiffResult(null);
      setShowReveal(false);
      setShowThaiHint(false);
      setShowSentenceNote(false);
      setCompletedIds([]);
      setWrongIds([]);
      setRoundFinished(false);
    },
    [allMasteredSentences, selectedPatterns]
  );

  // Initialize session when mastered sentences load
  useEffect(() => {
    if (allMasteredSentences.length > 0 && sessionItems.length === 0 && !roundFinished) {
      startSession([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMasteredSentences.length]);

  const currentItem = sessionItems[currentIdx] || null;

  // Build fill-in-the-blank structure for current item
  const fillBlankData = useMemo(() => {
    if (!currentItem) return { tokens: [], blankIndices: [] as number[], options: [] as { id: string; word: string }[] };
    return buildFillBlanks(currentItem.sentence, distractorWords);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.id, currentIdx]);

  // Reset filledBlanks whenever question changes
  useEffect(() => {
    setFilledBlanks(new Array(fillBlankData.blankIndices.length).fill(null));
  }, [fillBlankData.blankIndices.length, currentItem?.id, currentIdx]);

  // Auto-play audio in Listening mode
  useEffect(() => {
    if (playMode === "listening" && autoPlayAudio && currentItem && !roundFinished) {
      const timer = setTimeout(() => {
        speakWord(currentItem.sentence, undefined, "-2%");
      }, 240);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playMode, currentItem?.id, currentIdx, roundFinished]);

  const togglePattern = (pattern: string) => {
    const next = selectedPatterns.includes(pattern)
      ? selectedPatterns.filter((p) => p !== pattern)
      : [...selectedPatterns, pattern];
    setSelectedPatterns(next);
    startSession(next);
  };

  const resetQuestionState = (nextIndex: number) => {
    setCurrentIdx(nextIndex);
    setTypedAnswer("");
    setDiffResult(null);
    setShowReveal(false);
    setShowThaiHint(false);
    setShowSentenceNote(false);
  };

  const handleCheckAnswer = () => {
    if (!currentItem) return;
    const targetTokens = currentItem.sentence.split(/\s+/).filter(Boolean);

    let userTokens: string[] = [];
    if (playMode === "fillBlank") {
      if (filledBlanks.some((b) => !b)) return;
      userTokens = fillBlankData.tokens.map((tok, idx) => {
        const blankSlot = fillBlankData.blankIndices.indexOf(idx);
        return blankSlot !== -1 ? (filledBlanks[blankSlot] || "") : tok;
      });
    } else {
      if (!typedAnswer.trim()) return;
      userTokens = typedAnswer.trim().split(/\s+/).filter(Boolean);
    }

    const result = diffWordLists(userTokens, targetTokens);
    setDiffResult(result);

    if (result.isPerfect) {
      if (!completedIds.includes(currentItem.id)) {
        setCompletedIds((prev) => [...prev, currentItem.id]);
        onScoreResult?.(true);
      }
    } else {
      if (!wrongIds.includes(currentItem.id)) {
        setWrongIds((prev) => [...prev, currentItem.id]);
      }
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 < sessionItems.length) {
      resetQuestionState(currentIdx + 1);
    } else {
      setRoundFinished(true);
    }
  };

  const handleFillOptionClick = (word: string) => {
    const firstEmpty = filledBlanks.findIndex((b) => b === null);
    if (firstEmpty === -1) return;
    const next = [...filledBlanks];
    next[firstEmpty] = word;
    setFilledBlanks(next);
    if (diffResult) setDiffResult(null);
  };

  const handleClearBlankSlot = (slotIdx: number) => {
    const next = [...filledBlanks];
    next[slotIdx] = null;
    setFilledBlanks(next);
    if (diffResult) setDiffResult(null);
  };

  // Render clickable English words so user can add/edit translations & notes right from the game!
  const renderClickableSentence = (sentence: string, sourceWordId: string) => {
    return sentence.split(/(\s+)/).map((part, idx) => {
      if (!part.trim()) return <span key={idx}>{part}</span>;
      const cleanWord = part.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, "");
      if (!cleanWord) return <span key={idx}>{part}</span>;
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onWordClick(cleanWord, sourceWordId)}
          className="inline hover:bg-amber-100 hover:text-amber-900 rounded px-0.5 transition cursor-pointer underline decoration-dotted decoration-slate-300 underline-offset-4"
          title={`คลิกเพื่อเพิ่ม/แก้ไขคำแปลและโน๊ตของ "${cleanWord}"`}
        >
          {part}
        </button>
      );
    });
  };

  const wrongItemsList = useMemo(
    () => sessionItems.filter((item) => wrongIds.includes(item.id)),
    [sessionItems, wrongIds]
  );

  const currentNoteKey = currentItem ? currentItem.id : "";
  const currentHasNote = currentNoteKey ? hasSentenceNoteContent(notes[currentNoteKey]) : false;

  if (allMasteredSentences.length === 0) {
    return (
      <div className="w-full bg-white/95 border border-[#E5E0DC] rounded-3xl p-8 text-center flex flex-col items-center gap-3 shadow-sm">
        <span className="text-4xl">🧠</span>
        <h3 className="text-base font-extrabold text-slate-800">
          ยังไม่มีประโยคจากคำศัพท์ที่กด &quot;จำได้แล้ว&quot;
        </h3>
        <p className="text-xs text-slate-500 max-w-md leading-relaxed">
          เกมนี้จะดึงทุกแพทเทิร์นประโยคจากคำศัพท์ที่คุณเคยเจนบทความและกด &quot;จำได้แล้ว&quot; เท่านั้น ลองไปฝึกและกด Mastered ในหน้า Grammar Cards ก่อนนะครับ
        </p>
        <button
          type="button"
          onClick={onGoToFlashcards}
          className="mt-1 px-5 py-2.5 rounded-xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-extrabold transition shadow-sm cursor-pointer"
        >
          📖 ไปหน้า Grammar Cards
        </button>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Pattern Filter + 3-Mode Selector */}
      <div className="bg-white/95 border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-3.5">
        {/* 3 Play Modes */}
        <div className="flex flex-col gap-1.5 border-b border-slate-100 pb-3">
          <span className="text-[11px] font-bold text-slate-500">เลือกวิธีเล่น (3 โหมด):</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setPlayMode("listening");
                setDiffResult(null);
                setTypedAnswer("");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                playMode === "listening"
                  ? "bg-sky-50 border-sky-400 text-sky-800 shadow-2xs"
                  : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>🎧</span>
              <span>ฟังประโยคแล้วพิมพ์</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlayMode("fillBlank");
                setDiffResult(null);
              }}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                playMode === "fillBlank"
                  ? "bg-indigo-50 border-indigo-400 text-indigo-800 shadow-2xs"
                  : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>🧩</span>
              <span>เติมคำในช่องว่าง</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlayMode("translate");
                setDiffResult(null);
                setTypedAnswer("");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                playMode === "translate"
                  ? "bg-amber-50 border-amber-400 text-amber-800 shadow-2xs"
                  : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>✍️</span>
              <span>เขียนอังกฤษจากไทย</span>
            </button>
          </div>
        </div>

        {/* All Mastered Patterns Multi-Select */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-[11px] font-bold text-slate-500">
              เลือกแพทเทิร์นที่ต้องการฝึก (เลือกได้หลายอันพร้อมกัน • ทั้งหมด {patternCounts.length} แพทเทิร์น):
            </span>
            <button
              type="button"
              onClick={() => startSession(selectedPatterns)}
              className="text-[11px] font-bold text-slate-500 hover:text-[#A28C89] bg-slate-50 hover:bg-[#F5F1EE] border border-slate-200 px-3 py-1 rounded-xl transition cursor-pointer"
            >
              🔀 สุ่มลำดับใหม่
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
            <button
              type="button"
              onClick={() => {
                setSelectedPatterns([]);
                startSession([]);
              }}
              className={`px-3 py-1 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                selectedPatterns.length === 0
                  ? "bg-[#A28C89] border-[#A28C89] text-white shadow-2xs"
                  : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              ทั้งหมด ({allMasteredSentences.length})
            </button>

            {patternCounts.map(([pattern, count]) => {
              const isSelected = selectedPatterns.includes(pattern);
              return (
                <button
                  key={pattern}
                  type="button"
                  onClick={() => togglePattern(pattern)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border font-mono transition cursor-pointer ${
                    isSelected
                      ? "bg-[#e6f4ff] border-sky-500 text-[#0958d9] shadow-2xs"
                      : "bg-white border-slate-200 text-slate-600 hover:border-sky-300 hover:bg-sky-50/40"
                  }`}
                >
                  {isSelected ? "✓ " : ""}{pattern} <span className="opacity-70">({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* End-of-Round Summary */}
      {roundFinished ? (
        <div className="bg-white border border-[#E5E0DC] rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col items-center gap-5 text-center">
          <span className="text-5xl">{wrongItemsList.length === 0 ? "🏆" : "🎯"}</span>
          <div>
            <h3 className="text-xl font-black text-slate-800">
              {wrongItemsList.length === 0
                ? "ยอดเยี่ยมมาก! ทำถูกครบทุกประโยค!"
                : "จบรอบฝึกตามแพทเทิร์นแล้ว!"}
            </h3>
            <p className="text-sm font-bold text-slate-500 mt-1">
              ถูกทั้งหมด <strong className="text-emerald-600">{completedIds.length}</strong> / {sessionItems.length} ประโยค
              {wrongItemsList.length > 0 && (
                <> • ผิด <strong className="text-rose-600">{wrongItemsList.length}</strong> ประโยค</>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {wrongItemsList.length > 0 && (
              <button
                type="button"
                onClick={() => startSession(selectedPatterns, wrongItemsList)}
                className="px-5 py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-extrabold transition shadow-md cursor-pointer"
              >
                🔁 ทวนเฉพาะข้อที่ผิด ({wrongItemsList.length} ประโยค)
              </button>
            )}
            <button
              type="button"
              onClick={() => startSession(selectedPatterns)}
              className="px-5 py-3 rounded-2xl bg-[#A28C89] hover:bg-[#8E7774] text-white text-xs font-extrabold transition shadow-md cursor-pointer"
            >
              🔄 เริ่มรอบใหม่
            </button>
          </div>
        </div>
      ) : (
        currentItem && (
          <div className="bg-white border border-[#E5E0DC] rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col gap-4">
            {/* Top Progress + Pattern Badge + Linked Sentence Note Button */}
            <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-extrabold text-slate-500">
                  ข้อ {currentIdx + 1} / {sessionItems.length}
                </span>
                <span className="text-[10.5px] font-extrabold bg-[#e6f4ff] text-[#0958d9] border border-[#d2e9ff] px-2.5 py-0.5 rounded-md font-mono">
                  {currentItem.structure}
                </span>
                {isRetryWrongMode && (
                  <span className="text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full">
                    🔁 ทวนข้อผิด
                  </span>
                )}
              </div>

              {/* Linked Per-Sentence Note Toggle */}
              <button
                type="button"
                onClick={() => setShowSentenceNote((p) => !p)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition flex items-center gap-1.5 cursor-pointer ${
                  showSentenceNote
                    ? "bg-[#F5F1EE] border-[#A28C89] text-[#8E7774]"
                    : currentHasNote
                    ? "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800"
                    : "bg-slate-50 hover:bg-[#FAF7F5] border-slate-200 text-slate-600"
                }`}
                title="โน๊ตเฉพาะประโยคนี้ (ลิ้งค์ตรงกับป้ายแพทเทิร์นในหน้าการ์ดบทความ)"
              >
                <span>{showSentenceNote ? "🙈 ซ่อนโน๊ตประโยคนี้" : currentHasNote ? "📝 ดูโน๊ตประโยคนี้" : "📝 เพิ่มโน๊ตประโยคนี้"}</span>
                {currentHasNote && !showSentenceNote && (
                  <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                )}
              </button>
            </div>

            {/* Linked Per-Sentence Note Editor (Synced directly with Grammar Card's pattern pill!) */}
            {showSentenceNote && (
              <div className="space-y-1">
                <p className="text-[10.5px] font-bold text-[#A28C89] px-1">
                  🔗 โน๊ตนี้ลิ้งค์กับประโยคของคำว่า &quot;{currentItem.wordLabel}&quot; ในหน้าการ์ดบทความโดยตรง
                </p>
                <SentenceThreeFieldNote
                  noteKey={currentNoteKey}
                  rawValue={notes[currentNoteKey] || ""}
                  onSave={onSaveNote}
                  speakWord={speakWord}
                />
              </div>
            )}

            {/* MODE 1: LISTENING */}
            {playMode === "listening" && (
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakWord(currentItem.sentence, undefined, "-2%")}
                    className={`flex-1 min-w-[160px] py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold transition shadow-sm flex items-center justify-center gap-2 cursor-pointer ${
                      ttsSpeakingText === currentItem.sentence
                        ? "bg-sky-600 text-white animate-pulse"
                        : "bg-gradient-to-r from-sky-500 to-teal-500 hover:from-sky-600 hover:to-teal-600 text-white"
                    }`}
                  >
                    <span>🔊</span>
                    <span>{ttsSpeakingText === currentItem.sentence ? "กำลังอ่าน..." : "ฟังเสียงประโยค"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => speakWord(currentItem.sentence, undefined, "-25%")}
                    className="py-3 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-extrabold transition cursor-pointer"
                  >
                    🐢 ฟังช้า
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowThaiHint((p) => !p)}
                    className="py-3 px-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold transition cursor-pointer"
                  >
                    {showThaiHint ? "🙈 ซ่อนคำแปลไทย" : "👀 แอบดูคำแปลไทย"}
                  </button>
                </div>

                <label className="flex items-center gap-2 text-[11px] font-bold text-slate-500 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoPlayAudio}
                    onChange={(e) => setAutoPlayAudio(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-[#A28C89] cursor-pointer"
                  />
                  <span>อ่านเสียงอัตโนมัติเมื่อขึ้นข้อใหม่</span>
                </label>

                {showThaiHint && (
                  <div className="bg-[#f8faff] border border-sky-100 rounded-2xl p-3 text-xs sm:text-sm font-semibold text-slate-700">
                    📜 {currentItem.translation}
                  </div>
                )}

                <input
                  type="text"
                  value={typedAnswer}
                  onChange={(e) => {
                    setTypedAnswer(e.target.value);
                    if (diffResult) setDiffResult(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (diffResult?.isPerfect) handleNext();
                      else handleCheckAnswer();
                    }
                  }}
                  placeholder="ฟังเสียงแล้วพิมพ์ประโยคภาษาอังกฤษที่ได้ยิน... (กด Enter เพื่อตรวจ)"
                  className="w-full bg-slate-50 border-2 border-slate-200 focus:border-sky-400 focus:bg-white rounded-2xl px-4 py-3 text-sm sm:text-base font-semibold text-slate-800 outline-none transition"
                />
              </div>
            )}

            {/* MODE 2: FILL IN THE BLANKS */}
            {playMode === "fillBlank" && (
              <div className="flex flex-col gap-4">
                <div className="bg-[#f8faff] border border-sky-100 rounded-2xl p-3.5 text-xs sm:text-sm font-semibold text-slate-700">
                  📜 {currentItem.translation}
                </div>

                {/* Sentence with clickable words & blank slots */}
                <div className="bg-slate-50/80 border-2 border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-x-1.5 gap-y-2 text-sm sm:text-base font-bold text-slate-800 leading-relaxed">
                  {fillBlankData.tokens.map((tok, idx) => {
                    const blankSlot = fillBlankData.blankIndices.indexOf(idx);
                    if (blankSlot !== -1) {
                      const filled = filledBlanks[blankSlot];
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => filled && handleClearBlankSlot(blankSlot)}
                          className={`min-w-[78px] px-3 py-1 rounded-xl border-2 text-sm font-extrabold transition cursor-pointer ${
                            filled
                              ? "bg-indigo-50 border-indigo-400 text-indigo-800 hover:bg-rose-50 hover:border-rose-300"
                              : "bg-white border-dashed border-sky-400 text-sky-400"
                          }`}
                          title={filled ? "แตะเพื่อนำคำนี้ออก" : "เลือกคำจากด้านล่างมาเติม"}
                        >
                          {filled || "______"}
                        </button>
                      );
                    }
                    const cleanWord = tok.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, "");
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => cleanWord && onWordClick(cleanWord, currentItem.wordId)}
                        className="hover:bg-amber-100 hover:text-amber-900 rounded px-0.5 transition cursor-pointer"
                        title={`คลิกเพื่อเพิ่ม/แก้ไขคำแปลของ "${cleanWord}"`}
                      >
                        {tok}
                      </button>
                    );
                  })}
                </div>

                {/* Word Options Bank */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500">
                    กดเลือกคำเพื่อเติมลงในช่องว่าง (แตะคำในประโยคเพื่อเพิ่มคำแปล/โน๊ตได้ด้วย):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {fillBlankData.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleFillOptionClick(opt.word)}
                        className="px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-800 text-xs sm:text-sm font-bold transition shadow-2xs cursor-pointer active:scale-95"
                      >
                        {opt.word}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* MODE 3: THAI -> ENGLISH WRITING */}
            {playMode === "translate" && (
              <div className="flex flex-col gap-3.5">
                <div className="bg-[#f8faff] border border-sky-100 rounded-2xl p-4 flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-sky-700">
                    ✍️ แต่งเป็นประโยคภาษาอังกฤษตามแพทเทิร์น <span className="font-mono bg-white px-2 py-0.5 rounded border border-sky-200">{currentItem.structure}</span>:
                  </span>
                  <p className="text-base font-bold text-slate-800 leading-relaxed">
                    {currentItem.translation}
                  </p>
                </div>

                <input
                  type="text"
                  value={typedAnswer}
                  onChange={(e) => {
                    setTypedAnswer(e.target.value);
                    if (diffResult) setDiffResult(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (diffResult?.isPerfect) handleNext();
                      else handleCheckAnswer();
                    }
                  }}
                  placeholder="พิมพ์ประโยคภาษาอังกฤษที่นี่... (กด Enter เพื่อตรวจ)"
                  className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-400 focus:bg-white rounded-2xl px-4 py-3 text-sm sm:text-base font-semibold text-slate-800 outline-none transition"
                />
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCheckAnswer}
                disabled={
                  playMode === "fillBlank"
                    ? filledBlanks.some((b) => !b)
                    : !typedAnswer.trim()
                }
                className="flex-1 min-w-[150px] bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 text-white font-black text-sm py-3 px-6 rounded-2xl transition shadow-md cursor-pointer"
              >
                ✅ ตรวจคำตอบ
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowReveal((p) => !p);
                  if (!showReveal && !wrongIds.includes(currentItem.id)) {
                    setWrongIds((prev) => [...prev, currentItem.id]);
                  }
                }}
                className="py-3 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-extrabold text-xs transition cursor-pointer"
              >
                {showReveal ? "🙈 ซ่อนเฉลย" : "💡 ดูเฉลย"}
              </button>

              <button
                type="button"
                onClick={handleNext}
                className="py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition cursor-pointer"
              >
                {currentIdx + 1 < sessionItems.length ? "ข้อถัดไป ➔" : "สรุปผล 🏆"}
              </button>
            </div>

            {/* Correct Result */}
            {diffResult && diffResult.isPerfect && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <p className="text-xs font-black text-emerald-800">🎉 ถูกต้องเป๊ะ 100%!</p>
                  <p className="text-sm font-bold text-slate-800">
                    {renderClickableSentence(currentItem.sentence, currentItem.wordId)}
                  </p>
                  <p className="text-xs text-emerald-700">{currentItem.translation}</p>
                  <span className="text-[10px] text-slate-400">💡 แตะที่คำศัพท์ภาษาอังกฤษเพื่อเพิ่มคำแปล/โน๊ตเข้าคลังได้ทันที</span>
                </div>
                <button
                  type="button"
                  onClick={handleNext}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-5 py-2.5 rounded-xl transition shadow-sm whitespace-nowrap cursor-pointer"
                >
                  {currentIdx + 1 < sessionItems.length ? "ข้อถัดไป ➔" : "สรุปคะแนน 🏆"}
                </button>
              </div>
            )}

            {/* Incorrect Diff Result */}
            {diffResult && !diffResult.isPerfect && (
              <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-black text-rose-900">
                    ❌ ยังมีจุดผิด — ถูก {diffResult.correctCount} / {diffResult.totalTarget} คำ
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">
                    🟢 ถูก • 🔴 ผิด (ขีดฆ่า → คำที่ถูก) • 🟠 ขาดคำ
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 bg-white p-3 rounded-xl border border-rose-100 text-xs sm:text-sm font-semibold">
                  {diffResult.segments.map((seg, idx) => {
                    if (seg.type === "correct") {
                      return (
                        <span key={idx} className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                          {seg.word}
                        </span>
                      );
                    }
                    if (seg.type === "wrong") {
                      return (
                        <span key={idx} className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md">
                          <span className="text-rose-600 line-through">{seg.userWord}</span>
                          <span className="text-slate-400 text-[10px]">→</span>
                          <span className="text-emerald-700 font-extrabold">{seg.expectedWord}</span>
                        </span>
                      );
                    }
                    if (seg.type === "missing") {
                      return (
                        <span key={idx} className="text-amber-800 bg-amber-50 border border-dashed border-amber-400 px-1.5 py-0.5 rounded-md">
                          +{seg.expectedWord}
                        </span>
                      );
                    }
                    return (
                      <span key={idx} className="text-rose-600 bg-rose-50 border border-rose-200 line-through px-1.5 py-0.5 rounded-md">
                        {seg.userWord}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Answer Reveal (with clickable words to add translation/note!) */}
            {showReveal && (
              <div className="bg-[#FAF7F5] border border-[#E5DDD8] rounded-2xl p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-extrabold text-[#8E7774]">
                    💡 เฉลยประโยค ({currentItem.structure}):
                  </span>
                  <button
                    type="button"
                    onClick={() => speakWord(currentItem.sentence, undefined, "-2%")}
                    className="text-[11px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
                  >
                    🔊 ฟังเสียงเฉลย
                  </button>
                </div>
                <div className="text-sm sm:text-base font-bold text-slate-800 bg-white p-3 rounded-xl border border-[#E5DDD8] leading-relaxed">
                  {renderClickableSentence(currentItem.sentence, currentItem.wordId)}
                </div>
                <p className="text-xs font-medium text-slate-600">📜 {currentItem.translation}</p>
                <span className="text-[10px] text-slate-400">
                  💡 แตะคำศัพท์ภาษาอังกฤษด้านบนเพื่อเพิ่ม/แก้ไขคำแปลและโน๊ตเข้าคลังได้ทันที
                </span>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
