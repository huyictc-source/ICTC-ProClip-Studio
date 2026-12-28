import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  FileText,
  Film,
  Loader2,
  Mic,
  Pause,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Volume2,
  Wand2,
} from "lucide-react";

// CIT Voice Studio Pro Panel (integrated into ICTC Film Audio tab):
// 1. Đọc & Cảm xúc (Pause/Emotion Tags, Sentence Editor, .DOCX/.PDF/.TXT import, Direct Mic Record)
// 2. Hội thoại & SRT Dub (Multi-Speaker Podcast + AI SRT Video Dubbing with FFmpeg atempo)
// 3. Nhân bản & Từ điển (Voice Cloning 3-15s ReferenceTrimmer + Pronunciation Dictionary + Offline ONNX Models)
// 4. Tự động tạo Video (Script + Images -> Full Multi-Track Timeline sequence)
export default function VoiceStudioPanel({
  ttsScript,
  onScriptChange,
  ttsVoice,
  onVoiceChange,
  ttsRate,
  onRateChange,
  subtitleCues = [],
  mediaBin = [],
  isBusy = false,
  onGenerateProVoice,
  onGenerateConversation,
  onDubFromSrt,
  onDirectMicRecorded,
  onAutoBuildVideoFromScript,
}) {
  const [subTab, setSubTab] = useState("speak"); // "speak" | "dub" | "clone" | "auto"
  const [voices, setVoices] = useState([
    { id: "vi-VN-NamMinhNeural", name: "Nam Minh (Nam - Bắc Chuẩn)" },
    { id: "vi-VN-HoaiMyNeural", name: "Hoài My (Nữ - Nam Dịu dàng)" },
    { id: "en-US-AndrewNeural", name: "Andrew (English Male)" },
    { id: "en-US-AvaNeural", name: "Ava (English Female)" },
    { id: "zh-CN-XiaoxiaoNeural", name: "Xiaoxiao (Tiếng Trung)" },
    { id: "ja-JP-NanamiNeural", name: "Nanami (Tiếng Nhật)" },
    { id: "ko-KR-SunHiNeural", name: "SunHi (Tiếng Hàn)" },
  ]);
  const [models, setModels] = useState([]);
  const [clones, setClones] = useState([]);
  const [useDict, setUseDict] = useState(true);
  const [dictEntries, setDictEntries] = useState([]);
  const [newWord, setNewWord] = useState("");
  const [newSpeak, setNewSpeak] = useState("");
  const [showSentenceMode, setShowSentenceMode] = useState(false);

  // Conversation turns
  const [turns, setTurns] = useState([
    { id: "t1", speaker: "MC Nam", voice: "vi-VN-NamMinhNeural", rate: "+0%", text: "Chào mừng quý vị đến với bản tin công nghệ hôm nay!" },
    { id: "t2", speaker: "MC Nữ", voice: "vi-VN-HoaiMyNeural", rate: "+0%", text: "Xin chào các bạn! Hôm nay chúng ta sẽ khám phá ICTC Film thế hệ mới." },
  ]);

  // SRT Dubbing options
  const [dubVoice, setDubVoice] = useState("vi-VN-NamMinhNeural");
  const [dubSecondary, setDubSecondary] = useState(false);
  const [muteOrigOnDub, setMuteOrigOnDub] = useState(true);

  // Voice Cloning (ReferenceTrimmer 3-15s)
  const [cloneName, setCloneName] = useState("Giọng MC Riêng");
  const [cloneFile, setCloneFile] = useState(null);
  const [cloneStart, setCloneStart] = useState(0);
  const [cloneEnd, setCloneEnd] = useState(8);
  const [isCloning, setIsCloning] = useState(false);

  // Direct Mic Recording onto Track 5
  const [isRecMic, setIsRecMic] = useState(false);
  const micRecRef = useRef(null);
  const scriptRef = useRef(null);

  useEffect(() => {
    fetch("/api/voice/catalog")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.voices?.length) setVoices(d.voices);
        if (d?.models) setModels(d.models);
        if (d?.clones) setClones(d.clones);
      })
      .catch(() => {});
    fetch("/api/voice/dictionary")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.entries) setDictEntries(d.entries);
      })
      .catch(() => {});
  }, []);

  const wordCount = String(ttsScript || "").trim().split(/\s+/).filter(Boolean).length;
  const estSec = Math.round((wordCount / 2.6) * 10) / 10;
  const sentences = String(ttsScript || "")
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const insertTagAtCursor = (tag) => {
    const el = scriptRef.current;
    if (!el) {
      onScriptChange(`${ttsScript} ${tag} `);
      return;
    }
    const start = el.selectionStart ?? ttsScript.length;
    const end = el.selectionEnd ?? ttsScript.length;
    const next = `${ttsScript.slice(0, start)} ${tag} ${ttsScript.slice(end)}`.replace(/\s{2,}/g, " ");
    onScriptChange(next);
  };

  const handleImportDoc = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const form = new FormData();
    form.append("file", f);
    try {
      const res = await fetch("/api/voice/extract-text", { method: "POST", body: form });
      const data = await res.json();
      if (res.ok && data.text) onScriptChange(data.text);
    } catch {}
    e.target.value = "";
  };

  const handleToggleDirectMic = async () => {
    if (isRecMic && micRecRef.current) {
      micRecRef.current.stop();
      setIsRecMic(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data?.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        const file = new File([blob], `MicVoiceover_${Date.now()}.webm`, { type: "audio/webm" });
        onDirectMicRecorded?.(file);
        setIsRecMic(false);
      };
      micRecRef.current = rec;
      rec.start(200);
      setIsRecMic(true);
    } catch {}
  };

  const handleSaveDict = async (nextEntries) => {
    setDictEntries(nextEntries);
    await fetch("/api/voice/dictionary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries: nextEntries }),
    }).catch(() => {});
  };

  const handleCreateClone = async () => {
    if (!cloneFile) return;
    setIsCloning(true);
    try {
      const form = new FormData();
      form.append("file", cloneFile);
      form.append("name", cloneName);
      form.append("start_sec", String(cloneStart));
      form.append("end_sec", String(cloneEnd));
      form.append("fallback_voice", ttsVoice);
      const res = await fetch("/api/voice/clones", { method: "POST", body: form });
      const data = await res.json();
      if (res.ok && data.clones) {
        setClones(data.clones);
        setCloneFile(null);
      }
    } finally {
      setIsCloning(false);
    }
  };

  const imageBin = mediaBin.filter((m) => m.kind === "image");

  return (
    <div className="space-y-2.5 text-[11px]">
      {/* 4 Sub-Tabs */}
      <div className="grid grid-cols-4 gap-1 bg-[#121418] p-1 rounded-lg border border-[#272b33] text-[9.5px] font-bold">
        {[
          { id: "speak", label: "🎙️ Đọc AI" },
          { id: "dub", label: "🎬 SRT/Hội thoại" },
          { id: "clone", label: "🧬 Clone/Từ điển" },
          { id: "auto", label: "⚡ Kịch bản→Clip" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`py-1 rounded transition truncate ${
              subTab === t.id ? "bg-[#00d2b8] text-slate-950" : "text-slate-400 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: ĐỌC & CẢM XÚC + SENTENCE EDITOR + DIRECT MIC */}
      {subTab === "speak" && (
        <div className="rounded-xl bg-[#121418] border border-[#2d323c] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="font-bold text-[#00d2b8] flex items-center gap-1">
              <Mic className="w-3.5 h-3.5" /> Voice Studio Pro
            </span>
            <div className="flex items-center gap-1">
              <label className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-[9.5px] cursor-pointer flex items-center gap-1">
                <FileText className="w-3 h-3" /> .DOCX/.PDF
                <input type="file" accept=".docx,.pdf,.txt,.md" onChange={handleImportDoc} className="hidden" />
              </label>
              <button
                type="button"
                onClick={handleToggleDirectMic}
                className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold flex items-center gap-1 ${
                  isRecMic
                    ? "bg-rose-600/30 border-rose-400 text-rose-200 animate-pulse"
                    : "bg-slate-900 border-slate-700 text-rose-300 hover:border-rose-400"
                }`}
                title="Thu âm trực tiếp giọng thật từ Micro lên Track 5"
              >
                {isRecMic ? <Square className="w-2.5 h-2.5 fill-current" /> : <Mic className="w-2.5 h-2.5" />}
                {isRecMic ? "Dừng Thu" : "Thu Mic"}
              </button>
            </div>
          </div>

          {/* CIT Emotion & Pause Bar */}
          <div className="flex flex-wrap gap-1 text-[9.5px]">
            {[
              { tag: "[nghỉ 0.5s]", label: "⏸ 0.5s", cls: "border-slate-600 text-slate-300" },
              { tag: "[nghỉ 1s]", label: "⏸ 1s", cls: "border-slate-600 text-slate-300" },
              { tag: "[nghỉ 2s]", label: "⏸ 2s", cls: "border-slate-600 text-slate-300" },
              { tag: "[cười]", label: "😄 Cười", cls: "border-amber-500/45 text-amber-300" },
              { tag: "[thở dài]", label: "💨 Thở dài", cls: "border-sky-500/45 text-sky-300" },
              { tag: "[hắng giọng]", label: "🗣️ Hắng giọng", cls: "border-purple-500/45 text-purple-300" },
            ].map((b) => (
              <button
                key={b.tag}
                type="button"
                onClick={() => insertTagAtCursor(b.tag)}
                className={`px-1.5 py-0.5 rounded bg-slate-950 border hover:brightness-125 font-semibold ${b.cls}`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <textarea
            ref={scriptRef}
            rows={4}
            value={ttsScript}
            onChange={(e) => onScriptChange(e.target.value)}
            className="w-full rounded-lg bg-[#181b20] border border-[#2d323c] p-2 text-xs text-white focus:border-[#00d2b8] outline-none"
          />

          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>
              {wordCount} từ • Dự kiến <b className="text-[#00d2b8]">~{estSec}s</b>
            </span>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 cursor-pointer text-cyan-300">
                <input type="checkbox" checked={useDict} onChange={(e) => setUseDict(e.target.checked)} className="accent-[#00d2b8]" />
                Từ điển ({dictEntries.length})
              </label>
              <button
                type="button"
                onClick={() => setShowSentenceMode((v) => !v)}
                className="text-amber-300 hover:underline font-semibold"
              >
                {showSentenceMode ? "Ẩn từng câu" : `Sửa từng câu (${sentences.length})`}
              </button>
            </div>
          </div>

          {showSentenceMode && sentences.length > 0 && (
            <div className="space-y-1 max-h-32 overflow-y-auto pr-1 border-t border-slate-800 pt-1.5">
              {sentences.map((s, idx) => (
                <div key={idx} className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-800 rounded p-1.5 text-[10px]">
                  <span className="text-cyan-400 font-bold">#{idx + 1}</span>
                  <span className="flex-1 truncate text-slate-200">{s}</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onGenerateProVoice?.({ text: s, voice: ttsVoice, rate: ttsRate, useDict })}
                    className="px-1.5 py-0.5 rounded bg-[#00d2b8]/20 text-[#00d2b8] font-bold shrink-0"
                  >
                    + Đọc câu này
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={ttsVoice}
              onChange={(e) => onVoiceChange(e.target.value)}
              className="rounded bg-[#181b20] border border-[#2d323c] px-2 py-1 text-[11px] text-white"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
              {clones.map((c) => (
                <option key={c.id} value={c.fallback_voice || "vi-VN-NamMinhNeural"}>
                  🧬 {c.name} ({c.duration_sec}s)
                </option>
              ))}
            </select>
            <select
              value={ttsRate}
              onChange={(e) => onRateChange(e.target.value)}
              className="rounded bg-[#181b20] border border-[#2d323c] px-2 py-1 text-[11px] text-white"
            >
              <option value="-15%">Chậm (-15%)</option>
              <option value="-5%">Hơi chậm (-5%)</option>
              <option value="+0%">Chuẩn (0%)</option>
              <option value="+10%">Nhanh (+10%)</option>
              <option value="+20%">Rất nhanh (+20%)</option>
            </select>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onGenerateProVoice?.({ text: ttsScript, voice: ttsVoice, rate: ttsRate, useDict })}
            className="w-full py-1.5 rounded-lg f14-teal-btn font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Tạo giọng đọc Pro (Thẻ nghỉ + Từ điển) vào Timeline
          </button>
        </div>
      )}

      {/* SUB-TAB 2: AI SRT VIDEO DUBBING & MULTI-SPEAKER CONVERSATION */}
      {subTab === "dub" && (
        <div className="space-y-2.5">
          {/* AI SRT Video Dubbing */}
          <div className="rounded-xl bg-[#121418] border border-amber-400/35 p-2.5 space-y-2">
            <span className="font-bold text-amber-300 flex items-center gap-1">
              <Film className="w-3.5 h-3.5" /> Lồng tiếng Video theo Phụ đề .SRT ({subtitleCues.length} câu)
            </span>
            <p className="text-[10px] text-slate-400">
              Tự đọc từng câu phụ đề hiện có &amp; co giãn tốc độ (<code>atempo</code>) khớp chính xác từng giây trên Timeline!
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={dubVoice}
                onChange={(e) => setDubVoice(e.target.value)}
                className="rounded bg-[#181b20] border border-[#2d323c] px-1.5 py-1 text-[11px] text-white"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-[10px] text-cyan-300 cursor-pointer">
                <input type="checkbox" checked={dubSecondary} onChange={(e) => setDubSecondary(e.target.checked)} className="accent-cyan-400" />
                Đọc dòng Song ngữ
              </label>
            </div>
            <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
              <input type="checkbox" checked={muteOrigOnDub} onChange={(e) => setMuteOrigOnDub(e.target.checked)} className="accent-amber-400" />
              Tự tắt tiếng gốc video Track 1 khi lồng tiếng mới
            </label>
            <button
              type="button"
              disabled={isBusy || subtitleCues.length === 0}
              onClick={() => onDubFromSrt?.({ cues: subtitleCues, voice: dubVoice, useSecondary: dubSecondary, muteOriginal: muteOrigOnDub, useDict })}
              className="w-full py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45"
            >
              {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              Lồng tiếng tự khớp thời gian vào Track 5
            </button>
          </div>

          {/* Multi-Speaker Conversation / Podcast */}
          <div className="rounded-xl bg-[#121418] border border-cyan-500/30 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-cyan-300 flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> Hội thoại Nhiều MC (Podcast)
              </span>
              <button
                type="button"
                onClick={() =>
                  setTurns((prev) => [
                    ...prev,
                    { id: `t-${Date.now()}`, speaker: `MC ${prev.length + 1}`, voice: prev.length % 2 === 0 ? "vi-VN-NamMinhNeural" : "vi-VN-HoaiMyNeural", rate: "+0%", text: "" },
                  ])
                }
                className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Thêm lượt
              </button>
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {turns.map((tr) => (
                <div key={tr.id} className="rounded bg-slate-950/80 border border-slate-800 p-1.5 space-y-1">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={tr.speaker}
                      onChange={(e) => setTurns((p) => p.map((x) => (x.id === tr.id ? { ...x, speaker: e.target.value } : x)))}
                      className="w-16 rounded bg-slate-900 border border-slate-700 px-1 py-0.5 text-[10px] text-amber-300 font-bold"
                    />
                    <select
                      value={tr.voice}
                      onChange={(e) => setTurns((p) => p.map((x) => (x.id === tr.id ? { ...x, voice: e.target.value } : x)))}
                      className="flex-1 rounded bg-slate-900 border border-slate-700 px-1 py-0.5 text-[10px] text-white"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>{v.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setTurns((p) => p.filter((x) => x.id !== tr.id))}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={tr.text}
                    placeholder="Lời thoại nhân vật..."
                    onChange={(e) => setTurns((p) => p.map((x) => (x.id === tr.id ? { ...x, text: e.target.value } : x)))}
                    className="w-full rounded bg-slate-900 border border-slate-800 px-1.5 py-1 text-[11px] text-white"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onGenerateConversation?.({ turns, useDict })}
              className="w-full py-1.5 rounded-lg f14-teal-btn font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Users className="w-3.5 h-3.5" /> Tạo Hội thoại + Phụ đề phân vai
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: VOICE CLONING (3-15s TRIMMER) + PRONUNCIATION DICTIONARY + OFFLINE MODELS */}
      {subTab === "clone" && (
        <div className="space-y-2.5">
          {/* Voice Cloning */}
          <div className="rounded-xl bg-[#121418] border border-fuchsia-500/35 p-2.5 space-y-2">
            <span className="font-bold text-fuchsia-300">🧬 Nhân bản Giọng nói (Mẫu 3–15s + Lọc ồn)</span>
            <input
              type="text"
              value={cloneName}
              onChange={(e) => setCloneName(e.target.value)}
              placeholder="Tên giọng nhân bản..."
              className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-white"
            />
            <label className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-dashed border-fuchsia-400/50 bg-slate-950/70 text-fuchsia-200 cursor-pointer text-[10px]">
              <Upload className="w-3.5 h-3.5" /> {cloneFile ? cloneFile.name : "Chọn file giọng mẫu (.wav / .mp3 / .m4a)"}
              <input type="file" accept="audio/*,video/*" onChange={(e) => setCloneFile(e.target.files?.[0] || null)} className="hidden" />
            </label>
            <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
              <label>
                Cắt từ: <b className="text-fuchsia-300">{cloneStart}s</b>
                <input type="range" min="0" max="60" step="0.5" value={cloneStart} onChange={(e) => setCloneStart(parseFloat(e.target.value))} className="w-full accent-fuchsia-400 h-1" />
              </label>
              <label>
                Đến: <b className="text-fuchsia-300">{cloneEnd}s</b>
                <input type="range" min="3" max="75" step="0.5" value={cloneEnd} onChange={(e) => setCloneEnd(parseFloat(e.target.value))} className="w-full accent-fuchsia-400 h-1" />
              </label>
            </div>
            <button
              type="button"
              disabled={!cloneFile || isCloning}
              onClick={handleCreateClone}
              className="w-full py-1.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/50 text-fuchsia-200 font-bold text-xs disabled:opacity-45"
            >
              {isCloning ? "Đang lọc ồn & tách mẫu giọng..." : "✨ Lưu Giọng Nhân bản"}
            </button>
            {clones.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-slate-800">
                {clones.map((c) => (
                  <div key={c.id} className="flex items-center justify-between text-[10px] bg-slate-950 rounded px-2 py-1">
                    <span className="text-fuchsia-200 font-bold truncate">🧬 {c.name} ({c.duration_sec}s)</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/voice/clones/${c.id}`, { method: "DELETE" }).then((x) => x.json());
                        if (r.clones) setClones(r.clones);
                      }}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pronunciation Dictionary */}
          <div className="rounded-xl bg-[#121418] border border-cyan-500/30 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-cyan-300 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5" /> Từ điển Phát âm ({dictEntries.length})
              </span>
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch("/api/voice/dictionary/reset", { method: "POST" }).then((x) => x.json());
                  if (r.entries) setDictEntries(r.entries);
                }}
                className="text-[9.5px] text-amber-300 hover:underline"
              >
                Nạp 20 từ chuẩn
              </button>
            </div>
            <div className="flex gap-1">
              <input
                type="text"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Từ gốc (VD: ICTC)"
                className="w-24 rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-[10px] text-white"
              />
              <input
                type="text"
                value={newSpeak}
                onChange={(e) => setNewSpeak(e.target.value)}
                placeholder="Cách đọc (Ai Xi Ti Xi)"
                className="flex-1 rounded bg-slate-950 border border-slate-700 px-1.5 py-1 text-[10px] text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newWord.trim() || !newSpeak.trim()) return;
                  handleSaveDict([{ word: newWord.trim(), speak: newSpeak.trim() }, ...dictEntries]);
                  setNewWord("");
                  setNewSpeak("");
                }}
                className="px-2 rounded bg-cyan-500 text-slate-950 font-bold text-[10px]"
              >
                +
              </button>
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
              {dictEntries.map((e, i) => (
                <div key={`${e.word}-${i}`} className="flex items-center justify-between bg-slate-950/80 rounded px-2 py-0.5 text-[10px]">
                  <span className="truncate">
                    <b className="text-cyan-300">{e.word}</b> → <span className="text-slate-200">{e.speak}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSaveDict(dictEntries.filter((_, idx) => idx !== i))}
                    className="text-slate-500 hover:text-rose-400"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Offline TTS Models Registry */}
          {models.length > 0 && (
            <div className="rounded-xl bg-[#121418] border border-slate-800 p-2 space-y-1">
              <span className="text-[10px] font-bold text-slate-300">Động cơ TTS Offline / Online</span>
              {models.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-[10px] py-0.5">
                  <span className="text-slate-200 truncate">{m.name}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${m.status === "ready" ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400"}`}>
                    {m.status === "ready" ? "Sẵn sàng" : "On-Demand"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: SCRIPT-TO-TIMELINE AUTO VIDEO BUILDER */}
      {subTab === "auto" && (
        <div className="rounded-xl bg-[#121418] border border-[#00d2b8]/40 p-2.5 space-y-2">
          <span className="font-bold text-[#00d2b8]">⚡ Tự động Dựng Video từ Kịch bản + Ảnh</span>
          <p className="text-[10px] text-slate-400 leading-relaxed">
            Lấy kịch bản hiện tại ({sentences.length} câu) + {imageBin.length} ảnh trong Kho Media → tự tạo giọng đọc Pro, chia cảnh Zoom In/Out, gắn chuyển cảnh mượt và phụ đề Karaoke đổ thẳng lên Timeline!
          </p>
          <button
            type="button"
            disabled={isBusy || !ttsScript.trim()}
            onClick={() => onAutoBuildVideoFromScript?.({ text: ttsScript, voice: ttsVoice, rate: ttsRate, useDict })}
            className="w-full py-2 rounded-lg f14-teal-btn font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-45"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Tự động Dựng chuỗi Cảnh vào Timeline
          </button>
        </div>
      )}
    </div>
  );
}
