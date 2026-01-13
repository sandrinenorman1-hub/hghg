
import { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { createBlob, decode, decodeAudioData } from '../utils/audioUtils';

export interface ChatMessage {
  role: 'user' | 'model' | 'system';
  text: string;
  timestamp: number;
}

export interface AppLog {
  id: string;
  type: 'info' | 'tool' | 'error' | 'success';
  message: string;
  timestamp: number;
  data?: any;
}

interface UseLiveAudioReturn {
  isConnected: boolean;
  isConnecting: boolean;
  isMuted: boolean;
  setIsMuted: (val: boolean) => void;
  error: string | null;
  connect: (systemInstruction: string) => Promise<void>;
  disconnect: () => void;
  volume: number;
  history: ChatMessage[];
  clearHistory: () => void;
  importHistory: (text: string) => void;
  currentInput: string;
  currentOutput: string;
  voiceName: string;
  setVoiceName: (voice: string) => void;
  logs: AppLog[];
  clearLogs: () => void;
  isSearching: boolean;
}

const STORAGE_KEY = 'oracle_absolute_memory_v75';

export const useLiveAudio = (): UseLiveAudioReturn => {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [volume, setVolume] = useState(0);
  const [voiceName, setVoiceName] = useState('Charon');
  const [history, setHistory] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  });
  const [currentInput, setCurrentInput] = useState('');
  const [currentOutput, setCurrentOutput] = useState('');
  const [logs, setLogs] = useState<AppLog[]>([]);

  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const streamRef = useRef<MediaStream | null>(null);
  
  const isMutedRef = useRef(false);
  const inputAccumulatorRef = useRef('');
  const outputAccumulatorRef = useRef('');
  const historyRef = useRef<ChatMessage[]>(history);

  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { 
    historyRef.current = history;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history)); 
  }, [history]);

  const addLog = useCallback((type: AppLog['type'], message: string, data?: any) => {
    setLogs(prev => [{
      id: Math.random().toString(36).substr(2, 9),
      type,
      message,
      timestamp: Date.now(),
      data
    }, ...prev].slice(0, 50));
  }, []);

  const stopAudio = useCallback((reason?: string) => {
    addLog('info', reason || 'Session terminée.');
    sourcesRef.current.forEach(s => { try { s.stop(); s.disconnect(); } catch (e) {} });
    sourcesRef.current.clear();
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    if (inputAudioContextRef.current) inputAudioContextRef.current.close().catch(() => {});
    if (outputAudioContextRef.current) outputAudioContextRef.current.close().catch(() => {});
    
    setIsConnected(false);
    setIsConnecting(false);
    setIsMuted(false);
    setIsSearching(false);
    setVolume(0);
    inputAccumulatorRef.current = '';
    outputAccumulatorRef.current = '';
    setCurrentInput('');
    setCurrentOutput('');
    sessionPromiseRef.current = null;
  }, [addLog]);

  const connect = useCallback(async (baseInstruction: string) => {
    if (isConnected || isConnecting) return;
    setIsConnecting(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } 
      });
      streamRef.current = stream;
      
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const inputCtx = new AudioContextClass({ sampleRate: 16000 });
      const outputCtx = new AudioContextClass({ sampleRate: 24000 });
      inputAudioContextRef.current = inputCtx; 
      outputAudioContextRef.current = outputCtx;

      const source = inputCtx.createMediaStreamSource(stream);
      const scriptProcessor = inputCtx.createScriptProcessor(2048, 1, 1);
      
      scriptProcessor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        
        // Calcul du volume pour le retour visuel
        let sum = 0; 
        for (let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
        const rms = Math.sqrt(sum / inputData.length);
        setVolume(rms * 100);

        if (sessionPromiseRef.current && !isMutedRef.current) {
           const pcmBlob = createBlob(inputData);
           sessionPromiseRef.current.then(s => {
             if (s) s.sendRealtimeInput({ media: pcmBlob });
           }).catch(() => {});
        }
      };
      
      source.connect(scriptProcessor);
      scriptProcessor.connect(inputCtx.destination);

      // On ne garde que les 10 derniers échanges pour éviter de saturer le systemInstruction
      const recentHistory = historyRef.current.slice(-10);
      const historyLog = recentHistory.length > 0 
        ? `\n\n### HISTORIQUE RÉCENT :\n${recentHistory.map(m => `[${m.role === 'user' ? 'Auteur' : 'Oracle'}]: ${m.text}`).join('\n')}\n`
        : "";

      const fullInstruction = baseInstruction + historyLog;

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => { 
            setIsConnected(true); 
            setIsConnecting(false); 
            addLog('success', 'Liaison neuronale établie.'); 
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.toolCall) {
              setIsSearching(true);
              addLog('tool', 'Recherche en cours...');
            }

            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => { try { s.stop(); } catch (e) {} });
              sourcesRef.current.clear();
              nextStartTimeRef.current = outputCtx.currentTime;
              setIsSearching(false);
              return;
            }

            const inText = message.serverContent?.inputTranscription?.text;
            const outText = message.serverContent?.outputTranscription?.text;
            
            if (inText) { inputAccumulatorRef.current += inText; }
            if (outText) { outputAccumulatorRef.current += outText; }

            if (message.serverContent?.turnComplete) {
              setIsSearching(false);
              const u = inputAccumulatorRef.current.trim();
              const m = outputAccumulatorRef.current.trim();
              if (u || m) {
                setHistory(prev => [
                  ...prev, 
                  ...(u ? [{ role: 'user' as const, text: u, timestamp: Date.now() }] : []),
                  ...(m ? [{ role: 'model' as const, text: m, timestamp: Date.now() }] : [])
                ]);
              }
              inputAccumulatorRef.current = ''; outputAccumulatorRef.current = '';
            }

            const audioData = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData && outputCtx) {
              const buf = await decodeAudioData(decode(audioData), outputCtx, 24000, 1);
              const node = outputCtx.createBufferSource();
              node.buffer = buf; 
              node.connect(outputCtx.destination);
              const start = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
              node.start(start); 
              nextStartTimeRef.current = start + buf.duration;
              node.onended = () => sourcesRef.current.delete(node);
              sourcesRef.current.add(node);
            }
          },
          onerror: (e) => { 
            console.error(e);
            setError('Erreur de liaison.'); 
            stopAudio('Echec de connexion'); 
          },
          onclose: () => stopAudio('Session terminée par le serveur')
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          systemInstruction: fullInstruction,
          tools: [{ googleSearch: {} }],
          inputAudioTranscription: {}, 
          outputAudioTranscription: {},
        }
      });
      sessionPromiseRef.current = sessionPromise;
    } catch (err: any) { 
      setIsConnecting(false); 
      stopAudio('Erreur Microphone'); 
    }
  }, [isConnected, isConnecting, stopAudio, voiceName, addLog]);

  const importHistory = useCallback((text: string) => {
    const lines = text.split('\n');
    const newHistory: ChatMessage[] = [];
    lines.forEach(line => {
      if (line.includes('[AUTEUR] : ')) {
        newHistory.push({ role: 'user', text: line.split('[AUTEUR] : ')[1].trim(), timestamp: Date.now() });
      } else if (line.includes('[EXPERT] : ')) {
        newHistory.push({ role: 'model', text: line.split('[EXPERT] : ')[1].trim(), timestamp: Date.now() });
      }
    });
    if (newHistory.length > 0) {
      setHistory(newHistory);
      addLog('success', 'Dossier importé.');
    }
  }, [addLog]);

  return { isConnected, isConnecting, isMuted, setIsMuted, error, connect, disconnect: () => stopAudio('Arrêt'), volume, history, clearHistory: () => { setHistory([]); localStorage.removeItem(STORAGE_KEY); }, importHistory, currentInput, currentOutput, voiceName, setVoiceName, logs, clearLogs: () => setLogs([]), isSearching };
};
