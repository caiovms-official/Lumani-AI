import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../services/firebase";
import { Check, ShieldCheck, Zap, ArrowLeft, Crown, XCircle } from "lucide-react";

export default function Subscription() {
  const { user, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  useEffect(() => {
    // Subscription page logic
  }, []);

  const handleSubscribe = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/payments/create-preference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          userId: user?.id, 
          email: user?.email
        }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || data.details || "Falha na comunicação com o servidor");
      }

      if (data.init_point) {
        window.location.href = data.init_point;
      } else {
        throw new Error("Ponto de início não encontrado no retorno do Mercado Pago");
      }
    } catch (error: any) {
      console.error("Error creating payment:", error);
      alert(`Erro: ${error.message}\n\nPor favor, verifique se o MERCADO_PAGO_ACCESS_TOKEN foi adicionado corretamente às configurações do app e se é um token válido.`);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    setCancelling(true);
    try {
      // In a real app, this would call Mercado Pago to cancel the preapproval
      const response = await fetch("/api/payments/cancel-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id }),
      });

      if (response.ok) {
        await updateProfile({ isSubscribed: false });
        alert("Sua assinatura foi cancelada com sucesso. Você não será mais cobrado.");
        setShowCancelConfirm(false);
      } else {
        throw new Error("Falha ao cancelar");
      }
    } catch (error) {
      console.error("Error cancelling subscription:", error);
      alert("Erro ao cancelar assinatura. Por favor, contate o suporte.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col p-6 bg-slate-950 font-sans">
      <header className="mb-8">
        <button 
          onClick={() => navigate("/")}
          className="p-2 rounded-full bg-slate-900 text-slate-400 hover:text-white transition-colors border border-white/5"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
      </header>

      <main className="flex-1 flex flex-col items-center">
        <div className="w-20 h-20 bg-blue-500/10 rounded-3xl flex items-center justify-center mb-6 border border-blue-500/20 shadow-[0_0_30px_rgba(59,130,246,0.2)]">
          <Crown className="w-10 h-10 text-blue-400" />
        </div>
        
        <h1 className="text-3xl font-bold text-white text-center mb-2">Upgrade para Pro</h1>
        <p className="text-slate-400 text-center mb-8">
          Seu período de teste de 24 horas acabou. Assine agora para continuar conversando com a Lumani.
        </p>

        <div className="w-full bg-slate-900 border border-neon-blue/20 rounded-3xl p-8 relative overflow-hidden group shadow-[0_0_40px_rgba(0,242,255,0.05)]">
          {/* Accent decoration */}
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-neon-blue/10 rounded-full blur-3xl group-hover:bg-neon-blue/20 transition-all" />
          
          <div className="flex justify-between items-start mb-6 relative z-10">
            <div>
              <h3 className="text-xl font-bold text-white tracking-tight">Plano Mensal</h3>
              <p className="text-neon-blue text-[10px] uppercase font-black tracking-widest opacity-80 mt-1">Assinatura Recorrente</p>
            </div>
            <div className="text-right">
              <span className="text-3xl font-bold text-white tracking-tighter">R$ 25,90</span>
              <p className="text-slate-500 text-[10px] uppercase font-black tracking-widest">/mês</p>
            </div>
          </div>

          <ul className="space-y-4 mb-8 relative z-10">
            <li className="flex items-center gap-3 text-slate-300 text-sm">
              <div className="w-5 h-5 rounded-full bg-neon-blue/10 flex items-center justify-center">
                <Check className="w-3 h-3 text-neon-blue" />
              </div>
              Conversação Ilimitada
            </li>
            <li className="flex items-center gap-3 text-slate-300 text-sm">
              <div className="w-5 h-5 rounded-full bg-neon-blue/10 flex items-center justify-center">
                <Check className="w-3 h-3 text-neon-blue" />
              </div>
              Conteúdo Personalizado
            </li>
            <li className="flex items-center gap-3 text-slate-300 text-sm">
              <div className="w-5 h-5 rounded-full bg-neon-blue/10 flex items-center justify-center">
                <Check className="w-3 h-3 text-neon-blue" />
              </div>
              Acesso à Lumani 2.0
            </li>
          </ul>

          {user?.isSubscribed ? (
            <div className="space-y-4 relative z-10">
              <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-2xl flex items-center gap-3 text-green-400 text-sm font-medium">
                <ShieldCheck className="w-5 h-5" />
                Plano Pro Ativo
              </div>
              
              <div className="p-4 bg-slate-950/50 rounded-2xl border border-white/5 space-y-2">
                <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Detalhes do Plano</p>
                <div className="flex justify-between items-center">
                  <span className="text-white text-xs font-bold">Cobrança:</span>
                  <span className="text-slate-300 text-xs">Mensal (R$ 25,90)</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white text-xs font-bold">Status:</span>
                  <span className="text-neon-blue text-xs font-black uppercase tracking-widest">Renovação Automática</span>
                </div>
              </div>
              
              {!showCancelConfirm ? (
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  className="w-full py-4 bg-slate-900 hover:bg-red-500/10 text-slate-500 hover:text-red-400 text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 rounded-2xl border border-white/5"
                >
                  <XCircle className="w-4 h-4" />
                  Cancelar Assinatura e Parar Cobranças
                </button>
              ) : (
                <div className="p-6 bg-red-500/5 border border-red-500/20 rounded-3xl space-y-4">
                  <div className="text-center space-y-2">
                    <p className="text-white text-sm font-bold">Confirmar Cancelamento?</p>
                    <p className="text-slate-400 text-[10px] leading-relaxed">
                      Ao cancelar, sua assinatura será interrompida e as cobranças no cartão pararão imediatamente. Você perderá o acesso ilimitado à Lumani.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      onClick={handleCancelSubscription}
                      disabled={cancelling}
                      className="w-full py-4 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-xs font-black uppercase tracking-widest rounded-2xl transition-all shadow-lg shadow-red-500/20"
                    >
                      {cancelling ? "Processando..." : "Sim, Cancelar Agora"}
                    </button>
                    <button
                      onClick={() => setShowCancelConfirm(false)}
                      className="w-full py-3 text-slate-400 hover:text-white text-[10px] font-bold uppercase tracking-widest transition-colors"
                    >
                      Manter meu Plano Pro
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={handleSubscribe}
              disabled={loading}
              className="btn-slim w-full bg-electric-blue hover:bg-neon-blue disabled:opacity-50 text-white shadow-[0_8px_30px_rgba(0,102,255,0.3)] hover:shadow-[0_8px_40px_rgba(0,242,255,0.4)] relative z-10"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Zap fill="currentColor" className="w-4 h-4" />
                  ASSINAR AGORA
                </>
              )}
            </button>
          )}
          
          <p className="text-[10px] text-slate-500 text-center mt-4 uppercase tracking-widest font-bold opacity-60">
            Sem fidelidade • Cancele quando quiser
          </p>
        </div>

        <div className="mt-8 flex items-center gap-2 text-slate-500 text-xs text-center">
          <ShieldCheck className="w-4 h-4" />
          <span>Pagamento seguro via Mercado Pago</span>
        </div>
      </main>
    </div>
  );
}
