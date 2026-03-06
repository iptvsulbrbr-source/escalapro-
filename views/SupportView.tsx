
import React from 'react';

export const SupportView: React.FC = () => {
  const handleContact = () => {
    const phone = "5541988192359";
    const message = encodeURIComponent("Desejo suporte para o sistema Escala Pro+");
    window.open(`https://wa.me/${phone}?text=${message}`, '_blank');
  };

  return (
    <div className="flex flex-col h-full items-center justify-center p-4 md:p-6 animate-fade-in relative overflow-y-auto overflow-x-hidden">
      
      {/* Background Decorativo */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute top-10 left-10 w-64 h-64 bg-blue-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob"></div>
        <div className="absolute top-10 right-10 w-64 h-64 bg-purple-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob animation-delay-2000"></div>
        <div className="absolute -bottom-8 left-20 w-64 h-64 bg-indigo-200 rounded-full mix-blend-multiply filter blur-3xl opacity-30 animate-blob animation-delay-4000"></div>
      </div>

      <div className="relative z-10 max-w-lg w-full bg-white/80 backdrop-blur-md rounded-2xl shadow-2xl border border-white/50 p-5 md:p-8 text-center transition-all duration-500 hover:shadow-blue-200/50 hover:scale-[1.01] my-auto">
        
        {/* Ícone Animado (Reduzido ~20% no mobile) */}
        <div className="relative w-16 h-16 md:w-24 md:h-24 mx-auto mb-3 md:mb-6">
          <div className="absolute inset-0 bg-blue-100 rounded-full animate-ping opacity-25"></div>
          <div className="relative bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-full w-16 h-16 md:w-24 md:h-24 flex items-center justify-center shadow-lg transform transition-transform hover:rotate-12">
            <i className="fa-solid fa-headset text-2xl md:text-4xl text-white"></i>
          </div>
          <div className="absolute -top-1 -right-1 md:-top-2 md:-right-2 bg-green-500 w-4 h-4 md:w-6 md:h-6 rounded-full border-2 md:border-4 border-white flex items-center justify-center shadow-sm">
             <i className="fa-solid fa-check text-[6px] md:text-[10px] text-white"></i>
          </div>
        </div>

        <h2 className="text-xl md:text-3xl font-bold text-slate-800 mb-1 md:mb-2">Central de Suporte</h2>
        <p className="text-xs md:text-base text-slate-500 mb-4 md:mb-6 font-medium">Estamos aqui para ajudar você.</p>

        {/* Aviso Importante (Compacto no mobile) */}
        <div className="bg-amber-50 border-l-4 border-amber-400 p-2.5 md:p-4 rounded-r-lg text-left mb-5 md:mb-8 shadow-sm">
          <div className="flex items-start gap-2 md:gap-3">
            <i className="fa-solid fa-triangle-exclamation text-amber-500 mt-0.5 md:mt-1 text-xs md:text-base"></i>
            <div>
              <h4 className="text-[10px] md:text-sm font-bold text-amber-800 uppercase">Atenção</h4>
              <p className="text-[10px] md:text-sm text-amber-700 leading-relaxed mt-0.5 md:mt-1">
                Este canal é destinado <strong>exclusivamente para reportar erros técnicos</strong> ou falhas no sistema. Dúvidas operacionais devem ser tratadas com o seu gestor.
              </p>
            </div>
          </div>
        </div>

        {/* Botão WhatsApp (Mais fino no mobile) */}
        <button 
          onClick={handleContact}
          className="group w-full py-2.5 md:py-4 bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold rounded-xl shadow-lg hover:shadow-green-200 transition-all transform hover:-translate-y-1 flex items-center justify-center gap-2 md:gap-3 relative overflow-hidden"
        >
          {/* Shine effect */}
          <div className="absolute top-0 -left-[100%] w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent group-hover:animate-shine"></div>
          
          <i className="fa-brands fa-whatsapp text-lg md:text-2xl"></i>
          <span className="text-sm md:text-lg">Falar com Suporte Técnico</span>
        </button>

        <p className="text-[9px] md:text-xs text-slate-400 mt-3 md:mt-6">
          Horário de atendimento: Seg a Sex, 09h às 18h.
        </p>
      </div>

      <style>{`
        @keyframes blob {
          0% { transform: translate(0px, 0px) scale(1); }
          33% { transform: translate(30px, -50px) scale(1.1); }
          66% { transform: translate(-20px, 20px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        .animate-blob {
          animation: blob 7s infinite;
        }
        .animation-delay-2000 {
          animation-delay: 2s;
        }
        .animation-delay-4000 {
          animation-delay: 4s;
        }
        @keyframes shine {
          100% { left: 100%; }
        }
        .group-hover\\:animate-shine {
          animation: shine 1s;
        }
      `}</style>
    </div>
  );
};
