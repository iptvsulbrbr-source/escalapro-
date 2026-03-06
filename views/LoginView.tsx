
import React, { useState, useEffect } from 'react';
import { APP_NAME } from '../constants';
import { isUserBanned, updateGlobalUserRecord, getDeviceId, getLicense, getGlobalUsers } from '../services/storage';
import { GlobalUserRecord } from '../types';

interface LoginViewProps {
  onLogin: (name: string, isAdmin: boolean) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin }) => {
  const [inputName, setInputName] = useState('');
  const [password, setPassword] = useState('');
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [error, setError] = useState('');
  
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [allUsers, setAllUsers] = useState<GlobalUserRecord[]>([]);

  const ADMIN_EMAIL = 'mcn.coutinho@gmail.com';
  const ADMIN_PASS = 'Coutinho@89';

  useEffect(() => {
    setAllUsers(getGlobalUsers());
  }, []);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputName(val);
    
    if (val.trim() === ADMIN_EMAIL) {
      setIsAdminMode(true);
      setShowUserPassword(false);
    } else {
      setIsAdminMode(false);
      if (showUserPassword) {
        setShowUserPassword(false);
        setPassword('');
      }
    }
  };

  const handleEnterKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit(e as any);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!inputName.trim()) return;

    // ADMIN MODE
    if (isAdminMode) {
      if (password === ADMIN_PASS) {
        onLogin(ADMIN_EMAIL, true);
        updateGlobalUserRecord(ADMIN_EMAIL, {
           isAdmin: true,
           deviceId: getDeviceId()
        });
      } else {
        setError("Senha incorreta.");
      }
      return;
    }

    // USER MODE
    if (isUserBanned(inputName)) {
      setError("Esta conta foi suspensa. Entre em contato com o suporte.");
      return;
    }

    const existingUser = allUsers.find(u => u.username.toLowerCase() === inputName.trim().toLowerCase());
    
    if (existingUser && existingUser.password && !showUserPassword) {
      setShowUserPassword(true);
      return;
    }

    if (showUserPassword) {
      if (existingUser && password === existingUser.password) {
         performUserLogin();
      } else {
         setError("Senha incorreta.");
      }
    } else {
      performUserLogin();
    }
  };

  const performUserLogin = () => {
    updateGlobalUserRecord(inputName, {
        isAdmin: false,
        deviceId: getDeviceId(),
        currentLicense: getLicense()
    });
    onLogin(inputName, false);
  };

  return (
    <div className="min-h-screen w-full relative flex items-center justify-center overflow-hidden bg-[#0f172a]">
      
      {/* --- BACKGROUND ANIMADO --- */}
      
      {/* 1. Base Gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-900 via-blue-950 to-slate-900 z-0"></div>

      {/* 2. Moving Orbs (Luzes de Fundo) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
         <div className="absolute top-[-10%] left-[-10%] w-[600px] h-[600px] bg-blue-600/30 rounded-full mix-blend-screen blur-[100px] animate-orb-float-1"></div>
         <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-purple-600/30 rounded-full mix-blend-screen blur-[100px] animate-orb-float-2"></div>
         <div className="absolute top-[40%] left-[40%] w-[300px] h-[300px] bg-cyan-500/20 rounded-full mix-blend-screen blur-[80px] animate-pulse-slow"></div>
      </div>

      {/* 3. Floating 3D Icons (Com Profundidade) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0 perspective-1000">
         {/* Top Left - Calendar */}
         <i className="fa-solid fa-calendar-days text-white/5 absolute top-20 left-20 text-8xl animate-float-icon-1 blur-[2px]"></i>
         {/* Bottom Right - Clock */}
         <i className="fa-solid fa-clock text-white/5 absolute bottom-20 right-20 text-9xl animate-float-icon-2 blur-[1px]"></i>
         {/* Middle Right - User */}
         <i className="fa-solid fa-users-gear text-white/5 absolute top-1/3 right-1/4 text-6xl animate-float-icon-3 blur-[4px]"></i>
      </div>

      {/* 4. Grid Overlay Texture */}
      <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-5 z-0"></div>


      {/* --- LOGIN CARD --- */}
      <div className="relative z-10 w-full max-w-md p-6">
        
        {/* Card Container com Glassmorphism */}
        <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-8 border border-white/40 animate-slide-up relative overflow-hidden group">
          
          {/* Shine Effect on Hover */}
          <div className="absolute top-0 -left-[100%] w-full h-full bg-gradient-to-r from-transparent via-white/40 to-transparent group-hover:animate-shine transition-all duration-1000 pointer-events-none"></div>

          {/* Logo Section */}
          <div className="text-center mb-8 relative">
            <div className="relative inline-block">
               <div className="absolute inset-0 bg-blue-500 rounded-2xl blur-xl opacity-30 animate-pulse"></div>
               <div className="w-20 h-20 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg text-white relative z-10 transform transition-transform hover:scale-110 hover:rotate-3 duration-300">
                  <i className="fa-solid fa-layer-group text-4xl drop-shadow-md"></i>
               </div>
            </div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">{APP_NAME}</h1>
            <p className="text-slate-500 text-sm mt-1 font-medium tracking-wide">Gestão Inteligente de Escalas</p>
          </div>

          {/* Form Section */}
          <form className="space-y-5" onSubmit={handleSubmit}>
            
            {/* Input: Identificação */}
            <div className="group">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                {isAdminMode ? 'E-mail Administrativo' : 'Identificação do Usuário'}
              </label>
              <div className="relative transform transition-all duration-300 group-focus-within:scale-[1.02]">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 group-focus-within:bg-blue-100 group-focus-within:text-blue-600 transition-colors">
                     <i className="fa-regular fa-user"></i>
                  </div>
                </div>
                <input 
                  type="text" 
                  value={inputName}
                  onChange={handleNameChange}
                  onKeyDown={handleEnterKey}
                  placeholder={isAdminMode ? "admin@email.com" : "Digite seu nome..."}
                  disabled={showUserPassword}
                  className={`w-full pl-14 pr-4 py-3.5 rounded-xl border-2 outline-none transition-all duration-300 font-bold text-slate-700 placeholder-slate-300
                    ${showUserPassword 
                      ? 'bg-slate-50 border-slate-100 text-slate-400' 
                      : 'bg-white border-slate-100 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm'}
                  `}
                />
              </div>
            </div>

            {/* Input: Senha (Condicional) */}
            {(isAdminMode || showUserPassword) && (
               <div className="animate-fade-in-up group">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">
                     {isAdminMode ? 'Chave de Acesso' : `Senha de ${inputName}`}
                  </label>
                  <div className="relative transform transition-all duration-300 group-focus-within:scale-[1.02]">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                       <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 group-focus-within:bg-purple-100 group-focus-within:text-purple-600 transition-colors">
                          <i className="fa-solid fa-lock"></i>
                       </div>
                    </div>
                    <input 
                      type="password" 
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      onKeyDown={handleEnterKey}
                      autoFocus
                      placeholder="••••••••"
                      className={`w-full pl-14 pr-4 py-3.5 rounded-xl border-2 outline-none transition-all duration-300 font-bold text-slate-700
                        ${isAdminMode 
                          ? 'border-slate-100 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 shadow-sm bg-white' 
                          : 'border-slate-100 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 shadow-sm bg-white'}
                      `}
                    />
                    {!isAdminMode && showUserPassword && (
                      <button 
                        type="button"
                        onClick={() => { setShowUserPassword(false); setPassword(''); }}
                        className="absolute right-3 top-3.5 text-[10px] bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg text-slate-500 hover:text-slate-700 font-bold transition-all"
                      >
                        ALTERAR
                      </button>
                    )}
                  </div>
               </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="p-3 bg-red-50 text-red-600 text-xs rounded-lg flex items-center gap-3 animate-shake border border-red-100">
                 <i className="fa-solid fa-circle-exclamation text-lg"></i>
                 <span className="font-bold">{error}</span>
              </div>
            )}

            {/* Submit Button */}
            <button 
              type="submit"
              className={`w-full py-4 rounded-xl font-bold text-white shadow-xl transition-all duration-300 transform hover:-translate-y-1 hover:shadow-2xl active:translate-y-0 active:scale-95 flex items-center justify-center gap-3 mt-4 relative overflow-hidden
                ${isAdminMode 
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-purple-500/30' 
                  : 'bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 shadow-blue-500/30'}
              `}
            >
              <span className="relative z-10">{showUserPassword || isAdminMode ? 'Entrar no Sistema' : 'Continuar'}</span>
              <i className={`fa-solid relative z-10 ${showUserPassword || isAdminMode ? 'fa-arrow-right-to-bracket' : 'fa-arrow-right'}`}></i>
              
              {/* Button Shine Effect */}
              <div className="absolute inset-0 bg-white/20 skew-x-12 -translate-x-full group-hover:animate-shine"></div>
            </button>
          </form>
          
          <div className="mt-8 pt-6 border-t border-slate-100 text-center">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest opacity-60">
              © 2026 Escala Pro+ • Enterprise Solutions
            </p>
          </div>
        </div>
      </div>

      {/* --- CSS ANIMATIONS --- */}
      <style>{`
        @keyframes orb-float-1 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(50px, 50px) scale(1.1); }
          66% { transform: translate(-30px, 20px) scale(0.9); }
        }
        @keyframes orb-float-2 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(-50px, -30px) scale(1.2); }
          66% { transform: translate(20px, 40px) scale(0.8); }
        }
        @keyframes float-icon-1 {
          0%, 100% { transform: translateY(0) rotate(-10deg); }
          50% { transform: translateY(-20px) rotate(5deg); }
        }
        @keyframes float-icon-2 {
          0%, 100% { transform: translateY(0) rotate(10deg) scale(1); }
          50% { transform: translateY(-30px) rotate(-5deg) scale(1.1); }
        }
        @keyframes float-icon-3 {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-15px) rotate(-10deg); }
        }
        @keyframes slide-up {
          from { opacity: 0; transform: translateY(40px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse-slow {
          0%, 100% { opacity: 0.2; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(1.1); }
        }
        @keyframes shine {
          100% { left: 125%; }
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }

        .animate-orb-float-1 { animation: orb-float-1 15s ease-in-out infinite; }
        .animate-orb-float-2 { animation: orb-float-2 20s ease-in-out infinite; }
        .animate-float-icon-1 { animation: float-icon-1 8s ease-in-out infinite; }
        .animate-float-icon-2 { animation: float-icon-2 10s ease-in-out infinite; }
        .animate-float-icon-3 { animation: float-icon-3 12s ease-in-out infinite; }
        .animate-slide-up { animation: slide-up 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .animate-pulse-slow { animation: pulse-slow 6s ease-in-out infinite; }
        .group-hover\\:animate-shine { animation: shine 0.75s; }
        .animate-shake { animation: shake 0.3s ease-in-out; }
      `}</style>
    </div>
  );
};
