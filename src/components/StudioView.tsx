import {
  ArrowLeft,
  Bookmark,
  Check,
  Film,
  Flame,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Pencil,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldBan,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SLANG_MODES } from '../data/guests';
import type {
  GuestProfile,
  InterviewMessage,
  SlangMode,
  StudioDirectionSettings,
} from '../types/talkshow';
import {
  NEGATIVE_PROMPT_PRESETS,
  parseAudienceCue,
  readApiJson,
  validateQuestion,
} from '../utils/talkshow';
import { GuestPortrait } from './GuestPortrait';

type StageMode = 'live' | 'podcast';

interface StudioViewProps {
  guest: GuestProfile;
  messages: InterviewMessage[];
  slangMode: SlangMode;
  direction: StudioDirectionSettings;
  audioCache: Map<string, string>;
  onChangeSlangMode: (mode: SlangMode) => void;
  onChangeDirection: (updater: (prev: StudioDirectionSettings) => StudioDirectionSettings) => void;
  onUpdateMessages: (updater: (prev: InterviewMessage[]) => InterviewMessage[]) => void;
  onResetConversation: () => void;
  onSaveEpisode: () => void;
  onOpenVideoExport: (suggestedTitle?: string) => void;
  onBackToCamarim: () => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

function formatRecordingTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StudioView({
  guest,
  messages,
  slangMode,
  direction,
  audioCache,
  onChangeSlangMode,
  onChangeDirection,
  onUpdateMessages,
  onResetConversation,
  onSaveEpisode,
  onOpenVideoExport,
  onBackToCamarim,
}: StudioViewProps) {
  const [stageMode, setStageMode] = useState<StageMode>('live');
  const [questionInput, setQuestionInput] = useState('');
  const [questionTopic, setQuestionTopic] = useState('');
  const [generatedAngle, setGeneratedAngle] = useState<string | null>(null);
  const [isGeneratingQuestion, setIsGeneratingQuestion] = useState(false);
  const [generatingStyleId, setGeneratingStyleId] = useState<SlangMode | null>(null);
  const [recentDrafts, setRecentDrafts] = useState<string[]>([]);

  // Inline guest response correction state
  const [correctingMsgId, setCorrectingMsgId] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState('');
  const [saveCorrectionToNegative, setSaveCorrectionToNegative] = useState(true);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSlangifying, setIsSlangifying] = useState(false);
  const [isRefreshingPrompts, setIsRefreshingPrompts] = useState(false);
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>(guest.starterQuestions);
  const [justSaved, setJustSaved] = useState(false);
  const [autoAudio, setAutoAudio] = useState(true);

  // Microphone recording state
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isTranscribingMic, setIsTranscribingMic] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Automatic Podcast Generator & Continuous Hands-Free Player state
  const [podcastTopic, setPodcastTopic] = useState('');
  const [podcastRounds, setPodcastRounds] = useState<2 | 3 | 4>(3);
  const [podcastTitle, setPodcastTitle] = useState<string>(`Entrevista com ${guest.name}`);
  const [isGeneratingPodcast, setIsGeneratingPodcast] = useState(false);
  const [podcastPlaying, setPodcastPlaying] = useState(false);
  const [podcastTurnIndex, setPodcastTurnIndex] = useState<number>(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.15 | 1.3 | 1.5>(1.15);
  const podcastPlayingRef = useRef(false);
  const podcastRunIdRef = useRef(0);

  // Per-message Audio playback state
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const questionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<InterviewMessage[]>(messages);
  messagesRef.current = messages;

  const stopAudio = useCallback(() => {
    podcastRunIdRef.current += 1;
    podcastPlayingRef.current = false;
    setPodcastPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingAudioId(null);
  }, []);

  const stopMicHardware = useCallback(() => {
    if (micTimerRef.current) {
      clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setIsRecordingMic(false);
    setRecordingSec(0);
  }, []);

  useEffect(() => {
    setSuggestedPrompts(guest.starterQuestions);
    setPodcastTitle(`Entrevista com ${guest.name}`);
    setPodcastTopic('');
    setQuestionTopic('');
    setGeneratedAngle(null);
    setRecentDrafts([]);
    setCorrectingMsgId(null);
    setCorrectionText('');
    setPodcastTurnIndex(0);
    setValidationError(null);
    setApiError(null);
    setAudioError(null);
    setMicError(null);
    setJustSaved(false);
    stopAudio();
    stopMicHardware();
    setLoadingAudioId(null);
  }, [guest, stopAudio, stopMicHardware]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      stopAudio();
      stopMicHardware();
    };
  }, [stopAudio, stopMicHardware]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, isStreaming]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const fetchTurnAudioDataUrl = useCallback(
    async (msg: InterviewMessage): Promise<string> => {
      const cached = audioCache.get(msg.id);
      if (cached) return cached;

      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.text,
          guestId: guest.id,
          guest: guest.isCustom ? guest : undefined,
          speakerRole: msg.role,
          emotion: msg.emotion || undefined,
        }),
      });
      const data = await readApiJson<{
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      }>(response);

      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || 'Falha ao gerar locução no estúdio.');
      }

      const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      audioCache.set(msg.id, dataUrl);
      return dataUrl;
    },
    [audioCache, guest]
  );

  const playSingleMessage = useCallback(
    async (msg: InterviewMessage) => {
      setAudioError(null);

      if (playingAudioId === msg.id && !podcastPlayingRef.current) {
        stopAudio();
        return;
      }

      stopAudio();
      setLoadingAudioId(msg.id);
      try {
        const dataUrl = await fetchTurnAudioDataUrl(msg);
        const audio = new Audio(dataUrl);
        audio.playbackRate = playbackSpeed;
        audioRef.current = audio;
        setPlayingAudioId(msg.id);
        audio.onended = () => setPlayingAudioId(null);
        audio.onerror = () => {
          setPlayingAudioId(null);
          setAudioError('Não foi possível reproduzir o áudio neste navegador.');
        };
        await audio.play().catch(() => {
          setPlayingAudioId(null);
          setAudioError('Toque em "Ouvir voz" para liberar o áudio neste dispositivo.');
        });
      } catch (err) {
        setAudioError(err instanceof Error ? err.message : 'Erro ao gerar voz no estúdio.');
      } finally {
        setLoadingAudioId(null);
      }
    },
    [fetchTurnAudioDataUrl, playbackSpeed, playingAudioId, stopAudio]
  );

  const playPodcastFromIndex = useCallback(
    async (startIdx: number, listOverride?: InterviewMessage[]) => {
      const list = (listOverride ?? messagesRef.current).filter((m) => m.text.trim().length > 0);
      if (list.length === 0) return;

      const boundedStart = Math.max(0, Math.min(startIdx, list.length - 1));
      stopAudio();

      const runId = podcastRunIdRef.current + 1;
      podcastRunIdRef.current = runId;
      podcastPlayingRef.current = true;
      setPodcastPlaying(true);
      setAudioError(null);

      for (let idx = boundedStart; idx < list.length; idx++) {
        if (!podcastPlayingRef.current || podcastRunIdRef.current !== runId) break;
        const turn = list[idx];
        setPodcastTurnIndex(idx);
        setLoadingAudioId(turn.id);

        try {
          const dataUrl = await fetchTurnAudioDataUrl(turn);
          if (!podcastPlayingRef.current || podcastRunIdRef.current !== runId) break;

          const nextTurn = list[idx + 1];
          if (nextTurn && !audioCache.has(nextTurn.id)) {
            void fetchTurnAudioDataUrl(nextTurn).catch(() => {});
          }

          setLoadingAudioId(null);
          setPlayingAudioId(turn.id);

          await new Promise<void>((resolve, reject) => {
            const audio = new Audio(dataUrl);
            audio.playbackRate = playbackSpeed;
            audioRef.current = audio;

            audio.onended = () => resolve();
            audio.onerror = () => reject(new Error('Falha ao reproduzir esta faixa do podcast.'));
            void audio.play().catch(() => {
              reject(new Error('Toque em "Ouvir Podcast" para liberar a reprodução de áudio no celular.'));
            });
          });

          if (!podcastPlayingRef.current || podcastRunIdRef.current !== runId) break;
          await new Promise((r) => setTimeout(r, 260));
        } catch (err) {
          setAudioError(err instanceof Error ? err.message : 'Erro na reprodução do podcast.');
          break;
        } finally {
          setLoadingAudioId(null);
        }
      }

      if (podcastRunIdRef.current === runId) {
        podcastPlayingRef.current = false;
        setPodcastPlaying(false);
        setPlayingAudioId(null);
      }
    },
    [audioCache, fetchTurnAudioDataUrl, playbackSpeed, stopAudio]
  );

  // Shared SSE streaming helper used for both normal questions AND live corrections
  const streamGuestReply = useCallback(
    async ({
      historyForServer,
      targetGuestMsgId,
      activeDirection,
      correctionNote,
    }: {
      historyForServer: InterviewMessage[];
      targetGuestMsgId: string;
      activeDirection: StudioDirectionSettings;
      correctionNote?: string;
    }) => {
      setIsStreaming(true);
      const controller = new AbortController();
      abortControllerRef.current = controller;

      let finalCleanText = '';
      let finalCue: string | null = null;
      let finalEmotion: string | null = null;

      try {
        const response = await fetch('/api/interview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guestId: guest.id,
            guest: guest.isCustom ? guest : undefined,
            messages: historyForServer,
            slangMode,
            direction: activeDirection,
            correctionNote,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errPayload = await readApiJson<{ error?: string }>(response).catch((err: unknown) => ({
            error: err instanceof Error ? err.message : undefined,
          }));
          throw new Error(errPayload.error || 'Erro ao conversar com o convidado.');
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error('Conexão de transmissão não suportada.');
        }

        const decoder = new TextDecoder();
        let buffer = '';
        let rawAccumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const chunk of events) {
            const line = chunk.trim();
            if (!line.startsWith('data:')) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText) continue;

            let parsed: {
              type: 'delta' | 'done' | 'error';
              text?: string;
              message?: string;
            };
            try {
              parsed = JSON.parse(jsonText) as {
                type: 'delta' | 'done' | 'error';
                text?: string;
                message?: string;
              };
            } catch {
              continue;
            }

            if (parsed.type === 'error') {
              throw new Error(parsed.message || 'Erro durante a resposta no palco.');
            }

            if (parsed.type === 'delta' && parsed.text) {
              rawAccumulated += parsed.text;
              const { cue, emotion, cleanText } = parseAudienceCue(rawAccumulated);
              finalCleanText = cleanText;
              if (cue) finalCue = cue;
              if (emotion) finalEmotion = emotion;
              onUpdateMessages((prev) =>
                prev.map((m) =>
                  m.id === targetGuestMsgId
                    ? {
                        ...m,
                        text: cleanText,
                        audienceCue: cue ?? m.audienceCue,
                        emotion: emotion ?? m.emotion,
                      }
                    : m
                )
              );
            }
          }
        }

        if (!rawAccumulated.trim()) {
          throw new Error('O convidado ficou em silêncio no microfone. Tente perguntar novamente.');
        }

        // Invalidate cached audio for regenerated message ID
        audioCache.delete(targetGuestMsgId);

        if (autoAudio && finalCleanText.trim().length > 0) {
          const finishedGuestMsg: InterviewMessage = {
            id: targetGuestMsgId,
            role: 'guest',
            text: finalCleanText,
            audienceCue: finalCue,
            emotion: finalEmotion,
            timestamp: new Date().toISOString(),
          };
          void playSingleMessage(finishedGuestMsg);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Falha de conexão com o estúdio.';
        setApiError(msg);
        onUpdateMessages((prev) => prev.filter((m) => !(m.id === targetGuestMsgId && !m.text.trim())));
      } finally {
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
    },
    [audioCache, autoAudio, guest, onUpdateMessages, playSingleMessage, slangMode]
  );

  const sendQuestion = useCallback(
    async (rawText: string) => {
      if (isStreaming) return;
      setApiError(null);
      setMicError(null);

      const validation = validateQuestion(rawText);
      if (!validation.valid) {
        setValidationError(validation.error ?? 'Pergunta inválida.');
        return;
      }

      stopAudio();
      setValidationError(null);
      setGeneratedAngle(null);
      setCorrectingMsgId(null);

      const trimmed = rawText.trim();
      const hostMsg: InterviewMessage = {
        id: `host-${Date.now()}`,
        role: 'host',
        text: trimmed,
        timestamp: new Date().toISOString(),
      };

      const guestMsgId = `guest-${Date.now() + 1}`;
      const placeholderGuestMsg: InterviewMessage = {
        id: guestMsgId,
        role: 'guest',
        text: '',
        audienceCue: null,
        timestamp: new Date().toISOString(),
      };

      const historyForServer = [...messagesRef.current, hostMsg];
      onUpdateMessages((prev) => [...prev, hostMsg, placeholderGuestMsg]);
      setQuestionInput('');

      await streamGuestReply({
        historyForServer,
        targetGuestMsgId: guestMsgId,
        activeDirection: direction,
      });
    },
    [direction, isStreaming, onUpdateMessages, stopAudio, streamGuestReply]
  );

  // Live correction & regeneration of a guest reply
  const handleRegenerateWithCorrection = async (guestMsgId: string) => {
    if (isStreaming) return;
    const note = correctionText.trim();
    if (note.length < 4) {
      setApiError('Escreva o que o convidado deve corrigir ou evitar antes de refazer a resposta.');
      return;
    }

    const msgIdx = messages.findIndex((m) => m.id === guestMsgId);
    if (msgIdx < 0) return;

    // Find conversation history up to the host question immediately preceding this guest reply
    const historyUpToHost = messages.slice(0, msgIdx);
    const hasPrecedingHost = historyUpToHost.some((m) => m.role === 'host');
    if (!hasPrecedingHost) {
      setApiError('A fala de abertura é fixa — faça uma pergunta e corrija qualquer resposta da entrevista.');
      return;
    }

    stopAudio();
    setApiError(null);

    let updatedDirection = direction;
    if (saveCorrectionToNegative) {
      const mergedNegative = direction.negativePrompt.trim()
        ? `${direction.negativePrompt.trim()}\n- ${note}`
        : `- ${note}`;
      updatedDirection = { ...direction, negativePrompt: mergedNegative };
      onChangeDirection(() => updatedDirection);
    }

    setCorrectingMsgId(null);
    setCorrectionText('');
    audioCache.delete(guestMsgId);

    // Clear target guest reply text to show streaming loader while regenerating
    onUpdateMessages((prev) =>
      prev.map((m) => (m.id === guestMsgId ? { ...m, text: '', audienceCue: null } : m))
    );

    await streamGuestReply({
      historyForServer: historyUpToHost,
      targetGuestMsgId: guestMsgId,
      activeDirection: updatedDirection,
      correctionNote: note,
    });
  };

  // Research & generate 1 question in the chosen style and place it into the composer box for review/edit!
  const handleGenerateQuestion = useCallback(
    async (modeOverride?: SlangMode) => {
      if (isGeneratingQuestion || isStreaming) return;
      const chosenMode = modeOverride ?? slangMode;
      if (modeOverride && modeOverride !== slangMode) {
        onChangeSlangMode(modeOverride);
      }

      setStageMode('live');
      setApiError(null);
      setValidationError(null);
      setIsGeneratingQuestion(true);
      setGeneratingStyleId(chosenMode);

      try {
        const asked = messagesRef.current.filter((m) => m.role === 'host').map((m) => m.text);
        const avoidQuestions = [...asked, ...recentDrafts, questionInput].filter(
          (q) => q.trim().length > 5
        );

        const response = await fetch('/api/generate-question', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guestId: guest.id,
            guest: guest.isCustom ? guest : undefined,
            topic: questionTopic.trim() || undefined,
            slangMode: chosenMode,
            direction,
            recentMessages: messagesRef.current.slice(-4),
            avoidQuestions,
          }),
        });
        const data = await readApiJson<{
          question?: string;
          angle?: string;
          error?: string;
        }>(response);

        if (!response.ok || !data.question) {
          throw new Error(data.error || 'Não foi possível gerar a pergunta agora.');
        }

        setQuestionInput(data.question);
        setGeneratedAngle(data.angle || null);
        setRecentDrafts((prev) => [...prev.slice(-5), data.question!]);

        window.setTimeout(() => {
          questionInputRef.current?.focus();
        }, 40);
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Erro ao gerar pergunta automática.');
      } finally {
        setIsGeneratingQuestion(false);
        setGeneratingStyleId(null);
      }
    },
    [
      direction,
      guest,
      isGeneratingQuestion,
      isStreaming,
      onChangeSlangMode,
      questionInput,
      questionTopic,
      recentDrafts,
      slangMode,
    ]
  );

  // Real Browser Microphone Recording -> /api/transcribe -> Auto-Send
  const handleToggleMic = async () => {
    setMicError(null);
    setApiError(null);

    if (isRecordingMic && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Seu navegador não oferece suporte a gravação de microfone nesta aba.');
      return;
    }

    stopAudio();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const preferredMimes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      micChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          micChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        const mime = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(micChunksRef.current, { type: mime });
        stopMicHardware();

        if (blob.size < 400) {
          setMicError('Áudio curto demais — segure o microfone aberto e fale sua pergunta.');
          return;
        }

        setIsTranscribingMic(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const response = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: mime }),
          });
          const data = await readApiJson<{ transcript?: string; error?: string }>(response);
          if (!response.ok || !data.transcript) {
            throw new Error(data.error || 'Não foi possível transcrever o áudio do microfone.');
          }
          setQuestionInput(data.transcript);
          await sendQuestion(data.transcript);
        } catch (err) {
          setMicError(err instanceof Error ? err.message : 'Erro ao processar sua fala no microfone.');
        } finally {
          setIsTranscribingMic(false);
        }
      };

      recorder.start();
      setIsRecordingMic(true);
      setRecordingSec(0);
      micTimerRef.current = setInterval(() => {
        setRecordingSec((prev) => {
          if (prev >= 45) {
            mediaRecorderRef.current?.stop();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      stopMicHardware();
      setMicError(
        'Permissão do microfone bloqueada. Libere o acesso ao microfone no navegador para falar ao vivo.'
      );
    }
  };

  // Automatic Podcast Mode Generation
  const handleGeneratePodcast = async () => {
    if (isGeneratingPodcast || isStreaming) return;
    setApiError(null);
    setAudioError(null);
    stopAudio();
    setIsGeneratingPodcast(true);

    try {
      const response = await fetch('/api/podcast/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestId: guest.id,
          guest: guest.isCustom ? guest : undefined,
          topic: podcastTopic.trim() || undefined,
          slangMode,
          rounds: podcastRounds,
          direction,
        }),
      });
      const data = await readApiJson<{
        episodeTitle?: string;
        turns?: InterviewMessage[];
        error?: string;
      }>(response);

      if (!response.ok || !Array.isArray(data.turns) || data.turns.length < 2) {
        throw new Error(data.error || 'Não foi possível gerar o episódio de podcast agora.');
      }

      const generatedTitle = data.episodeTitle || `Entrevista com ${guest.name}`;
      setPodcastTitle(generatedTitle);
      setPodcastTurnIndex(0);
      onUpdateMessages(() => data.turns!);

      void playPodcastFromIndex(0, data.turns);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Erro ao gerar podcast automático.');
    } finally {
      setIsGeneratingPodcast(false);
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(questionInput);
  };

  const handleSlangify = async () => {
    if (isSlangifying || isStreaming) return;
    setApiError(null);
    const validation = validateQuestion(questionInput);
    if (!validation.valid) {
      setValidationError(
        'Digite primeiro uma ideia ou clique em "Gerar Pergunta" para o entrevistador montar uma para você.'
      );
      return;
    }
    setValidationError(null);
    setIsSlangifying(true);

    try {
      const response = await fetch('/api/slangify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: questionInput,
          slangMode,
          guestName: guest.name,
          direction,
        }),
      });
      const data = await readApiJson<{ rewritten?: string; error?: string }>(response);
      if (!response.ok || !data.rewritten) {
        throw new Error(data.error || 'Não foi possível esquentar a pergunta.');
      }
      setQuestionInput(data.rewritten);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Erro ao esquentar a pergunta.');
    } finally {
      setIsSlangifying(false);
    }
  };

  const handleRefreshPrompts = async () => {
    if (isRefreshingPrompts) return;
    setApiError(null);
    setIsRefreshingPrompts(true);

    try {
      const asked = messages.filter((m) => m.role === 'host').map((m) => m.text);
      const response = await fetch('/api/suggest-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestId: guest.id,
          guest: guest.isCustom ? guest : undefined,
          slangMode,
          askedQuestions: asked,
          direction,
        }),
      });
      const data = await readApiJson<{ questions?: string[]; error?: string }>(response);
      if (!response.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Não foi possível atualizar a pauta agora.');
      }
      setSuggestedPrompts(data.questions);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Erro ao gerar novas perguntas.');
    } finally {
      setIsRefreshingPrompts(false);
    }
  };

  const handleAppendNegativePreset = (rule: string) => {
    onChangeDirection((prev) => {
      if (prev.negativePrompt.includes(rule)) return prev;
      const next = prev.negativePrompt.trim()
        ? `${prev.negativePrompt.trim()}\n- ${rule}`
        : `- ${rule}`;
      return { ...prev, negativePrompt: next };
    });
  };

  const handleSaveClick = () => {
    onSaveEpisode();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2600);
  };

  const playableTurns = messages.filter((m) => m.text.trim().length > 0);
  const activePodcastTurn = playableTurns[podcastTurnIndex] ?? playableTurns[0];
  const hostTurnCount = messages.filter((m) => m.role === 'host').length;

  return (
    <main className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-6 pb-16">
      {/* Top Studio Context Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#E0D8CA]">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBackToCamarim}
            aria-label="Voltar ao Camarim"
            className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#D8CFC0] bg-[#FBF9F5] text-[#181614] hover:bg-[#EFEAE0] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <GuestPortrait guest={guest} size="avatar" className="w-12 h-12 rounded-md shrink-0" />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#6B6359]">
              <span className="font-semibold text-[#A32020]">No Ar</span>
              <span aria-hidden="true">·</span>
              <span>{guest.categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] tabular-nums">{guest.era}</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#181614] truncate">
              {guest.name}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoAudio((v) => !v)}
            aria-pressed={autoAudio}
            title="Reproduz automaticamente em voz alta cada resposta do convidado"
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              autoAudio
                ? 'bg-[#EFEAE0] text-[#181614] border-[#C7BCA8]'
                : 'bg-[#FBF9F5] text-[#6B6359] border-[#D8CFC0] hover:bg-[#EFEAE0]'
            }`}
          >
            {autoAudio ? (
              <Volume2 className="w-3.5 h-3.5 text-[#A32020]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Auto-Áudio {autoAudio ? 'Ativo' : 'Mudo'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPlaybackSpeed((prev) =>
                prev === 1 ? 1.15 : prev === 1.15 ? 1.3 : prev === 1.3 ? 1.5 : 1
              )
            }
            aria-label="Alterar velocidade da fala dos convidados"
            title="Velocidade da voz nas respostas e no podcast"
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-mono font-medium text-[#181614] bg-[#FBF9F5] hover:bg-[#EFEAE0] border border-[#D8CFC0] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <span>Ritmo {playbackSpeed}x</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAudio();
              onOpenVideoExport(podcastTitle || `Entrevista com ${guest.name}`);
            }}
            disabled={isStreaming || playableTurns.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#181614] bg-[#EFEAE0] border border-[#CFC5B5] hover:bg-[#E4DCCE] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <Film className="w-3.5 h-3.5 text-[#A32020]" aria-hidden="true" />
            <span>Exportar Vídeo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAudio();
              onResetConversation();
            }}
            disabled={isStreaming || isGeneratingPodcast}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#3F3A34] bg-[#FBF9F5] border border-[#D8CFC0] hover:bg-[#EFEAE0] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Recomeçar</span>
          </button>

          <button
            type="button"
            onClick={handleSaveClick}
            disabled={isStreaming}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F8F5EF] bg-[#181614] hover:bg-[#A32020] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            {justSaved ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Episódio Salvo</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salvar Episódio</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Editorial Historical Note for Lado Sombrio Guests */}
      {guest.editorialNote && (
        <div
          role="note"
          className="mt-5 px-5 py-3.5 bg-[#EFEAE0] border border-[#D6CCBC] rounded-md text-xs sm:text-sm text-[#3F3A34] leading-relaxed"
        >
          <strong className="font-semibold text-[#8F2424]">Enquadramento Histórico:</strong>{' '}
          {guest.editorialNote}
        </div>
      )}

      {/* Main Asymmetric Studio Grid (8 cols Stage / 4 cols Director Rail) */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left/Center: Live Interview & Hands-Free Podcast Stage */}
        <section
          aria-label="Palco da entrevista"
          className="lg:col-span-8 lg:sticky lg:top-20 flex flex-col bg-[#FBF9F5] border border-[#E2DACB] rounded-md overflow-hidden"
        >
          {/* Stage Mode Switcher Tabs */}
          <div className="px-4 sm:px-6 py-3 bg-[#F3EFE6] border-b border-[#E2DACB] flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Modo do estúdio"
              className="inline-flex items-center gap-1 p-1 bg-[#E7E0D3] rounded-md"
            >
              <button
                type="button"
                role="tab"
                aria-selected={stageMode === 'live'}
                onClick={() => setStageMode('live')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer min-h-[34px] ${
                  stageMode === 'live'
                    ? 'bg-[#181614] text-[#F8F5EF]'
                    : 'text-[#524B42] hover:text-[#181614]'
                }`}
              >
                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Entrevista Ao Vivo</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={stageMode === 'podcast'}
                onClick={() => setStageMode('podcast')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer min-h-[34px] ${
                  stageMode === 'podcast'
                    ? 'bg-[#A32020] text-[#F8F5EF]'
                    : 'text-[#524B42] hover:text-[#181614]'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Modo Podcast (Só Ouvir)</span>
              </button>
            </div>

            <span className="text-[11px] text-[#6B6359] hidden sm:inline">
              {direction.strictEraAccuracy
                ? `Vocabulário fiel a ${guest.era}`
                : 'Vocabulário livre no estúdio'}
            </span>
          </div>

          {/* Hands-Free Podcast Controls Panel */}
          {stageMode === 'podcast' && (
            <div className="px-4 sm:px-6 py-4 bg-[#EFEAE0] border-b border-[#DFD6C7] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <label
                    htmlFor="podcast-topic-input"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B6359] mb-1"
                  >
                    Assunto do Podcast (opcional)
                  </label>
                  <input
                    id="podcast-topic-input"
                    type="text"
                    value={podcastTopic}
                    disabled={isGeneratingPodcast}
                    onChange={(e) => setPodcastTopic(e.target.value)}
                    placeholder={`Ex.: ${guest.mainTheme}`}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FBF9F5] text-[#181614] placeholder:text-[#8A8175] border border-[#D4C9B8] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="podcast-rounds-select"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B6359] mb-1"
                  >
                    Rodadas
                  </label>
                  <select
                    id="podcast-rounds-select"
                    value={podcastRounds}
                    disabled={isGeneratingPodcast}
                    onChange={(e) => setPodcastRounds(Number(e.target.value) as 2 | 3 | 4)}
                    className="w-full px-2.5 py-2 text-xs sm:text-sm bg-[#FBF9F5] text-[#181614] border border-[#D4C9B8] rounded-md focus:outline-none focus:border-[#A32020] min-h-[40px]"
                  >
                    <option value={2}>2 (Rápido)</option>
                    <option value={3}>3 (Ideal)</option>
                    <option value={4}>4 (Longo)</option>
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <button
                    type="button"
                    onClick={() => void handleGeneratePodcast()}
                    disabled={isGeneratingPodcast || isStreaming}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] disabled:opacity-50 rounded-md transition-colors cursor-pointer min-h-[40px]"
                  >
                    {isGeneratingPodcast ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Gravando Episódio…</span>
                      </>
                    ) : (
                      <>
                        <Radio className="w-4 h-4" aria-hidden="true" />
                        <span>Gerar & Ouvir Podcast</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div
                data-testid="podcast-player-bar"
                className="p-3.5 sm:p-4 bg-[#181614] text-[#F8F5EF] rounded-md space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-[#D5B071] font-medium">
                      {podcastPlaying
                        ? activePodcastTurn?.role === 'host'
                          ? 'Falando agora · Apresentador'
                          : `Falando agora · ${guest.name}`
                        : 'Player Contínuo · Modo Celular'}
                    </p>
                    <p className="font-serif text-sm sm:text-base font-semibold truncate">
                      {podcastTitle}
                    </p>
                  </div>

                  <span className="font-mono text-[11px] text-[#DCD4C8] tabular-nums shrink-0">
                    Fala {Math.min(podcastTurnIndex + 1, Math.max(playableTurns.length, 1))} /{' '}
                    {playableTurns.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void playPodcastFromIndex(Math.max(0, podcastTurnIndex - 1))}
                      disabled={playableTurns.length === 0 || podcastTurnIndex === 0}
                      aria-label="Voltar fala anterior"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-[#2A2521] hover:bg-[#3A332D] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <SkipBack className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (podcastPlaying) {
                          stopAudio();
                        } else {
                          void playPodcastFromIndex(podcastTurnIndex);
                        }
                      }}
                      disabled={playableTurns.length === 0 || isGeneratingPodcast}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#A32020] hover:bg-[#8A1A1A] disabled:opacity-50 rounded-md transition-colors cursor-pointer min-h-[38px]"
                    >
                      {loadingAudioId && podcastPlaying ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Carregando voz…</span>
                        </>
                      ) : podcastPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>Ouvir Podcast</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void playPodcastFromIndex(
                          Math.min(playableTurns.length - 1, podcastTurnIndex + 1)
                        )
                      }
                      disabled={
                        playableTurns.length === 0 || podcastTurnIndex >= playableTurns.length - 1
                      }
                      aria-label="Avançar para próxima fala"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-[#2A2521] hover:bg-[#3A332D] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPlaybackSpeed((prev) =>
                          prev === 1 ? 1.15 : prev === 1.15 ? 1.3 : prev === 1.3 ? 1.5 : 1
                        )
                      }
                      aria-label="Alterar velocidade do áudio"
                      className="px-2.5 py-1.5 text-xs font-mono bg-[#2A2521] hover:bg-[#3A332D] rounded-md transition-colors cursor-pointer min-h-[34px]"
                    >
                      {playbackSpeed}x
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        onOpenVideoExport(podcastTitle);
                      }}
                      disabled={playableTurns.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#181614] bg-[#D5B071] hover:bg-[#E2C288] disabled:opacity-40 rounded-md transition-colors cursor-pointer min-h-[34px]"
                    >
                      <Film className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Virar Vídeo</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Transcript Feed */}
          <div
            data-testid="interview-transcript"
            className="p-5 sm:p-7 space-y-6 max-h-[54vh] min-h-[300px] overflow-y-auto"
          >
            {messages.map((msg, idx) => {
              const isGuest = msg.role === 'guest';
              const isLoadingThisAudio = loadingAudioId === msg.id;
              const isPlayingThisAudio = playingAudioId === msg.id;
              const canCorrect =
                isGuest &&
                msg.text.trim().length > 0 &&
                messages.slice(0, idx).some((prev) => prev.role === 'host');

              if (isGuest) {
                const isCorrectingThis = correctingMsgId === msg.id;

                return (
                  <article
                    key={msg.id}
                    className={`space-y-2.5 rounded-md transition-colors ${
                      isPlayingThisAudio ? 'bg-[#F5EFE3] p-4 -mx-4 border border-[#DFD2BC]' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-[#6B6359]">
                        <span className="font-serif text-sm font-semibold text-[#181614]">
                          {guest.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{guest.title}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {canCorrect && (
                          <button
                            type="button"
                            disabled={isStreaming}
                            onClick={() => {
                              setCorrectingMsgId(isCorrectingThis ? null : msg.id);
                              setCorrectionText('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#7A542E] hover:text-[#181614] hover:bg-[#EFEAE0] rounded transition-colors cursor-pointer min-h-[32px]"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            <span>Corrigir</span>
                          </button>
                        )}

                        {msg.text.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() => void playSingleMessage(msg)}
                            disabled={isLoadingThisAudio}
                            aria-label={
                              isPlayingThisAudio
                                ? `Parar áudio de ${guest.shortName}`
                                : `Ouvir resposta de ${guest.shortName}`
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#524B42] hover:text-[#181614] hover:bg-[#EFEAE0] rounded transition-colors cursor-pointer min-h-[32px]"
                          >
                            {isLoadingThisAudio ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                <span>Gerando voz…</span>
                              </>
                            ) : isPlayingThisAudio ? (
                              <>
                                <Square
                                  className="w-3 h-3 fill-current text-[#A32020]"
                                  aria-hidden="true"
                                />
                                <span className="text-[#A32020]">Parar</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Ouvir voz</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {(msg.audienceCue || msg.emotion) && (
                      <p className="text-xs italic text-[#7A542E]">
                        {msg.audienceCue ? `Plateia: ${msg.audienceCue}` : ''}
                        {msg.audienceCue && msg.emotion ? ' · ' : ''}
                        {msg.emotion ? `Tom: ${msg.emotion}` : ''}
                      </p>
                    )}

                    <div className="text-[15.5px] sm:text-base text-[#1E1B18] leading-[1.72] max-w-prose whitespace-pre-line">
                      {msg.text ? (
                        msg.text
                      ) : (
                        <span className="inline-flex items-center gap-2 text-sm text-[#787066] italic">
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>{guest.shortName} está formulando a resposta no sofá…</span>
                        </span>
                      )}
                    </div>

                    {/* Inline Director Correction Bar */}
                    {isCorrectingThis && (
                      <div className="mt-3 p-3.5 bg-[#F3EFE6] border border-[#D8CFC0] rounded-md space-y-2.5">
                        <label
                          htmlFor={`correction-input-${msg.id}`}
                          className="block text-xs font-semibold text-[#181614]"
                        >
                          Corrigir fala de {guest.shortName} (o que não pode falar ou como responder):
                        </label>
                        <input
                          id={`correction-input-${msg.id}`}
                          type="text"
                          value={correctionText}
                          onChange={(e) => setCorrectionText(e.target.value)}
                          placeholder={`Ex.: Não use palavras modernas fora de ${guest.era} — responda com vocabulário da sua época.`}
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FBF9F5] text-[#181614] border border-[#CFC5B5] rounded-md focus:outline-none focus:border-[#A32020]"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs text-[#4B453D] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={saveCorrectionToNegative}
                              onChange={(e) => setSaveCorrectionToNegative(e.target.checked)}
                              className="rounded border-[#C7BCA8] accent-[#A32020]"
                            />
                            <span>Salvar no Prompt Negativo para as próximas falas</span>
                          </label>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCorrectingMsgId(null)}
                              className="px-3 py-1.5 text-xs text-[#5C554C] hover:text-[#181614] cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRegenerateWithCorrection(msg.id)}
                              disabled={isStreaming}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] disabled:opacity-50 rounded-md cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              <span>Refazer Resposta</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              }

              return (
                <article
                  key={msg.id}
                  className={`rounded-md px-5 py-4 ml-auto max-w-[92%] sm:max-w-[85%] border transition-colors ${
                    isPlayingThisAudio
                      ? 'bg-[#E9DFCE] border-[#C9A46A]'
                      : 'bg-[#EFEAE0] border-[#E2DACB]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#6B6359] mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#181614]">Apresentador</span>
                      <span aria-hidden="true">·</span>
                      <span>Microfone do Palco</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void playSingleMessage(msg)}
                      disabled={isLoadingThisAudio}
                      aria-label={
                        isPlayingThisAudio ? 'Parar fala do apresentador' : 'Ouvir fala do apresentador'
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#524B42] hover:text-[#181614] hover:bg-[#E2DACB] rounded transition-colors cursor-pointer"
                    >
                      {isLoadingThisAudio ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : isPlayingThisAudio ? (
                        <Square className="w-2.5 h-2.5 fill-current text-[#A32020]" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{isPlayingThisAudio ? 'Parar' : 'Ouvir'}</span>
                    </button>
                  </div>
                  <p className="text-[15px] text-[#181614] leading-relaxed whitespace-pre-line">
                    {msg.text}
                  </p>
                </article>
              );
            })}
            <div ref={transcriptEndRef} />
          </div>

          {/* Audio, Mic or API Error Strip */}
          {(apiError || audioError || micError) && (
            <div
              role="alert"
              className="mx-5 sm:mx-7 mb-3 px-4 py-3 text-xs sm:text-sm text-[#8F2424] bg-[#FBEFEF] border border-[#E7C6C6] rounded-md"
            >
              {apiError || micError || audioError}
            </div>
          )}

          {/* Host Composer with Auto-Question Generator (shown in Live Mode) */}
          {stageMode === 'live' && (
            <form
              onSubmit={handleSubmitForm}
              noValidate
              className="border-t border-[#E2DACB] bg-[#F5F1E8] p-4 sm:p-5 space-y-3"
            >
              {/* Instant Topic -> Auto-Generate Draft Question Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pb-3 border-b border-[#E5DEC9]">
                <div className="flex-1">
                  <label htmlFor="question-topic-input" className="sr-only">
                    Assunto para gerar pergunta automática
                  </label>
                  <input
                    id="question-topic-input"
                    type="text"
                    value={questionTopic}
                    disabled={isGeneratingQuestion || isStreaming}
                    onChange={(e) => setQuestionTopic(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleGenerateQuestion();
                      }
                    }}
                    placeholder={`Digite um assunto (opcional) ex.: infância, rivais, poder — ou deixe vazio para surpreender`}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#FBF9F5] text-[#181614] placeholder:text-[#8A8175] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] min-h-[38px]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => void handleGenerateQuestion()}
                  disabled={isGeneratingQuestion || isStreaming}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#F8F5EF] bg-[#7A542E] hover:bg-[#5E3F21] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                >
                  {isGeneratingQuestion ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Estudando pauta…</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Gerar Pergunta</span>
                    </>
                  )}
                </button>
              </div>

              {generatedAngle && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs bg-[#EFEAE0] border border-[#DED4C2] rounded-md text-[#3F3A34]">
                  <span>
                    <strong className="text-[#7A542E]">Gancho estudado:</strong> {generatedAngle} —{' '}
                    <span className="text-[#6B6359]">edite abaixo ou clique em Mandar no Ar.</span>
                  </span>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="host-question-input" className="text-xs font-medium text-[#5C554C]">
                    Sua pergunta no microfone para {guest.shortName} (revise e edite antes de enviar)
                  </label>

                  {isRecordingMic && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A32020] font-mono tabular-nums">
                      <span>Gravando áudio… {formatRecordingTimer(recordingSec)}</span>
                    </span>
                  )}
                  {isTranscribingMic && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A542E]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Transcrevendo sua fala…</span>
                    </span>
                  )}
                </div>

                <textarea
                  ref={questionInputRef}
                  id="host-question-input"
                  rows={3}
                  value={questionInput}
                  onChange={(e) => {
                    setQuestionInput(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendQuestion(questionInput);
                    }
                  }}
                  disabled={isStreaming || isTranscribingMic}
                  placeholder={`Fale no microfone, clique em "Gerar Pergunta" ou escreva aqui sua pergunta para ${guest.shortName}...`}
                  className="w-full px-3.5 py-3 text-sm sm:text-[15px] bg-[#FBF9F5] text-[#181614] placeholder:text-[#8D8477] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] resize-none leading-relaxed"
                />

                {validationError && (
                  <p role="alert" className="mt-2 text-xs font-medium text-[#A32020]">
                    {validationError}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleMic()}
                    disabled={isStreaming || isTranscribingMic}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px] disabled:opacity-50 ${
                      isRecordingMic
                        ? 'bg-[#A32020] text-[#F8F5EF] border-[#A32020] hover:bg-[#8A1A1A]'
                        : 'bg-[#181614] text-[#F8F5EF] border-[#181614] hover:bg-[#322E2A]'
                    }`}
                  >
                    {isRecordingMic ? (
                      <>
                        <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Parar e Enviar Voz</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Falar no Microfone</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSlangify()}
                    disabled={isStreaming || isSlangifying || isRecordingMic}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#181614] bg-[#FBF9F5] border border-[#CFC5B5] hover:bg-[#EBE4D7] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
                  >
                    {isSlangifying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Flame className="w-3.5 h-3.5 text-[#A32020]" aria-hidden="true" />
                    )}
                    <span>Esquentar Pergunta</span>
                  </button>

                  <span className="text-xs text-[#787066] hidden md:inline tabular-nums">
                    {hostTurnCount === 0
                      ? 'Primeira pergunta'
                      : `${hostTurnCount} ${hostTurnCount === 1 ? 'pergunta' : 'perguntas'}`}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isStreaming || isRecordingMic || isTranscribingMic}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-[#F8F5EF] bg-[#A32020] hover:bg-[#8A1A1A] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                >
                  {isStreaming ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>No Ar…</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mandar no Ar</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right: Director's Script, Negative Prompt & Guest Dossier Sidebar */}
        <aside aria-label="Roteiro, direção e ficha do convidado" className="lg:col-span-4 space-y-8">
          {/* Interactive Tone Selector — Clicking Generates a Fresh Editable Question */}
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#181614] mb-1">
              Estilo do Entrevistador
            </h2>
            <p className="text-xs text-[#6B6359] mb-3">
              Clique em qualquer estilo abaixo para gerar uma pergunta nova pronta para você revisar ou editar.
            </p>
            <div
              role="radiogroup"
              aria-label="Estilo de linguagem do apresentador"
              className="grid grid-cols-1 gap-2"
            >
              {SLANG_MODES.map((mode) => {
                const active = slangMode === mode.id;
                const isGeneratingThis = generatingStyleId === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isGeneratingQuestion || isStreaming}
                    onClick={() => void handleGenerateQuestion(mode.id)}
                    className={`text-left px-3.5 py-2.5 rounded-md border transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-[#181614] text-[#F8F5EF] border-[#181614]'
                        : 'bg-[#FBF9F5] text-[#181614] border-[#E0D8CA] hover:bg-[#EFEAE0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{mode.label}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          active ? 'text-[#E0BC7A]' : 'text-[#7A542E]'
                        }`}
                      >
                        {isGeneratingThis ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                            <span>Gerando…</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>Gerar pergunta</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] mt-1 leading-snug ${
                        active ? 'text-[#DCD4C8]' : 'text-[#6B6359]'
                      }`}
                    >
                      {mode.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Studio Direction & Negative Prompt Controls */}
          <div className="pt-6 border-t border-[#E0D8CA] space-y-4">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#181614] flex items-center gap-2">
                <ShieldBan className="w-4 h-4 text-[#A32020]" aria-hidden="true" />
                <span>Direção & Prompt Negativo</span>
              </h2>
              <p className="text-xs text-[#6B6359] mt-0.5">
                Corrija o que o convidado não pode falar (como palavras fora da época) e molde o jeito do entrevistador.
              </p>
            </div>

            <label className="flex items-start gap-2.5 p-3 bg-[#FBF9F5] border border-[#E0D8CA] rounded-md cursor-pointer">
              <input
                type="checkbox"
                checked={direction.strictEraAccuracy}
                onChange={(e) =>
                  onChangeDirection((prev) => ({
                    ...prev,
                    strictEraAccuracy: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-[#C7BCA8] accent-[#A32020]"
              />
              <span className="text-xs text-[#2D2925] leading-snug">
                <strong className="font-semibold text-[#181614]">
                  Fidelidade à época ({guest.era})
                </strong>
                <br />
                Impede o convidado de usar gírias e palavras modernas como se fossem da época dele.
              </span>
            </label>

            <div>
              <label
                htmlFor="negative-prompt-input"
                className="block text-xs font-semibold text-[#3F3A34] mb-1.5"
              >
                Prompt Negativo (proibido falar / evitar)
              </label>
              <textarea
                id="negative-prompt-input"
                rows={3}
                value={direction.negativePrompt}
                onChange={(e) =>
                  onChangeDirection((prev) => ({
                    ...prev,
                    negativePrompt: e.target.value,
                  }))
                }
                placeholder={`Ex.: Cleópatra não pode falar "algoritmo" ou "redes sociais" como algo normal; não fugir de perguntas pessoais.`}
                className="w-full px-3 py-2 text-xs bg-[#FBF9F5] text-[#181614] placeholder:text-[#8A8175] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] resize-none leading-relaxed"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {NEGATIVE_PROMPT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleAppendNegativePreset(preset.rule)}
                    className="px-2.5 py-1 text-[11px] font-medium text-[#4B453D] bg-[#EFEAE0] hover:bg-[#E3DACB] border border-[#DDD3C1] rounded transition-colors cursor-pointer"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="host-persona-input"
                className="block text-xs font-semibold text-[#3F3A34] mb-1.5"
              >
                Jeito do Entrevistador (seu perfil)
              </label>
              <textarea
                id="host-persona-input"
                rows={2}
                value={direction.hostPersona}
                onChange={(e) =>
                  onChangeDirection((prev) => ({
                    ...prev,
                    hostPersona: e.target.value,
                  }))
                }
                placeholder="Descreva como você entrevista: gírias preferidas, postura, curiosidade..."
                className="w-full px-3 py-2 text-xs bg-[#FBF9F5] text-[#181614] placeholder:text-[#8A8175] border border-[#D6CCBC] rounded-md focus:outline-none focus:border-[#A32020] resize-none leading-relaxed"
              />
            </div>
          </div>

          {/* Ready-to-Ask Prompts — Click Loads Into Composer to Review/Edit */}
          <div className="pt-6 border-t border-[#E0D8CA]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-serif text-lg font-semibold text-[#181614]">Pauta de Hoje</h2>
              <button
                type="button"
                onClick={() => void handleRefreshPrompts()}
                disabled={isRefreshingPrompts || isStreaming}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A542E] hover:text-[#A32020] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer min-h-[36px] px-2"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingPrompts ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Novas Perguntas</span>
              </button>
            </div>

            <p className="text-[11px] text-[#6B6359] mb-2.5">
              Clique numa pauta para carregar na caixa de edição antes de mandar no ar.
            </p>

            <div className="space-y-2.5">
              {suggestedPrompts.map((prompt, index) => (
                <button
                  key={`${guest.id}-prompt-${index}`}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => {
                    setStageMode('live');
                    setQuestionInput(prompt);
                    setGeneratedAngle('Pauta selecionada — edite se quiser ou clique em Mandar no Ar');
                    window.setTimeout(() => questionInputRef.current?.focus(), 30);
                  }}
                  className="w-full text-left px-4 py-3 text-xs sm:text-[13px] leading-relaxed text-[#2D2925] bg-[#FBF9F5] hover:bg-[#EFEAE0] border border-[#E2DACB] hover:border-[#C7BCA8] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                >
                  “{prompt}”
                </button>
              ))}
            </div>
          </div>

          {/* Archival Guest Dossier */}
          <div className="pt-6 border-t border-[#E0D8CA]">
            <h2 className="font-serif text-lg font-semibold text-[#181614] mb-3">
              Ficha do Convidado
            </h2>

            <GuestPortrait
              guest={guest}
              size="stage"
              className="w-full aspect-[4/3] rounded-md border border-[#E0D8CA] mb-4"
            />

            <dl className="divide-y divide-[#E6DFD3] text-xs">
              <div className="py-2.5 space-y-1">
                <dt className="text-[#787066]">Tema Principal</dt>
                <dd className="text-[#181614] font-medium leading-relaxed">{guest.mainTheme}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#787066]">Época</dt>
                <dd className="font-mono text-[#181614] text-right tabular-nums">{guest.era}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#787066]">Origem</dt>
                <dd className="text-[#181614] text-right">{guest.origin}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#787066]">Voz Sintetizada</dt>
                <dd className="font-mono text-[#181614] text-right">{guest.ttsVoice} · pt-BR</dd>
              </div>
              <div className="py-2.5 space-y-1">
                <dt className="text-[#787066]">Jeito no Palco</dt>
                <dd className="text-[#3F3A34] leading-relaxed">{guest.intellectualStyle}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </main>
  );
}
