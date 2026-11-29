"use client";

import React, { useState } from "react";

export interface WordChip {
  id: string;
  word: string;
}

interface WordChipBuilderProps {
  selectedChips: WordChip[];
  availableChips: WordChip[];
  /** Optional per-chip feedback after checking answer */
  chipCorrectFlags?: boolean[] | null;
  onChange: (nextSelected: WordChip[], nextAvailable: WordChip[]) => void;
  boardTitle?: string;
}

export default function WordChipBuilder({
  selectedChips,
  availableChips,
  chipCorrectFlags = null,
  onChange,
  boardTitle = "✍️ บทความภาษาอังกฤษที่คุณเรียง:",
}: WordChipBuilderProps) {
  // Currently selected chip index in selectedChips for move left/right & insert before/after
  const [activeChipIndex, setActiveChipIndex] = useState<number | null>(null);
  // Insert cursor position (null = append to end; 0..selectedChips.length = insert at that index)
  const [insertIndex, setInsertIndex] = useState<number | null>(null);
  // Desktop Drag & Drop
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const safeActiveIdx =
    activeChipIndex !== null && activeChipIndex >= 0 && activeChipIndex < selectedChips.length
      ? activeChipIndex
      : null;

  const handlePickFromBank = (chip: WordChip) => {
    const nextAvailable = availableChips.filter((c) => c.id !== chip.id);
    const nextSelected = [...selectedChips];

    if (insertIndex !== null && insertIndex >= 0 && insertIndex <= nextSelected.length) {
      nextSelected.splice(insertIndex, 0, chip);
      setInsertIndex(insertIndex + 1);
      setActiveChipIndex(insertIndex);
    } else {
      nextSelected.push(chip);
      setActiveChipIndex(null);
    }
    onChange(nextSelected, nextAvailable);
  };

  const handleRemoveAt = (idx: number) => {
    const chip = selectedChips[idx];
    if (!chip) return;
    const nextSelected = selectedChips.filter((_, i) => i !== idx);
    const nextAvailable = [...availableChips, chip];

    if (safeActiveIdx === idx) {
      setActiveChipIndex(null);
    } else if (safeActiveIdx !== null && safeActiveIdx > idx) {
      setActiveChipIndex(safeActiveIdx - 1);
    }
    if (insertIndex !== null && insertIndex > nextSelected.length) {
      setInsertIndex(nextSelected.length);
    }
    onChange(nextSelected, nextAvailable);
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= selectedChips.length) return;
    const nextSelected = [...selectedChips];
    const [moved] = nextSelected.splice(idx, 1);
    nextSelected.splice(targetIdx, 0, moved);
    setActiveChipIndex(targetIdx);
    onChange(nextSelected, availableChips);
  };

  const handleDrop = (targetIdx: number) => {
    if (draggedIndex === null || draggedIndex === targetIdx) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }
    const nextSelected = [...selectedChips];
    const [moved] = nextSelected.splice(draggedIndex, 1);
    nextSelected.splice(targetIdx, 0, moved);
    setDraggedIndex(null);
    setDragOverIndex(null);
    setActiveChipIndex(targetIdx);
    onChange(nextSelected, availableChips);
  };

  const handleReset = () => {
    const mergedBank = [...availableChips, ...selectedChips].sort(() => 0.5 - Math.random());
    setActiveChipIndex(null);
    setInsertIndex(null);
    onChange([], mergedBank);
  };

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Assembled Playground */}
      <div className="bg-white border-2 border-slate-200 rounded-3xl p-4 sm:p-6 flex flex-col gap-3 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-2">
          <span className="text-xs font-extrabold text-slate-700">{boardTitle}</span>
          {selectedChips.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleRemoveAt(selectedChips.length - 1)}
                className="text-[10px] font-bold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
                title="ลบคำล่าสุดออก"
              >
                ⌫ ลบคำท้าย
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="text-[10px] font-bold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 py-1 rounded-lg transition cursor-pointer"
                title="ล้างทั้งหมด"
              >
                ↺ ล้างกระดาน
              </button>
            </div>
          )}
        </div>

        <div className="text-[10.5px] text-slate-400 font-medium leading-relaxed">
          💡 แตะคำที่เรียงไว้เพื่อ <strong>เลื่อนซ้าย-ขวา</strong> หรือ <strong>แทรกคำตรงกลาง</strong> ได้ทันทีโดยไม่ต้องลบคำข้างหลัง (บนคอมลากวางได้ด้วย)
        </div>

        {/* Active Chip Quick Move & Insert Bar (Touch-friendly for Mobile, iPad & PC) */}
        {safeActiveIdx !== null && selectedChips[safeActiveIdx] && (
          <div className="bg-sky-50/90 border border-sky-200 rounded-2xl px-3 py-2 flex items-center justify-between flex-wrap gap-2">
            <span className="text-[11px] font-extrabold text-sky-900">
              เลือกคำที่ #{safeActiveIdx + 1}: <span className="bg-white px-2 py-0.5 rounded-md border border-sky-200 text-sky-700">{selectedChips[safeActiveIdx].word}</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => handleMove(safeActiveIdx, -1)}
                disabled={safeActiveIdx === 0}
                className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 disabled:opacity-40 text-sky-800 text-[11px] font-bold transition cursor-pointer active:scale-95"
              >
                ⬅️ เลื่อนซ้าย
              </button>
              <button
                type="button"
                onClick={() => handleMove(safeActiveIdx, 1)}
                disabled={safeActiveIdx === selectedChips.length - 1}
                className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 disabled:opacity-40 text-sky-800 text-[11px] font-bold transition cursor-pointer active:scale-95"
              >
                เลื่อนขวา ➡️
              </button>
              <button
                type="button"
                onClick={() => setInsertIndex(safeActiveIdx)}
                className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                  insertIndex === safeActiveIdx
                    ? "bg-sky-600 border-sky-600 text-white"
                    : "bg-white border-sky-200 text-sky-700 hover:bg-sky-100"
                }`}
                title="วางเคอร์เซอร์แทรกคำใหม่ไว้ข้างหน้าคำนี้"
              >
                | แทรกหน้า
              </button>
              <button
                type="button"
                onClick={() => setInsertIndex(safeActiveIdx + 1)}
                className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                  insertIndex === safeActiveIdx + 1
                    ? "bg-sky-600 border-sky-600 text-white"
                    : "bg-white border-sky-200 text-sky-700 hover:bg-sky-100"
                }`}
                title="วางเคอร์เซอร์แทรกคำใหม่ไว้ข้างหลังคำนี้"
              >
                แทรกหลัง |
              </button>
              <button
                type="button"
                onClick={() => handleRemoveAt(safeActiveIdx)}
                className="px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-500 hover:text-white text-rose-600 text-[11px] font-bold transition cursor-pointer"
              >
                ✕ เอาออก
              </button>
            </div>
          </div>
        )}

        {/* Insert Cursor Active Notice */}
        {insertIndex !== null && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-indigo-800 font-bold">
            <span>
              📍 โหมดแทรกคำตรงกลาง: กดเลือกคำจากคลังด้านล่างเพื่อแทรกที่ตำแหน่ง #{insertIndex + 1}
            </span>
            <button
              type="button"
              onClick={() => setInsertIndex(null)}
              className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-[10px] font-extrabold cursor-pointer shrink-0"
            >
              กลับไปต่อท้ายสุด
            </button>
          </div>
        )}

        {/* Selected Chips Box */}
        <div className="flex flex-wrap items-center gap-y-2 gap-x-1.5 min-h-[76px] p-3 bg-slate-50/70 rounded-2xl border border-slate-200">
          {selectedChips.length === 0 ? (
            <p className="text-xs text-slate-400 font-medium italic w-full text-center py-4">
              เริ่มต้นจากกระดานว่าง — คลิกเลือกคำศัพท์จากคลังคำด้านล่างเพื่อเริ่มเรียงบทความ
            </p>
          ) : (
            <>
              {selectedChips.map((chip, idx) => {
                const isSelected = safeActiveIdx === idx;
                const checkFlag = chipCorrectFlags ? chipCorrectFlags[idx] : undefined;

                let chipColorClass =
                  "bg-white border-slate-200 text-slate-800 hover:border-sky-300 hover:bg-sky-50/50";
                if (dragOverIndex === idx) {
                  chipColorClass = "border-sky-500 bg-sky-100 ring-2 ring-sky-300 scale-105";
                } else if (isSelected) {
                  chipColorClass = "bg-sky-50 border-sky-500 text-sky-900 ring-2 ring-sky-200";
                } else if (checkFlag === true) {
                  chipColorClass = "bg-emerald-50 border-emerald-400 text-emerald-900";
                } else if (checkFlag === false) {
                  chipColorClass = "bg-rose-50 border-rose-400 text-rose-900";
                }

                return (
                  <React.Fragment key={chip.id}>
                    {insertIndex === idx && (
                      <span
                        className="inline-block w-1 h-7 bg-indigo-500 rounded-full animate-pulse mx-0.5"
                        title="ตำแหน่งแทรกคำใหม่"
                      />
                    )}
                    <div
                      draggable
                      onDragStart={() => setDraggedIndex(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverIndex(idx);
                      }}
                      onDrop={() => handleDrop(idx)}
                      onClick={() => setActiveChipIndex(isSelected ? null : idx)}
                      className={`cursor-pointer select-none px-2.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold border transition shadow-2xs flex items-center gap-1.5 group ${chipColorClass}`}
                      title="แตะเพื่อเลื่อนซ้าย-ขวา หรือแทรกคำหน้า/หลัง"
                    >
                      {checkFlag === true && (
                        <span className="text-[10px] text-emerald-600 font-black">✓</span>
                      )}
                      {checkFlag === false && (
                        <span className="text-[10px] text-rose-600 font-black">✕</span>
                      )}
                      <span>{chip.word}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveAt(idx);
                        }}
                        className="text-[10px] text-slate-300 hover:text-rose-600 font-extrabold ml-0.5 px-0.5 cursor-pointer"
                        title="เอาคำนี้ออก"
                      >
                        ✕
                      </button>
                    </div>
                  </React.Fragment>
                );
              })}
              {insertIndex === selectedChips.length && (
                <span
                  className="inline-block w-1 h-7 bg-indigo-500 rounded-full animate-pulse mx-0.5"
                  title="ตำแหน่งแทรกคำใหม่"
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* Word Bank Chips Area */}
      <div className="bg-white/90 border border-[#E5E0DC] rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
            <span>📦</span>
            <span>คลังคำศัพท์ที่ให้เลือก ({availableChips.length} คำ):</span>
          </span>
          <span className="text-[10px] text-slate-400">
            {insertIndex !== null ? `คลิกเพื่อแทรกที่ตำแหน่ง #${insertIndex + 1}` : "คลิกที่คำศัพท์เพื่อนำไปต่อท้าย"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-h-[60px] p-2 bg-slate-50/50 rounded-2xl border border-slate-100">
          {availableChips.length === 0 ? (
            <p className="text-xs text-slate-400 font-medium italic w-full text-center py-2">
              เลือกคำศัพท์ไปหมดแล้ว! กดปุ่ม &quot;ตรวจคำตอบ&quot; ด้านบนได้เลย
            </p>
          ) : (
            availableChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => handlePickFromBank(chip)}
                className="bg-white hover:bg-sky-50 active:scale-95 border border-slate-200 hover:border-sky-300 text-slate-700 hover:text-sky-800 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition shadow-2xs cursor-pointer"
              >
                {chip.word}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
