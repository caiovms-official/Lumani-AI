import React, { createContext, useContext, useState, useRef, useEffect } from "react";
import { GoogleGenAI, Modality, LiveServerMessage } from "@google/genai";
import { useAuth } from "./AuthContext";
import { db } from "../services/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";

export enum SessionStatus {
  IDLE = "idle",
  REQUESTING = "solicitando_permissao",
  ACTIVE = "ativo",
  ERROR = "erro",
  BLOCKED = "bloqueado"
}

interface VoiceContextType {
  isActive: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  status: SessionStatus;
  startSession: () => Promise<void>;
  stopSession: () => void;
  error: string | null;
  environment: "browser" | "apk" | "unknown";
}

const VoiceContext = createContext<VoiceContextType | undefined>(undefined);

// Helper: Convert Float32Array to Int16 PCM
function float32ToPCM16(float32Array: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

// Helper: Convert base64 string to Uint8Array
function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = window.atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Helper: Convert PCM16 (Int16) to Float32
function pcm16ToFloat32(pcm16: Int16Array): Float32Array {
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / 32768;
  }
  return float32;
}

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isActive, setIsActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [status, setStatus] = useState<SessionStatus>(SessionStatus.IDLE);
  const [error, setError] = useState<string | null>(null);
  const [environment, setEnvironment] = useState<"browser" | "apk" | "unknown">("unknown");

  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sessionRef = useRef<any>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const isActiveRef = useRef(false);
  const audioQueueRef = useRef<Float32Array[]>([]);
  const isPlayingRef = useRef(false);
  const nextStartTimeRef = useRef(0);
  const farewellTimerRef = useRef<NodeJS.Timeout | null>(null);
  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const trialExpiryTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Enhanced Environment Detection (APK vs Browser)
    const ua = navigator.userAgent.toLowerCase();
    const isWebView = /wv|webview|android.*browser/i.test(ua);
    const isFileProtocol = window.location.protocol === "file:";
    const isAPKEnvironment = isWebView || isFileProtocol || ua.includes("; wv)") || ua.includes("apk-creator") || ua.includes("crosswalk");
    
    // Attempt to probe for common APK wrapper bridges
    const hasAndroidInterface = (window as any).Android || (window as any).JSInterface;
    
    console.log("Environment Probe:", { ua, isWebView, isFileProtocol, isAPKEnvironment, hasAndroidInterface });
    setEnvironment((isAPKEnvironment || hasAndroidInterface) ? "apk" : "browser");
  }, []);

  const processAudioQueue = async () => {
    if (isPlayingRef.current || !audioContextRef.current || audioQueueRef.current.length === 0) return;
    if (audioContextRef.current.state === "closed") return;

    isPlayingRef.current = true;
    try {
      while (audioQueueRef.current.length > 0) {
        const samples = audioQueueRef.current.shift();
        if (!samples || !audioContextRef.current) continue;

        const buffer = audioContextRef.current.createBuffer(1, samples.length, 24000);
        buffer.copyToChannel(samples, 0);
        
        const source = audioContextRef.current.createBufferSource();
        activeSourceRef.current = source;
        source.buffer = buffer;
        source.connect(audioContextRef.current.destination);

        const now = audioContextRef.current.currentTime;
        const startTime = Math.max(now, nextStartTimeRef.current);
        source.start(startTime);
        nextStartTimeRef.current = startTime + buffer.duration;
        
        source.onended = () => {
          if (activeSourceRef.current === source) {
            activeSourceRef.current = null;
          }
          if (audioQueueRef.current.length === 0) {
            setIsSpeaking(false);
          }
        };
        
        await new Promise(resolve => setTimeout(resolve, (buffer.duration * 1000) - 20));
      }
    } finally {
      isPlayingRef.current = false;
    }
  };

  const getMicrophoneStream = async (retries = 2): Promise<MediaStream> => {
    const highQualConstraints: MediaStreamConstraints = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }
    };

    const minimalConstraints: MediaStreamConstraints = { audio: true };

    const tryGUM = async (constraints: MediaStreamConstraints): Promise<MediaStream> => {
      // Diagnostic check for permissions if available
      try {
        if (navigator.permissions && (navigator.permissions as any).query) {
          const status = await navigator.permissions.query({ name: 'microphone' as any });
          console.log("Mic permission status before prompt:", status.state);
        }
      } catch (e) {
        console.warn("Permissions API check failed (expected in some browsers):", e);
      }

      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        return await navigator.mediaDevices.getUserMedia(constraints);
      }
      const legacyGUM = (navigator as any).getUserMedia || 
                        (navigator as any).webkitGetUserMedia || 
                        (navigator as any).mozGetUserMedia || 
                        (navigator as any).msGetUserMedia;
      if (legacyGUM) {
        return await new Promise<MediaStream>((resolve, reject) => {
          legacyGUM.call(navigator, constraints, resolve, reject);
        });
      }
      throw new Error("MEDIA_DEVICES_NOT_SUPPORTED");
    };

    try {
      console.log("Trying microphone access...");
      // Try minimal constraints first to ensure the prompt appears and is accepted
      // High-quality constraints can sometimes be rejected by specific devices/drivers
      return await tryGUM(minimalConstraints);
    } catch (err: any) {
      console.warn("Primary mic access failed:", err);
      
      const errorMsg = (err.message || "").toLowerCase();
      const errorName = err.name || "";
      
      // Check for hardware not found early
      if (errorName === "NotFoundError" || errorMsg.includes("notfound") || errorMsg.includes("device not found") || errorMsg.includes("dispositivo não encontrado")) {
        throw new Error("DISPOSITIVO_NAO_ENCONTRADO");
      }

      // Check for user rejection
      if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError" || errorMsg.includes("denied") || errorMsg.includes("permission")) {
        throw new Error("BLOCKED_BY_USER");
      }

      // If it failed for other reasons (e.g. overconstrained), try high-quality as fallback or retry
      try {
        console.log("Retrying with high-quality constraints...");
        return await tryGUM(highQualConstraints);
      } catch (minErr: any) {
        console.warn("All mic access attempts failed:", minErr);
        if (retries > 0) {
          await new Promise(resolve => setTimeout(resolve, 800));
          return getMicrophoneStream(retries - 1);
        }
        throw new Error("DISPOSITIVO_NAO_ENCONTRADO");
      }
    }
  };

  const startSession = async () => {
    if (!user) return;
    
    // 1. Reset state
    setError(null);
    setStatus(SessionStatus.REQUESTING);
    setIsActive(false);
    setIsListening(false);
    setIsSpeaking(false);
    audioQueueRef.current = [];

    // CRITICAL FIRST STEP: Request Microphone immediately
    // This maximizes the chance of the browser accepting the gesture
    let stream: MediaStream;
    try {
      stream = await getMicrophoneStream();
      streamRef.current = stream;
    } catch (err: any) {
      console.error("Mic access failed in startSession:", err);
      if (err.message === "BLOCKED_BY_USER") {
        setStatus(SessionStatus.BLOCKED);
        setError("ACESSO_NEGADO");
      } else {
        setStatus(SessionStatus.ERROR);
        setError(err.message === "DISPOSITIVO_NAO_ENCONTRADO" ? "MIC_NAO_ENCONTRADO" : err.message);
      }
      return;
    }

    // 2. Initialize AudioContext (immediately after GUM while gesture is still fresh)
    let audioCtx: AudioContext | null = null;
    try {
      const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass({ sampleRate: 16000 });
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }
        audioContextRef.current = audioCtx;
        nextStartTimeRef.current = audioCtx.currentTime;
      }
    } catch (audioCtxErr) {
      console.warn("AudioContext init failed:", audioCtxErr);
    }
    
    // 3. Status Check & Setup
    try {
      // 4. HTTPS/Secure Context Check
      const isLocal = window.location.hostname === "localhost" || 
                     window.location.hostname === "127.0.0.1" || 
                     window.location.hostname.includes(".run.app");
      
      if (!window.isSecureContext && !isLocal && window.location.protocol !== "file:") {
        stream.getTracks().forEach(t => t.stop());
        setStatus(SessionStatus.ERROR);
        throw new Error("SECURITY_ERROR_HTTPS");
      }

      // 5. Subscription Check
      if (!user.isSubscribed && !user.isAdmin) {
        const expiry = new Date(user.subscriptionExpiry || 0).getTime();
        if (Date.now() > expiry) {
          stream.getTracks().forEach(t => t.stop());
          setStatus(SessionStatus.ERROR);
          throw new Error("SUBSCRIPTION_EXPIRED");
        }
      }

      // 6. Initialize Live Session
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        stream.getTracks().forEach(t => t.stop());
        throw new Error("AUTH_KEY_MISSING");
      }
      
      const ai = new GoogleGenAI({ apiKey });
      
      const systemInstruction = `
        Your name is Lumani (phonetic: "Loo-MA-nee"). You are a dedicated, friendly English teacher.
        - Speak mostly in Portuguese.
        - Use English only for teaching terms/phrases.
        - Be direct and interactive.
        - Pronounce your name as "Loo-MA-neen".
      `;

      // 7. Verify AudioContext
      if (!audioContextRef.current && audioCtx) {
        audioContextRef.current = audioCtx;
      }
      const activeCtx = audioContextRef.current;
      if (!activeCtx) {
        throw new Error("AUDIO_CONTEXT_FAILED");
      }

      // 8. Connect Live Session
      const sessionPromise = ai.live.connect({
        model: "gemini-3.1-flash-live-preview",
        callbacks: {
          onopen: () => {
            console.log("Connected to Lumani");
            setStatus(SessionStatus.ACTIVE);
            setIsActive(true);
            isActiveRef.current = true;
            setIsListening(true);

            const source = activeCtx.createMediaStreamSource(stream);
            const processor = activeCtx.createScriptProcessor(2048, 1, 1);
            processorRef.current = processor;
            
            source.connect(processor);
            processor.connect(activeCtx.destination);

            processor.onaudioprocess = (e) => {
              if (isActiveRef.current) {
                const inputData = e.inputBuffer.getChannelData(0);
                const pcm16 = float32ToPCM16(inputData);
                
                // Safer way to convert to base64 to avoid stack overflow on large buffers
                const uint8 = new Uint8Array(pcm16);
                let binary = "";
                for (let i = 0; i < uint8.length; i++) {
                  binary += String.fromCharCode(uint8[i]);
                }
                const base64 = window.btoa(binary);
                
                sessionPromise.then((session) => {
                  try {
                    session.sendRealtimeInput({
                      audio: { data: base64, mimeType: "audio/pcm;rate=16000" }
                    });
                  } catch (sendErr) {
                    console.warn("Audio send failed:", sendErr);
                  }
                });
              }
            };

            // Initial welcome text
            setTimeout(() => {
              if (isActiveRef.current) {
                sessionPromise.then((session) => {
                  session.sendRealtimeInput({ 
                    text: `Oi Lumani! Se apresente para o seu aluno ${user.name} agora.` 
                  });
                });
              }
            }, 500);

            // Proactive Session Monitoring
            // 27 minutes: Trigger Lumani to say goodbye
            farewellTimerRef.current = setTimeout(() => {
              if (isActiveRef.current) {
                sessionPromise.then((session) => {
                  const message = `Lumani, a aula já durou quase 30 minutos. Por favor, encerre a aula agora de forma MUITO amigável chamando o aluno ${user.name} pelo nome. Diga exatamente: 'Vamos encerrar por hoje, ${user.name}, só para dar uma refrescada na mente e você assimilar melhor. Você pode voltar mais tarde para continuarmos de onde paramos, tá bom? Vá tomar uma água ou um suco, refresque a cabeça e depois a gente volta.'`;
                  session.sendRealtimeInput({ text: message });
                });
              }
            }, 27 * 60 * 1000);

            // 29.5 minutes: Force close to avoid technical server aborted error
            closeTimerRef.current = setTimeout(() => {
              if (isActiveRef.current) {
                console.log("Auto-closing session after Lumani finished farewell.");
                stopSession();
              }
            }, 29.5 * 60 * 1000);

            // Proactive Trial Expiry Check (for non-admins)
            if (!user.isSubscribed && !user.isAdmin && user.subscriptionExpiry) {
              const expiryTime = new Date(user.subscriptionExpiry).getTime();
              const timeUntilExpiry = expiryTime - Date.now();

              if (timeUntilExpiry > 0) {
                // If expiry is within 30 minutes, schedule a warning
                // We'll warn 2 minutes before the actual total block
                const warningTime = Math.max(0, timeUntilExpiry - 2 * 60 * 1000);
                
                trialExpiryTimerRef.current = setTimeout(() => {
                  if (isActiveRef.current) {
                    sessionPromise.then((session) => {
                      const message = `Lumani, o tempo de teste gratuito do aluno ${user.name} está acabando (faltam 2 minutos). Por favor, avise-o de forma muito carinhosa que o período de teste está chegando ao fim e que ele precisará assinar o plano premium para continuarem as aulas depois. Finalize a aula com a mensagem de encerramento padrão: 'Vamos encerrar por hoje, ${user.name}, só para dar uma refrescada na mente e você assimilar melhor. Você pode voltar mais tarde para continuarmos de onde paramos, tá bom? Vá tomar uma água ou um suco, refresque a cabeça.'`;
                      session.sendRealtimeInput({ text: message });
                    });

                    // Force stop and redirect 1.5 minutes after warning (30 seconds before hard limit)
                    setTimeout(() => {
                      if (isActiveRef.current) {
                        stopSession();
                        window.location.href = "/subscription";
                      }
                    }, 90 * 1000);
                  }
                }, warningTime);
              }
            }
          },
          onmessage: async (message: LiveServerMessage) => {
            const msg = message as any;

            // Handle GoAway signal to close session gracefully as per API docs
            const hasGoAway = msg.goAway || msg.serverContent?.goAway || msg.setupComplete?.goAway;
            if (hasGoAway) {
              console.log("GoAway signal received from server. Closing gracefully.");
              stopSession();
              return;
            }

            if (msg.serverContent?.modelTurn?.parts) {
              for (const part of msg.serverContent.modelTurn.parts) {
                if (part.inlineData?.data) {
                  const uint8 = base64ToUint8Array(part.inlineData.data);
                  const pcm16 = new Int16Array(uint8.buffer);
                  const float32 = pcm16ToFloat32(pcm16);
                  
                  audioQueueRef.current.push(float32);
                  if (!isPlayingRef.current) {
                    setIsSpeaking(true);
                    processAudioQueue();
                  }
                }
              }
            }

            if (msg.serverContent?.interrupted) {
              console.log("AI speech interrupted, stopping current playback");
              audioQueueRef.current = [];
              isPlayingRef.current = false;
              setIsSpeaking(false);
              nextStartTimeRef.current = 0;
              
              if (activeSourceRef.current) {
                try {
                  activeSourceRef.current.stop();
                  activeSourceRef.current = null;
                } catch (e) {
                  // Ignore if already stopped
                }
              }
            }
          },
          onerror: (err: any) => {
            console.error("Session error:", err);
            const errStr = (err?.message || "").toLowerCase();
            
            // Silence common session-end errors
            if (errStr.includes("goaway") || errStr.includes("aborted") || errStr.includes("connection reset")) {
               console.log("Expected session end error. Stopping session silently.");
               stopSession();
               return;
            }

            if (errStr.includes("not found") || errStr.includes("404") || errStr.includes("supported")) {
              setError("MODELO_NAO_ENCONTRADO");
            } else {
              setError(errStr || "Erro na conexão com a IA");
            }
            setStatus(SessionStatus.ERROR);
          },
          onclose: () => {
            console.log("Session closed");
            stopSession();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction,
        }
      });

      sessionRef.current = await sessionPromise;
    } catch (err: any) {
      console.error("Critical Error:", err);
      const msg = err.message || "";
      
      if (msg === "BLOCKED_BY_USER") {
        setStatus(SessionStatus.BLOCKED);
        setError("ACESSO_NEGADO");
      } else if (msg === "DISPOSITIVO_NAO_ENCONTRADO" || err.name === "NotFoundError" || msg.includes("Requested device not found")) {
        setStatus(SessionStatus.ERROR);
        setError("MIC_NAO_ENCONTRADO");
      } else if (msg === "SECURITY_ERROR_HTTPS") {
        setStatus(SessionStatus.ERROR);
        setError("AMBIENTE_INSEGURO");
      } else if (msg === "SUBSCRIPTION_EXPIRED") {
        setStatus(SessionStatus.ERROR);
        setError("ASSINATURA_EXPIRADA");
      } else if (err.name === "NotFoundError") {
        setStatus(SessionStatus.ERROR);
        setError("MIC_NAO_ENCONTRADO");
      } else if (err.name === "NotReadableError") {
        setStatus(SessionStatus.ERROR);
        setError("MIC_OCUPADO");
      } else {
        setStatus(SessionStatus.ERROR);
        setError(msg || "Erro ao iniciar microfone");
      }
      setIsActive(false);
    }
  };

  const stopSession = () => {
    // Clear timers
    if (farewellTimerRef.current) clearTimeout(farewellTimerRef.current);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    if (trialExpiryTimerRef.current) clearTimeout(trialExpiryTimerRef.current);
    farewellTimerRef.current = null;
    closeTimerRef.current = null;
    trialExpiryTimerRef.current = null;

    setStatus(SessionStatus.IDLE);
    setIsActive(false);
    isActiveRef.current = false;
    setIsListening(false);
    setIsSpeaking(false);
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    if (sessionRef.current) {
      try { sessionRef.current.close(); } catch (e) {}
      sessionRef.current = null;
    }
    
    if (audioContextRef.current) {
      if (audioContextRef.current.state !== "closed") {
        audioContextRef.current.close();
      }
      audioContextRef.current = null;
    }

    audioQueueRef.current = [];
    isPlayingRef.current = false;
  };

  return (
    <VoiceContext.Provider value={{ 
      isActive, 
      isListening, 
      isSpeaking, 
      status,
      startSession, 
      stopSession, 
      error,
      environment
    }}>
      {children}
    </VoiceContext.Provider>
  );
}

export const useVoice = () => {
  const context = useContext(VoiceContext);
  if (!context) throw new Error("useVoice must be used within VoiceProvider");
  return context;
};

