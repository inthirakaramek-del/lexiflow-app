"use client";

import React, { useEffect, useRef, useState } from "react";
import { hasCardNoteContent } from "./CardNoteEditor";

export interface ThreeFieldEntry {
  id: string;
  english: string;
  pattern: string;
  thai: string;
}

const THREE_FIELD_PREFIX = "__LF3NOTE__:";

function createEmptyEntry(): ThreeFieldEntry {
  return {
    id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    english: "",
    pattern: "",
    thai: "",
  };
}

export function parseThreeFieldNote(raw?: string): ThreeFieldEntry[] {
  if (!raw || !raw.trim()) return [createEmptyEntry()];
  if (raw.startsWith(THREE_FIELD_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(THREE_FIELD_PREFIX.length));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item: any, idx: number) => ({
          id: typeof item?.id === "string" ? item.id : `e-${idx}`,
          english: typeof item?.english === "string" ? item.english : "",
          pattern: typeof item?.pattern === "string" ? item.pattern : "",
          thai: typeof item?.thai === "string" ? item.thai : "",
        }));
      }
    } catch {
      return [createEmptyEntry()];
    }
  }
  return [createEmptyEntry()];
}

export function serializeThreeFieldNote(entries: ThreeFieldEntry[]): string {
  const nonEmpty = entries.filter(
    (e) => e.english.trim() || e.pattern.trim() || e.thai.trim()
  );
  if (nonEmpty.length === 0) return "";
  return THREE_FIELD_PREFIX + JSON.stringify(nonEmpty);
}

export function hasSentenceNoteContent(raw?: string): boolean {
  if (!raw || !raw.trim()) return false;
  if (raw.startsWith(THREE_FIELD_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(THREE_FIELD_PREFIX.length));
      if (Array.isArray(parsed)) {
        return parsed.some(
          (e: any) =>
            (typeof e?.english === "string" && e.english.trim().length > 0) ||
            (typeof e?.pattern === "string" && e.pattern.trim().length > 0) ||
            (typeof e?.thai === "string" && e.thai.trim().length > 0)
        );
      }
    } catch {
      return false;
    }
    return false;
  }
  return hasCardNoteContent(raw);
}

interface SentenceThreeFieldNoteProps {
  noteKey: string;
  rawValue: string;
  onSave: (noteKey: string, serialized: string) => void;
  speakWord?: (rawText: string, customVoice?: string, customRate?: string) => void;
}

export default function SentenceThreeFieldNote({
  noteKey,
  rawValue,
  onSave,
  speakWord,
}: SentenceThreeFieldNoteProps) {
  const [entries, setEntries] = useState<ThreeFieldEntry[]>(() =>
    parseThreeFieldNote(rawValue)
  );
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKeyRef = useRef<string>(noteKey);

  useEffect(() => {
    if (lastKeyRef.current !== noteKey) {
      lastKeyRef.current = noteKey;
      setEntries(parseThreeFieldNote(rawValue));
      setSaveState("saved");
    }
  }, [noteKey, rawValue]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const persist = (nextEntries: ThreeFieldEntry[], immediate = false) => {
    setEntries(nextEntries);
    const serialized = serializeThreeFieldNote(nextEntries);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (immediate) {
      onSave(noteKey, serialized);
      setSaveState("saved");
      return;
    }

    setSaveState("saving");
    debounceRef.current = setTimeout(() => {
      onSave(noteKey, serialized);
      setSaveState("saved");
    }, 450);
  };

  const updateField = (
    idx: number,
    field: "english" | "pattern" | "thai",
    value: string
  ) => {
    const next = entries.map((item, i) =>
      i === idx ? { ...item, [field]: value } : item
    );
    persist(next);
  };

  const handleAddEntry = () => {
    setEntries((prev) => [...prev, createEmptyEntry()]);
  };

  const handleDeleteEntry = (idx: number) => {
    if (entries.length === 1) {
      persist([createEmptyEntry()], true);
      return;
    }
    const next = entries.filter((_, i) => i !== idx);
    persist(next, true);
  };

  const handleClearAll = () => {
    if (!hasSentenceNoteContent(serializeThreeFieldNote(entries))) return;
    if (!confirm("ต้องการลบโน๊ต 3 ช่องของประโยคนี้ทั้งหมดใช่หรือไม่?")) return;
    persist([createEmptyEntry()], true);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="bg-white/95 rounded-2xl p-3 sm:p-4 border border-[#E5DDD8] space-y-3 shadow-2xs"
    >
      <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
        <span className="text-[11px] font-extrabold text-[#8E7774] flex items-center gap-1.5">
          <span>📝</span>
          <span>โน๊ต 3 ช่องของประโยคนี้ (พิมพ์เองได้อิสระ)</span>
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold text-slate-400">
            {saveState === "saving" ? "กำลังบันทึก..." : "✓ บันทึกอัตโนมัติ"}
          </span>
          <button
            type="button"
            onClick={handleClearAll}
            className="text-[10px] font-bold text-slate-400 hover:text-rose-500 transition cursor-pointer"
          >
            ล้างโน๊ต
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {entries.map((entry, idx) => (
          <div
            key={entry.id}
            className="bg-[#FCFBF9] border border-[#E5DDD8] rounded-xl p-3 space-y-2.5"
          >
            {entries.length > 1 && (
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400">
                  ชุดที่ {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteEntry(idx)}
                  className="text-[10px] font-bold text-rose-500 hover:text-rose-700 cursor-pointer"
                >
                  🗑️ ลบชุดนี้
                </button>
              </div>
            )}

            {/* Field 1: English Sentence */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                  1. ประโยคภาษาอังกฤษ (English Sentence)
                </label>
                {speakWord && entry.english.trim() && (
                  <button
                    type="button"
                    onClick={() => speakWord(entry.english.trim())}
                    className="text-[10px] font-bold text-sky-600 hover:text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md cursor-pointer"
                    title="ฟังเสียงประโยคที่คุณพิมพ์"
                  >
                    🔊 ฟังเสียง
                  </button>
                )}
              </div>
              <input
                type="text"
                value={entry.english}
                onChange={(e) => updateField(idx, "english", e.target.value)}
                placeholder="พิมพ์ประโยคภาษาอังกฤษของคุณเองที่นี่..."
                className="w-full bg-white border border-slate-200 focus:border-[#A28C89] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 outline-none transition placeholder:text-slate-300"
              />
            </div>

            {/* Field 2: Pattern */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                2. แพทเทิร์น / โครงสร้าง (Pattern)
              </label>
              <input
                type="text"
                value={entry.pattern}
                onChange={(e) => updateField(idx, "pattern", e.target.value)}
                placeholder="เช่น Modal: S + should + V หรือ S + V2 + O..."
                className="w-full bg-white border border-slate-200 focus:border-sky-400 rounded-xl px-3 py-2 text-xs font-bold font-mono text-[#0958d9] outline-none transition placeholder:text-slate-300 placeholder:font-sans placeholder:font-normal"
              />
            </div>

            {/* Field 3: Thai Translation */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                3. คำแปลภาษาไทย (Thai Translation)
              </label>
              <input
                type="text"
                value={entry.thai}
                onChange={(e) => updateField(idx, "thai", e.target.value)}
                placeholder="พิมพ์คำแปลภาษาไทยของคุณเองที่นี่..."
                className="w-full bg-white border border-slate-200 focus:border-[#A28C89] rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 outline-none transition placeholder:text-slate-300"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleAddEntry}
          className="text-[11px] font-bold text-[#A28C89] hover:text-[#8E7774] bg-[#F5F1EE] hover:bg-[#EAE2DC] border border-[#E5DDD8] px-3 py-1.5 rounded-xl transition cursor-pointer"
        >
          + เพิ่มอีก 1 ประโยค
        </button>
      </div>
    </div>
  );
}
