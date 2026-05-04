import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { collection, getDocs, doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../services/firebase";
import { 
  ArrowLeft, 
  Users, 
  RefreshCw, 
  Mail, 
  Activity, 
  Clock, 
  CreditCard, 
  Save,
  Copy,
  CheckCircle2
} from "lucide-react";
import { handleFirestoreError, OperationType } from "../services/firebase";

export default function Admin() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"users" | "payment">("users");
  const [mpConfig, setMpConfig] = useState({
    publicKey: "",
    accessToken: "",
    isActive: false,
    publicAppUrl: ""
  });
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    const path = "users";
    try {
      const snap = await getDocs(collection(db, path));
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setUsers(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setLoading(false);
    }
  };

  const fetchConfig = async () => {
    const path = "configs/payment";
    try {
      const configDoc = await getDoc(doc(db, "configs", "payment"));
      if (configDoc.exists()) {
        setMpConfig(configDoc.data() as any);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  };

  const saveConfig = async () => {
    setSaveStatus("Salvando...");
    const path = "configs/payment";
    try {
      await setDoc(doc(db, "configs", "payment"), mpConfig);
      setSaveStatus("Configuração salva!");
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
      setSaveStatus("Erro ao salvar.");
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchConfig();
  }, []);

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col p-6 bg-slate-950 font-sans">
      <header className="flex flex-col mb-8">
        <div className="flex items-center gap-4 mb-6">
          <button 
            onClick={() => navigate("/")}
            className="p-2 rounded-full bg-slate-900 text-slate-400 hover:text-white transition-colors border border-white/5 shadow-lg shadow-black/20"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="flex-1 flex justify-between items-center">
            <h1 className="text-xl font-extrabold text-white tracking-tight">
              Painel Admin
            </h1>
            <button 
              onClick={fetchUsers}
              className="p-2 text-blue-400 hover:rotate-180 transition-all duration-500 bg-blue-500/5 rounded-xl border border-blue-500/10"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex gap-2 p-1 bg-slate-900 rounded-xl">
          <button 
            onClick={() => setActiveTab("users")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === "users" ? "bg-slate-800 text-white shadow-lg" : "text-slate-500 hover:text-slate-300"}`}
          >
            <Users className="w-4 h-4" />
            Usuários
          </button>
          <button 
            onClick={() => setActiveTab("payment")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${activeTab === "payment" ? "bg-slate-800 text-white shadow-lg" : "text-slate-500 hover:text-slate-300"}`}
          >
            <CreditCard className="w-4 h-4" />
            Pagamentos
          </button>
        </div>
      </header>

      <main className="flex-1 space-y-4 overflow-y-auto">
        {activeTab === "users" ? (
          <>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="bg-slate-900/40 p-4 rounded-2xl border border-white/5 shadow-lg">
                <span className="text-slate-500 text-[10px] uppercase font-black tracking-widest">Alunos Ativos</span>
                <span className="block text-2xl font-bold text-white tracking-tighter">{users.length}</span>
              </div>
              <div className="bg-slate-900/40 p-4 rounded-2xl border border-white/5 shadow-lg">
                <span className="text-slate-500 text-[10px] uppercase font-black tracking-widest">Assinantes</span>
                <span className="block text-2xl font-bold text-neon-blue tracking-tighter">
                  {users.filter(u => u.isSubscribed).length}
                </span>
              </div>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <RefreshCw className="w-10 h-10 text-neon-blue animate-spin" />
                <p className="text-slate-500 text-sm font-medium uppercase tracking-[0.2em]">Carregando...</p>
              </div>
            ) : (
              <div className="space-y-3 pb-8">
                {users.map(u => (
                  <div 
                    key={u.id}
                    className="bg-slate-900/30 border border-white/5 p-4 rounded-2xl hover:border-neon-blue/30 transition-all shadow-md group"
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex flex-col">
                        <span className="text-white font-bold tracking-tight text-base">{u.name}</span>
                        <span className="text-slate-500 text-[10px] font-medium flex items-center gap-1.5 uppercase tracking-wider">
                          <Mail className="w-3 h-3 text-neon-blue/50" />
                          {u.email}
                        </span>
                      </div>
                      {u.isSubscribed ? (
                        <span className="px-2 py-0.5 bg-neon-blue/10 text-neon-blue text-[9px] rounded-full border border-neon-blue/20 font-black tracking-tighter">PRO</span>
                      ) : (
                        <span className="px-2 py-0.5 bg-slate-800 text-slate-500 text-[9px] rounded-full border border-slate-700 font-black tracking-tighter uppercase">Trial</span>
                      )}
                    </div>
                    <div className="flex gap-6 mt-3 pt-3 border-t border-white/5">
                      <div className="flex items-center gap-2">
                        <Activity className="w-3.5 h-3.5 text-green-500/80" />
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-tighter leading-none">Progresso</span>
                          <span className="text-sm font-bold text-slate-300 tabular-nums">{u.progress}%</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-neon-blue/80" />
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-tighter leading-none">Tipo</span>
                          <span className="text-sm font-bold text-slate-300 tabular-nums">{u.isSubscribed ? "Premium" : "Trial"}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-6 pb-8">
            <div className="bg-slate-900/40 p-6 rounded-3xl border border-white/5 space-y-6">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-blue-500/10 rounded-lg">
                  <CreditCard className="w-5 h-5 text-blue-500" />
                </div>
                <h2 className="text-lg font-bold text-white">Integração Mercado Pago</h2>
              </div>

              <div className="space-y-4">
                <div className="bg-slate-950/80 p-4 rounded-2xl border border-blue-500/10 mb-4 ring-1 ring-blue-500/20 shadow-[0_0_20px_rgba(59,130,246,0.05)]">
                  <label className="text-[10px] uppercase font-black text-blue-400 tracking-widest px-1 block mb-2">Código de Integração (Webhook URL)</label>
                  <p className="text-[9px] text-slate-400 mb-3 px-1">Este é o código que você deve copiar e colar no campo "URL de Notificação" dentro do painel do Mercado Pago:</p>
                  <div className="flex items-center gap-2 bg-slate-900/50 p-3 rounded-xl border border-white/5 font-mono text-[10px] text-blue-300 break-all relative group">
                    {window.location.origin}/api/payment/webhook
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/api/payment/webhook`);
                        setSaveStatus("Código Copiado!");
                        setTimeout(() => setSaveStatus(null), 2000);
                      }}
                      className="ml-auto p-2 bg-blue-500/10 hover:bg-blue-500/20 rounded-lg transition-all text-blue-400 border border-blue-500/20"
                      title="Copiar Código"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950/80 p-4 rounded-2xl border border-blue-500/10 mb-4 ring-1 ring-blue-500/20 shadow-[0_0_20px_rgba(59,130,246,0.05)]">
                  <label className="text-[10px] uppercase font-black text-green-400 tracking-widest px-1 block mb-2">Link do Aplicativo (PWA / Webview)</label>
                  <p className="text-[9px] text-slate-400 mb-3 px-1">Insira abaixo o link público do seu app (ex: o link de compartilhamento do AI Studio). Este link será usado para os usuários compartilharem e instalarem o app.</p>
                  <input 
                    type="text"
                    value={mpConfig.publicAppUrl}
                    onChange={(e) => setMpConfig({...mpConfig, publicAppUrl: e.target.value})}
                    placeholder={window.location.origin}
                    className="w-full bg-slate-900/50 border border-white/10 rounded-xl px-4 py-3 text-xs text-green-300 font-mono mb-3 focus:outline-none focus:border-green-500/50"
                  />
                  <div className="flex items-center gap-2 bg-slate-900/50 p-3 rounded-xl border border-white/5 font-mono text-[10px] text-green-300 break-all relative group">
                    {mpConfig.publicAppUrl || window.location.origin}
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(mpConfig.publicAppUrl || window.location.origin);
                        setSaveStatus("Link Copiado!");
                        setTimeout(() => setSaveStatus(null), 2000);
                      }}
                      className="ml-auto p-2 bg-green-500/10 hover:bg-green-500/20 rounded-lg transition-all text-green-400 border border-green-500/20"
                      title="Copiar Link"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-black text-slate-500 tracking-widest px-1">Chave Pública (Public Key)</label>
                  <input 
                    type="text"
                    value={mpConfig.publicKey}
                    onChange={(e) => setMpConfig({...mpConfig, publicKey: e.target.value})}
                    placeholder="APP_USR-..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-black text-slate-500 tracking-widest px-1">Token de Acesso (Access Token)</label>
                  <input 
                    type="password"
                    value={mpConfig.accessToken}
                    onChange={(e) => setMpConfig({...mpConfig, accessToken: e.target.value})}
                    placeholder="APP_USR-..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:border-blue-500 focus:outline-none transition-all"
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-950/50 rounded-2xl border border-slate-800">
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-white">Modo Produção</span>
                    <span className="text-[10px] text-slate-500">Habilitar pagamentos reais</span>
                  </div>
                  <button 
                    onClick={() => setMpConfig({...mpConfig, isActive: !mpConfig.isActive})}
                    className={`w-12 h-6 rounded-full transition-all relative ${mpConfig.isActive ? "bg-blue-500" : "bg-slate-800"}`}
                  >
                    <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${mpConfig.isActive ? "left-7" : "left-1"}`} />
                  </button>
                </div>
              </div>

              <button 
                onClick={saveConfig}
                className="w-full py-4 bg-blue-500 hover:bg-blue-400 text-white rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/20"
              >
                <Save className="w-5 h-5" />
                Salvar Configurações
              </button>

              {saveStatus && (
                <div className={`flex items-center justify-center gap-2 text-xs font-bold ${saveStatus.includes("Erro") ? "text-red-400" : "text-green-400"}`}>
                  <CheckCircle2 className="w-4 h-4" />
                  {saveStatus}
                </div>
              )}
            </div>

            <div className="bg-slate-900/20 p-4 rounded-2xl border border-dashed border-slate-800">
              <h3 className="text-[10px] uppercase font-black text-slate-500 tracking-widest mb-2">Instruções</h3>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                As credenciais do Mercado Pago podem ser obtidas no painel de desenvolvedores. 
                Certifique-se de usar o modo Sandbox para testes e Produção para vendar reais.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
