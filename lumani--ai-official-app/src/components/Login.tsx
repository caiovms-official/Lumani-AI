import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { motion } from "motion/react";
import { LogIn, UserPlus, Eye, EyeOff, Mic, ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setIsLoading(true);
    try {
      if (isRegister) {
        await register(name, email, password);
        setSuccess("Conta criada com sucesso! Faça seu login.");
        setIsRegister(false);
        setPassword(""); // Clear password after register
      } else {
        await login(email, password);
        navigate("/");
      }
    } catch (err: any) {
      setError(err.message || "Ocorreu um erro. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-radial-at-t from-blue-900/20 via-slate-950 to-slate-950">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-24 h-24 mb-4 relative">
            {/* Programmatic Logo replacement for the image */}
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 rounded-full blur-xl" />
            <div className="relative z-10 flex flex-col items-center">
              <div className="bg-slate-900 border border-white/10 p-4 rounded-3xl shadow-2xl relative group">
                <Mic className="w-10 h-10 text-neon-blue group-hover:scale-110 transition-transform" />
              </div>
            </div>
          </div>
          <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-neon-blue to-electric-blue tracking-tight">
            Lumani AI
          </h1>
          <p className="text-slate-400 mt-2 text-sm uppercase tracking-[0.2em] font-black opacity-60">Professional English</p>
        </div>

        <div className="bg-slate-900/40 backdrop-blur-2xl border border-white/5 p-6 sm:p-8 rounded-3xl shadow-2xl relative overflow-hidden group">
          {isRegister && (
            <button 
              onClick={() => setIsRegister(false)}
              className="absolute top-4 left-4 p-2 rounded-full bg-slate-950/50 text-slate-400 hover:text-white transition-colors border border-white/5 z-20"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="absolute inset-0 bg-gradient-to-br from-neon-blue/5 via-transparent to-electric-blue/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
          
          <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
            {isRegister && (
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5 ml-1">Nome</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 py-3 focus:outline-none focus:ring-1 focus:ring-neon-blue/50 focus:border-neon-blue/50 transition-all text-sm h-12"
                  placeholder="Seu nome"
                />
              </div>
            )}
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5 ml-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 py-3 focus:outline-none focus:ring-1 focus:ring-neon-blue/50 focus:border-neon-blue/50 transition-all text-sm h-12"
                placeholder="email@exemplo.com"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5 ml-1">Senha</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-2xl px-4 py-3 focus:outline-none focus:ring-1 focus:ring-neon-blue/50 focus:border-neon-blue/50 transition-all text-sm pr-12 h-12"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-neon-blue transition-colors outline-none h-full px-2"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && <p className="text-red-400 text-[11px] text-center font-medium bg-red-400/10 py-2 rounded-lg">{error}</p>}
            {success && <p className="text-emerald-400 text-[11px] text-center font-medium bg-emerald-400/10 py-2 rounded-lg">{success}</p>}

            <button
              type="submit"
              disabled={isLoading}
              className="btn-slim w-full h-12 bg-electric-blue hover:bg-neon-blue text-white shadow-[0_8px_20px_rgba(0,102,255,0.3)] hover:shadow-[0_8px_30px_rgba(0,242,255,0.3)] mt-2 disabled:opacity-50 disabled:cursor-not-allowed font-bold"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <div className="flex items-center justify-center gap-2">
                  {isRegister ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                  {isRegister ? "Criar Conta" : "Entrar"}
                </div>
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={() => setIsRegister(!isRegister)}
              className="text-blue-400 hover:text-blue-300 text-sm font-medium transition-colors"
            >
              {isRegister ? "Já tem uma conta? Entre" : "Não tem conta? Registre-se"}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
