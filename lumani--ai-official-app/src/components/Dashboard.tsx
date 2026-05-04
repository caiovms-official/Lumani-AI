import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useVoice, SessionStatus } from "../context/VoiceContext";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import { 
  Play, 
  Square, 
  LogOut, 
  Settings, 
  Clock, 
  TrendingUp, 
  Calendar,
  Mic,
  MicOff,
  User as UserIcon,
  Crown,
  Share2,
  Check,
  ArrowLeft,
  ExternalLink
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../services/firebase";
import { cn, formatTime } from "../lib/utils";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { 
    isActive, 
    isListening, 
    status,
    environment,
    startSession, 
    stopSession, 
    error: voiceError 
  } = useVoice();
  const navigate = useNavigate();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [sessionTime, setSessionTime] = useState(0);
  const [showCopySuccess, setShowCopySuccess] = useState(false);
  const [publicUrl, setPublicUrl] = useState("https://ais-pre-hf4ptu3ipaligpkmjhf535-478438339990.us-east1.run.app");

  useEffect(() => {
    // Fetch public app URL if configured
    const fetchConfig = async () => {
      try {
        const configDoc = await getDoc(doc(db, "configs", "payment"));
        if (configDoc.exists()) {
          const data = configDoc.data();
          if (data.publicAppUrl) {
            setPublicUrl(data.publicAppUrl);
          }
        }
      } catch (err) {
        console.error("Error fetching public URL config:", err);
      }
    };
    fetchConfig();
  }, []);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Lumani - Sua Professora de Inglês',
          text: 'Vem praticar inglês com a Lumani! É incrível.',
          url: publicUrl,
        });
      } catch (err) {
        console.error("Error sharing:", err);
        // Fallback to clipboard
        copyToClipboard();
      }
    } else {
      copyToClipboard();
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(publicUrl);
    setShowCopySuccess(true);
    setTimeout(() => setShowCopySuccess(false), 2000);
  };

  // Time management
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Trial/Subscription enforcement
  useEffect(() => {
    if (user && !user.isSubscribed && !user.isAdmin) {
      const expiry = new Date(user.subscriptionExpiry || 0).getTime();
      // Only redirect if not currently in an active session
      if (Date.now() > expiry && !isActive) {
        navigate("/subscription");
      }
    }
  }, [user, navigate, isActive]);

  // Session time tracking (for UI only, no limit)
  useEffect(() => {
    let interval: any;
    if (isActive) {
      interval = setInterval(() => {
        setSessionTime(prev => prev + 1);
      }, 1000);
    } else {
      setSessionTime(0);
    }
    return () => clearInterval(interval);
  }, [isActive]);

  const [showMicModal, setShowMicModal] = useState(false);

  const handleStartSession = async () => {
    if (user && !user.isSubscribed && !user.isAdmin) {
      const expiry = new Date(user.subscriptionExpiry || 0).getTime();
      // Only redirect if not currently in an active session
      if (Date.now() > expiry && !isActive) {
        navigate("/subscription");
        return;
      }
    }
    await startSession();
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="w-full max-w-md mx-auto min-h-screen flex flex-col p-4 sm:p-6 bg-slate-950 font-sans">

      {/* Header */}
      <header className="flex justify-between items-center mb-6 sm:mb-8 px-2 py-4 border-b border-white/5">
        <div className="flex items-center gap-4">
          {isActive && (
            <button 
              onClick={stopSession}
              className="p-2 rounded-full bg-slate-900 text-slate-400 hover:text-white transition-colors border border-white/5"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="flex flex-col">
            <span className="text-[10px] font-black text-neon-blue uppercase tracking-[0.2em] flex items-center gap-1 opacity-80">
              <Calendar className="w-3 h-3" />
              {format(currentTime, "EEEE, d 'de' MMMM", { locale: ptBR })}
            </span>
            <span className="text-2xl font-bold text-white tabular-nums tracking-tighter">
              {format(currentTime, "HH:mm:ss")}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {user?.isAdmin && (
            <button 
              onClick={() => navigate("/admin")}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 transition-all text-[10px] font-black uppercase tracking-widest shadow-[0_0_15px_rgba(59,130,246,0.1)]"
            >
              <TrendingUp className="w-4 h-4" />
              Painel Admin
            </button>
          )}
          {user?.isSubscribed && (
            <button 
              onClick={() => navigate("/subscription")}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-500 hover:bg-amber-500/20 transition-all text-[10px] font-black uppercase tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.1)]"
            >
              <Crown className="w-4 h-4" />
              Assinatura
            </button>
          )}
          <button 
            onClick={handleLogout}
            className="p-2 rounded-full bg-slate-900 border border-slate-800 text-red-400 hover:bg-red-900/20 transition-all"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Hero / Lumani Session */}
      <main className="flex-1 flex flex-col items-center justify-center space-y-6 sm:space-y-8 py-4">
        <div className="relative group">
          <div className={cn(
            "w-48 h-48 sm:w-56 sm:h-56 rounded-full overflow-hidden border-2 transition-all duration-700 relative z-10",
            isActive 
              ? "border-neon-blue scale-105 shadow-[0_0_40px_rgba(0,242,255,0.4)]" 
              : "border-slate-800"
          )}>
            {/* AI Avatar Placeholder - Glow back */}
            <div className="w-full h-full bg-slate-900/50 flex items-center justify-center relative overflow-hidden">
              {isActive && (
                <div className="absolute inset-0 bg-neon-blue/10 animate-pulse" />
              )}
              <UserIcon className={cn("w-24 h-24 transition-all duration-500", isActive ? "text-neon-blue scale-110" : "text-slate-700")} />
            </div>
            {/* Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
          </div>
          
          {/* Breathing Rings */}
          {isActive && (
            <>
              <motion.div 
                initial={{ scale: 0.9, opacity: 0.6 }}
                animate={{ scale: 1.4, opacity: 0 }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeOut" }}
                className="absolute inset-0 rounded-full border border-neon-blue pointer-events-none"
              />
              <motion.div 
                initial={{ scale: 0.9, opacity: 0.4 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 3.5, repeat: Infinity, delay: 0.8, ease: "easeOut" }}
                className="absolute inset-0 rounded-full border border-electric-blue pointer-events-none"
              />
            </>
          )}
        </div>

        <div className="text-center space-y-1">
          <h2 className="text-3xl font-bold text-white tracking-tight">Lumani</h2>
          <p className="text-neon-blue font-bold text-xs uppercase tracking-widest opacity-80">Sua Professora de Inglês</p>
          <AnimatePresence mode="wait">
            {!isActive ? (
              <motion.p 
                key="welcome"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="text-slate-500 text-sm max-w-[250px] mx-auto pt-2"
              >
                Olá {user?.name}! Pronta para nossa aula?
              </motion.p>
            ) : (
                <motion.div 
                key="session"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="flex flex-col items-center gap-1 pt-2"
              >
                <div className="flex items-center justify-center gap-2 text-white font-mono">
                  <div className="w-1.5 h-1.5 rounded-full bg-neon-blue animate-pulse shadow-[0_0_8px_rgba(0,242,255,0.8)]" />
                  <span className="text-[10px] uppercase font-black tracking-widest opacity-70">AO VIVO</span>
                  <span className="text-lg font-bold ml-1 tabular-nums">{formatTime(sessionTime)}</span>
                </div>
                {status === SessionStatus.REQUESTING && (
                  <span className="text-amber-400 text-[10px] font-bold animate-pulse">Solicitando acesso ao microfone...</span>
                )}
                {isListening && status === SessionStatus.ACTIVE && (
                  <span className="text-neon-blue text-[10px] font-bold animate-pulse">Lumani está ouvindo...</span>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Action Button */}
        <div className="w-full px-6 sm:px-12 pt-4 space-y-3">
          <button
            onClick={handleShare}
            className="w-full py-2 flex items-center justify-center gap-2 text-slate-400 hover:text-neon-blue text-[10px] uppercase font-black tracking-widest transition-all"
          >
            {showCopySuccess ? (
              <>
                <Check className="w-3 h-3" />
                Link Copiado!
              </>
            ) : (
              <>
                <Share2 className="w-3 h-3" />
                Lumani -AI-official-app
              </>
            )}
          </button>

          {!isActive ? (
            <button
              onClick={handleStartSession}
              className="btn-slim w-full h-14 bg-electric-blue hover:bg-neon-blue text-white shadow-[0_8px_30px_rgba(0,102,255,0.4)] hover:shadow-[0_8px_30px_rgba(0,242,255,0.4)] text-base"
            >
              <Play fill="currentColor" className="w-5 h-5" />
              CONVERSAR
            </button>
          ) : (
            <button
              onClick={stopSession}
              className="btn-slim w-full h-14 bg-red-600/90 hover:bg-red-500 text-white shadow-[0_8px_30px_rgba(220,38,38,0.3)] text-base"
            >
              <Square fill="currentColor" className="w-4 h-4" />
              ENCERRAR
            </button>
          )}
        </div>

        {voiceError && !isActive && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full px-4 sm:px-6"
          >
            <div className="bg-slate-900 border border-red-500/30 rounded-3xl p-6 space-y-5 shadow-2xl">
              <div className="flex items-center gap-3 text-red-500">
                <MicOff className="w-6 h-6 animate-pulse" />
                <h3 className="text-sm font-black uppercase tracking-widest">
                  {status === SessionStatus.BLOCKED ? "Microfone Bloqueado" : 
                   (voiceError === "MIC_NAO_ENCONTRADO" || voiceError === "DISPOSITIVO_NAO_ENCONTRADO") ? "Hardware não Detectado" :
                   voiceError === "AMBIENTE_INSEGURO" ? "Ambiente Inseguro" : "Erro de Sistema"}
                </h3>
              </div>
              
              <div className="space-y-4">
                {status === SessionStatus.ERROR && voiceError === "MODELO_NAO_ENCONTRADO" ? (
                  <div className="space-y-4 text-slate-300 text-xs leading-relaxed text-center">
                    <p className="font-bold text-white text-sm">IA em Manutenção</p>
                    <p>Estamos atualizando os modelos da Lumani. Por favor, tente novamente em alguns instantes.</p>
                    <button 
                      onClick={() => window.location.reload()}
                      className="w-full py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[10px] font-bold"
                    >
                      Tentar Recarregar
                    </button>
                  </div>
                ) : status === SessionStatus.BLOCKED || voiceError === "ACESSO_NEGADO" || voiceError === "MIC_NAO_ENCONTRADO" || voiceError === "DISPOSITIVO_NAO_ENCONTRADO" ? (
                  <div className="space-y-4 text-slate-300 text-xs leading-relaxed">
                    <p className="font-bold text-white text-sm">
                      {(voiceError === "MIC_NAO_ENCONTRADO" || voiceError === "DISPOSITIVO_NAO_ENCONTRADO") ? "Microfone não encontrado!" : "O acesso foi negado."} 
                      A Lumani precisa te ouvir para ensinar!
                    </p>
                    
                    <div className="bg-slate-950/50 p-4 rounded-2xl border border-white/5 space-y-4">
                      {environment === "apk" || 
                       navigator.userAgent.toLowerCase().includes("wv") || 
                       navigator.userAgent.toLowerCase().includes("android") ? (
                        <div className="space-y-3">
                          <p className="text-amber-400 font-bold uppercase text-[9px] tracking-widest text-center">🔐 ERRO DE PERMISSÃO NO APK</p>
                          <p className="text-[10px] text-center opacity-80">O microfone está desativado. Siga os passos abaixo:</p>
                          
                          <div className="space-y-2">
                            <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                              <p className="text-white font-bold mb-1">1. Configurações do Celular</p>
                              <p className="opacity-70 text-[9px]">Vá em <span className="text-white">Configurações &gt; Aplicativos &gt; Lumani &gt; Permissões</span>.</p>
                            </div>
                            
                            <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                              <p className="text-white font-bold mb-1">2. Ativar Microfone</p>
                              <p className="opacity-70 text-[9px]">Selecione "Microfone" e marque <span className="text-neon-blue">"Permitir durante o uso"</span>.</p>
                            </div>

                            <div className="p-3 bg-neon-blue/10 rounded-xl border border-neon-blue/20">
                              <p className="text-neon-blue font-bold mb-1 text-[10px]">⚠️ Opção de Microfone não aparece?</p>
                              <p className="opacity-70 text-[9px]">Se não houver opção de microfone nas configurações, o APK foi criado sem permissão interna. Use o botão azul abaixo para abrir no Chrome.</p>
                            </div>

                            <button 
                              onClick={() => window.open(window.location.href, '_blank')}
                              className="w-full py-4 bg-neon-blue text-slate-950 rounded-xl text-[11px] font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,242,255,0.3)]"
                            >
                              <ExternalLink className="w-4 h-4" />
                              ABRIR NO CHROME (RESOLVE O ERRO)
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-white font-bold tracking-tight">COMO RESOLVER NO NAVEGADOR:</p>
                          <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-2">
                            <p className="text-[10px] leading-relaxed">1. Clique no ícone de <span className="text-neon-blue font-bold">CADEADO (🔒)</span> na barra de endereço (topo da tela).</p>
                            <p className="text-[10px] leading-relaxed">2. Encontre "Microfone" e selecione <span className="text-neon-blue font-bold">"PERMITIR"</span> ou clique em <span className="text-white font-bold">"Redefinir permissão"</span>.</p>
                            <p className="text-[10px] leading-relaxed">3. Clique em <span className="text-white font-bold">RECARREGAR</span> abaixo para aplicar.</p>
                          </div>
                          <p className="text-[9px] pt-1 opacity-60 italic text-center">No iOS/Safari: Ajustes &gt; Safari &gt; Microfone &gt; Permitir.</p>
                        </div>
                      )}
                    </div>
                  </div>
                ) : voiceError === "AMBIENTE_INSEGURO" ? (
                  <div className="space-y-3 text-slate-300 text-xs leading-relaxed">
                    <p className="text-red-400 font-bold">O microfone exige HTTPS para funcionar.</p>
                    <p>Por segurança, os navegadores modernos bloqueiam o áudio em conexões não seguras.</p>
                    <button 
                      onClick={() => window.location.href = window.location.href.replace("http://", "https://")}
                      className="w-full py-2 bg-white/10 rounded-lg text-white font-bold text-[10px] uppercase"
                    >
                      Mudar para HTTPS agora
                    </button>
                  </div>
                ) : (
                  <div className="bg-slate-950/50 p-4 rounded-2xl border border-white/5 text-red-200 text-xs leading-relaxed font-medium">
                    {(voiceError === "MIC_NAO_ENCONTRADO" || voiceError === "DISPOSITIVO_NAO_ENCONTRADO") ? "Nenhum microfone detectado. Verifique os cabos ou o hardware." : 
                     voiceError === "MIC_OCUPADO" ? "O microfone está sendo usado por outro aplicativo." : 
                     voiceError === "ASSINATURA_EXPIRADA" ? (
                       <div className="space-y-1">
                         <p>Sua aula de teste acabou. Assine o plano Pro para continuar!</p>
                         <p className="text-[10px] opacity-60">Sem fidelidade • Cancele quando quiser</p>
                       </div>
                     ) : 
                     voiceError}
                  </div>
                )}
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => window.location.reload()}
                  className="w-full py-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400 text-[10px] font-black uppercase tracking-widest hover:bg-red-500 hover:text-white transition-all shadow-lg active:scale-95"
                >
                  Recarregar
                </button>
                <button 
                  onClick={() => {
                    stopSession();
                    setTimeout(startSession, 300);
                  }}
                  className="w-full py-4 bg-neon-blue text-slate-950 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-white transition-all shadow-[0_0_20px_rgba(0,242,255,0.2)] active:scale-95"
                >
                  Tentar Novamente
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </main>

      {/* Footer Stats */}
      <footer className="mt-6 sm:mt-8 pb-4">
        <div 
          onClick={() => navigate("/subscription")}
          className="w-full bg-slate-900/50 backdrop-blur border border-slate-800 p-4 sm:p-5 rounded-2xl cursor-pointer hover:bg-slate-900/80 transition-all group flex items-center justify-between shadow-[0_4px_20px_rgba(0,0,0,0.2)]"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
              <Crown className="w-5 h-5 text-amber-500" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-widest transition-colors group-hover:text-amber-400">
                Plano Atual
              </span>
              <span className="text-base sm:text-lg font-bold text-white leading-tight">
                {user?.isAdmin ? "Acesso Ilimitado (Admin)" : (user?.isSubscribed ? "Premium Pro" : "Teste (24h Grátis)")}
              </span>
              {!user?.isAdmin && (
                <span className="text-[9px] text-slate-500 font-bold uppercase tracking-tight opacity-50">Cancele quando quiser</span>
              )}
            </div>
          </div>
          <span className="text-blue-400 text-[10px] sm:text-xs uppercase font-black tracking-widest group-hover:text-blue-300">
            {user?.isAdmin ? "Ver Conta →" : (user?.isSubscribed ? "Ver Detalhes →" : "Assinar Pro →")}
          </span>
        </div>
      </footer>
    </div>
  );
}
