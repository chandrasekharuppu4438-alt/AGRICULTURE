import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Lang } from '../data/i18n';
import { streamGeminiChat } from '../lib/liveApi';

interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface GlobalAiChatbotProps {
  lang: Lang;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  contextSummaryLabel: string;
  marketContext: Record<string, unknown>;
  queuedPrompt: string | null;
  onClearQueuedPrompt: () => void;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const GlobalAiChatbot: React.FC<GlobalAiChatbotProps> = ({
  lang,
  isOpen,
  onToggleOpen,
  contextSummaryLabel,
  marketContext,
  queuedPrompt,
  onClearQueuedPrompt,
}) => {
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecLike | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || streaming) return;
    setError(null);

    const userMsg: CopilotMessage = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    const assistantId = `a_${Date.now() + 1}`;
    const assistantStub: CopilotMessage = { id: assistantId, role: 'assistant', text: '' };
    const priorHistory = messages.map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg, assistantStub]);
    setInput('');
    setStreaming(true);

    try {
      await streamGeminiChat(
        {
          message: trimmed,
          history: priorHistory,
          lang,
          marketContext,
        },
        (chunk) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + chunk } : m))
          );
        }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Copilot.';
      setError(msg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.text.length > 0));
    } finally {
      setStreaming(false);
    }
  };

  // Auto-run queued prompt (e.g., from PowerBI "Explain View with AI Copilot")
  useEffect(() => {
    if (isOpen && queuedPrompt) {
      const p = queuedPrompt;
      onClearQueuedPrompt();
      void sendMessage(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, queuedPrompt]);

  const toggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setError('Voice recognition is not supported in this browser.');
      return;
    }
    const rec = new Rec();
    rec.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const toggleSpeak = (msg: CopilotMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.text.replace(/[*#_`]/g, ''));
    utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const starterChips =
    lang === 'te'
      ? [
          'నేటి మార్కెట్ ధర & 15 రోజుల అంచనా సారాంశం చెప్పు',
          'APMARKFED డేటాలో అత్యధిక కొనుగోలు జిల్లా, పంట & టాప్ RBK లు ఏవి?',
          'ఆంధ్రప్రదేశ్ vs తెలంగాణ ధరల తేడా ఎక్కడ ఎక్కువగా ఉంది?',
          'కోల్డ్ స్టోరేజ్‌లో నిల్వ చేయడం లాభదాయకమా?',
        ]
      : [
          'Summarize my active mandi price, 15D forecast & weather risk',
          'Which AP district & crop lead APMARKFED procurement, and compare Kharif vs Rabi?',
          'Where is the highest AP vs Telangana arbitrage spread right now?',
          'Should I sell today or hold in cold storage until peak month?',
        ];

  return (
    <>
      {/* Floating Always-On Chatbot Launcher */}
      {!isOpen && (
        <motion.button
          type="button"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          transition={{ duration: 0.16 }}
          onClick={() => onToggleOpen(true)}
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#0F5132] hover:bg-[#0B3D26] text-white shadow-lg border border-emerald-700/40 text-xs font-semibold cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 text-amber-300" />
          <span className="whitespace-nowrap">
            {lang === 'te' ? 'AI చాట్‌బాట్' : 'AgriMarket AI Chat'}
          </span>
        </motion.button>
      )}

      {/* Slide-Over Streaming Copilot Drawer */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => onToggleOpen(false)}
              className="fixed inset-0 bg-stone-950/30 backdrop-blur-[1px] z-40"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="fixed top-0 right-0 bottom-0 w-full sm:w-[440px] bg-white border-l border-stone-200 shadow-2xl z-50 flex flex-col"
            >
              {/* Header */}
              <div className="px-5 py-4 bg-[#0F5132] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm truncate">
                      {lang === 'te' ? 'అగ్రిమార్కెట్ AI చాట్‌బాట్' : 'AgriMarket AI Copilot'}
                    </div>
                    <div className="text-[11px] text-emerald-200 truncate">{contextSummaryLabel}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMessages([])}
                      aria-label="Clear conversation"
                      className="p-1.5 rounded-lg hover:bg-white/15 text-emerald-100 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleOpen(false)}
                    aria-label="Close AI Copilot"
                    className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F6F8F6]">
                {messages.length === 0 ? (
                  <div className="space-y-4 pt-2">
                    <div className="bg-white border border-stone-200 rounded-xl p-4 text-xs text-stone-700 leading-relaxed space-y-1.5">
                      <div className="font-semibold text-stone-900">
                        {lang === 'te'
                          ? 'నమస్కారం! నేను మీ అగ్రిమార్కెట్ AI సలహాదారుని.'
                          : 'Live Streaming Bilingual Agronomy & BI Copilot'}
                      </div>
                      <p className="text-stone-600">
                        {lang === 'te'
                          ? 'ప్రస్తుత మార్కెట్ ధరలు, PowerBI విశ్లేషణ, వాతావరణం మరియు నిల్వ నిర్ణయాలపై తెలుగులో లేదా ఇంగ్లీష్‌లో అడగండి.'
                          : 'Ask anything about your active yard, PowerBI arbitrage spreads, weather risks, storage math, or next-year crop rankings.'}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-stone-500">
                        {lang === 'te' ? 'త్వరిత ప్రశ్నలు' : 'Quick Analytical Prompts'}
                      </div>
                      {starterChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => void sendMessage(chip)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 hover:border-[#0F5132] text-xs text-stone-800 transition-colors cursor-pointer"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                          m.role === 'user'
                            ? 'bg-[#0F5132] text-white'
                            : 'bg-white border border-stone-200 text-stone-800'
                        }`}
                      >
                        {m.text || (streaming && m.role === 'assistant' ? 'Thinking...' : '')}
                        {m.role === 'assistant' && m.text.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-stone-100 flex justify-end">
                            <button
                              type="button"
                              onClick={() => toggleSpeak(m)}
                              className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-[#0F5132] cursor-pointer"
                            >
                              {speakingId === m.id ? (
                                <VolumeX className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              {speakingId === m.id
                                ? lang === 'te'
                                  ? 'ఆపు'
                                  : 'Stop'
                                : lang === 'te'
                                ? 'వినండి'
                                : 'Read Aloud'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}

                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {error}
                  </div>
                )}
                <div ref={scrollEndRef} />
              </div>

              {/* Input Footer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="p-3.5 bg-white border-t border-stone-200 flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label="Voice input"
                  className={`p-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                    listening
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'border-stone-300 text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    lang === 'te'
                      ? 'తెలుగు లేదా ఇంగ్లీష్‌లో అడగండి...'
                      : 'Ask in English or Telugu...'
                  }
                  className="flex-1 rounded-lg border border-stone-300 px-3 py-2.5 text-xs sm:text-sm text-stone-900 focus:outline-none focus:border-[#0F5132]"
                />
                <button
                  type="submit"
                  disabled={streaming || !input.trim()}
                  className="p-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-40 text-white transition-colors shrink-0 cursor-pointer"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
