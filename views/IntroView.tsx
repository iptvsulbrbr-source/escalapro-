
import React, { useEffect, useState } from 'react';
import { APP_NAME } from '../constants';

interface IntroViewProps {
  onFinish: () => void;
}

export const IntroView: React.FC<IntroViewProps> = ({ onFinish }) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // Timer para a barra de progresso
    const timer = setInterval(() => {
      setProgress((old) => {
        if (old >= 100) {
          clearInterval(timer);
          return 100;
        }
        // Incremento não-linear para parecer carregamento real
        const diff = Math.random() * 10;
        return Math.min(old + diff, 100);
      });
    }, 200);

    // Timer final de 5 segundos
    const finishTimer = setTimeout(() => {
      onFinish();
    }, 5000);

    return () => {
      clearInterval(timer);
      clearTimeout(finishTimer);
    };
  }, [onFinish]);

  return (
    <div className="fixed inset-0 z-[9999] bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex flex-col items-center justify-center overflow-hidden text-white">
      
      {/* Background Elements (Floating Icons) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-10">
         <i className="fa-solid fa-calendar-days absolute top-10 left-10 text-6xl animate-float-slow"></i>
         <i className="fa-solid fa-clock absolute bottom-20 right-10 text-8xl animate-float-medium delay-1000"></i>
         <i className="fa-solid fa-users absolute top-1/3 right-20 text-5xl animate-float-fast delay-2000"></i>
         <i className="fa-solid fa-chart-pie absolute bottom-10 left-1/4 text-7xl animate-float-slow delay-500"></i>
         
         {/* Grid Pattern Overlay */}
         <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20"></div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex flex-col items-center animate-fade-in-up">
        
        {/* Logo Container */}
        <div className="relative mb-8">
           <div className="absolute inset-0 bg-blue-500 rounded-full blur-2xl opacity-40 animate-pulse"></div>
           <div className="w-24 h-24 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20 shadow-2xl relative z-10 transform transition-transform hover:scale-105 duration-500">
              <i className="fa-solid fa-layer-group text-5xl text-blue-400 drop-shadow-lg"></i>
           </div>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-2 text-transparent bg-clip-text bg-gradient-to-r from-blue-200 via-white to-blue-200 drop-shadow-sm">
          {APP_NAME}
        </h1>
        <p className="text-blue-200 text-sm md:text-base font-light tracking-widest uppercase mb-12 opacity-80">
          SISTEMA DE GESTÃO DE ESCALA DE TRABALHO
        </p>

        {/* Loading Bar */}
        <div className="w-64 md:w-80 bg-slate-800/50 rounded-full h-1.5 overflow-hidden border border-white/10 backdrop-blur-sm">
          <div 
            className="h-full bg-gradient-to-r from-blue-500 via-cyan-400 to-blue-600 rounded-full transition-all duration-300 ease-out shadow-[0_0_10px_rgba(59,130,246,0.5)]"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        
        <div className="mt-4 text-xs font-mono text-blue-300 opacity-70">
           Carregando módulos... {Math.round(progress)}%
        </div>

      </div>

      {/* Footer */}
      <div className="absolute bottom-6 text-[10px] text-slate-500 uppercase tracking-widest opacity-60">
        © 2026 • Soluções Empresariais • Criado por: MAICON COUTINHO
      </div>

      {/* Styles for Intro Animation */}
      <style>{`
        @keyframes float-slow {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-20px) rotate(5deg); }
        }
        @keyframes float-medium {
          0%, 100% { transform: translateY(0) scale(1); }
          50% { transform: translateY(-30px) scale(1.05); }
        }
        @keyframes float-fast {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-15px); }
        }
        @keyframes fade-in-up {
          from { opacity: 0; transform: translateY(30px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-float-slow { animation: float-slow 8s ease-in-out infinite; }
        .animate-float-medium { animation: float-medium 6s ease-in-out infinite; }
        .animate-float-fast { animation: float-fast 4s ease-in-out infinite; }
        .animate-fade-in-up { animation: fade-in-up 1s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>
    </div>
  );
};
