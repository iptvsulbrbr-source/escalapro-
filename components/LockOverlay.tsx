
import React from 'react';

interface LockOverlayProps {
  isPro: boolean;
  children: React.ReactNode;
  message?: string;
  blurAmount?: string;
  compact?: boolean; // Novo: Modo apenas ícone pequeno
}

export const LockOverlay: React.FC<LockOverlayProps> = ({ 
  isPro, 
  children, 
  message = "Recurso Premium",
  blurAmount = "blur-[0px]", // Reduzi o blur padrão para quase zero para legibilidade
  compact = false
}) => {
  if (isPro) {
    return <>{children}</>;
  }

  return (
    <div className="relative w-full group overflow-hidden rounded-xl">
      {/* 
         Content blurred/disabled 
         ALTERADO: Aumentei a opacidade para 0.75 (era 0.60) e removi o grayscale.
         Isso permite ver o conteúdo original (transparente) enquanto bloqueia a interação.
      */}
      <div className={`w-full transition-all duration-300 pointer-events-none select-none ${blurAmount} opacity-75`}>
        {children}
      </div>

      {/* Lock Overlay - Absolute positioning */}
      <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-transparent transition-colors cursor-not-allowed">
        
        {/* Container Centralizado */}
        <div className={`flex flex-col items-center justify-center transform ${compact ? '' : '-translate-y-2'}`}>
          
          {/* Círculo do cadeado */}
          <div className={`
            bg-white shadow-md mb-1 text-amber-500 border border-amber-100 group-hover:scale-110 transition-transform flex items-center justify-center
            ${compact ? 'w-6 h-6 rounded-md' : 'p-2.5 rounded-full mb-2'}
          `}>
            <i className={`fa-solid fa-lock ${compact ? 'text-[10px]' : 'text-sm'}`}></i>
          </div>
          
          {/* Mensagem (Oculta se compact for true) */}
          {!compact && (
            <div className="bg-white/80 backdrop-blur-sm text-slate-600 text-[10px] font-bold px-3 py-1.5 rounded-full shadow-sm border border-slate-200 whitespace-nowrap">
              {message}
            </div>
          )}
          
        </div>
      </div>
    </div>
  );
};
