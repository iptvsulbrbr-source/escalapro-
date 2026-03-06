
import React, { useState, useEffect } from 'react';
import { validateLicenseKey, decodeLicenseKey } from '../services/securityService';
import { getLicense, saveLicense, isKeyAlreadyUsed, markKeyAsUsed, getUserSession } from '../services/storage';
import { LicenseData } from '../types';

export const LicenseView: React.FC = () => {
  const [inputKey, setInputKey] = useState('');
  const [status, setStatus] = useState<LicenseData>(getLicense());
  const [error, setError] = useState('');
  const [showCelebration, setShowCelebration] = useState(false);
  
  // Timer State
  const [timeLeftStr, setTimeLeftStr] = useState('');

  // 1. Check Expiration & Timer Effect
  useEffect(() => {
    // Função para calcular tempo e verificar validade
    const checkValidity = () => {
      const current = getLicense();
      
      // Verifica Anual ou Trial
      if (current.isActive && (current.type === 'ANNUAL' || current.type === 'TRIAL') && current.expirationDate) {
        const now = new Date();
        const exp = new Date(current.expirationDate);
        const diffMs = exp.getTime() - now.getTime();

        if (diffMs <= 0) {
          // EXPIRED! Revert to FREE
          const expiredLicense: LicenseData = {
            isActive: false,
            key: '',
            activationDate: '',
            type: 'FREE'
          };
          saveLicense(expiredLicense);
          setStatus(expiredLicense);
          alert("Seu plano venceu. O sistema voltou para a versão Free.");
          return;
        }

        // Format countdown
        const diffHours = diffMs / (1000 * 60 * 60);
        
        if (diffHours > 24) {
           const days = Math.ceil(diffHours / 24);
           setTimeLeftStr(`${days} dias restantes`);
        } else {
           // HH:MM:SS
           const h = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
           const m = Math.floor((diffMs / (1000 * 60)) % 60);
           const s = Math.floor((diffMs / 1000) % 60);
           setTimeLeftStr(`${h.toString().padStart(2,'0')}h:${m.toString().padStart(2,'0')}m:${s.toString().padStart(2,'0')}s`);
        }
      } else {
        setTimeLeftStr('');
      }
    };

    setStatus(getLicense());
    checkValidity(); // Initial check

    const timer = setInterval(checkValidity, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleActivate = () => {
    setError('');
    
    if (!inputKey.trim()) return;

    // 1. Validação de Formato e Tempo (30 min)
    const isValidFormatAndTime = validateLicenseKey(inputKey);

    if (!isValidFormatAndTime) {
      setError("Chave inválida ou expirada (prazo de 30min excedido).");
      return;
    }

    // 2. Validação de Uso Único (Global)
    if (isKeyAlreadyUsed(inputKey)) {
      setError("Esta chave já foi utilizada e não pode ser ativada novamente.");
      return;
    }

    // 3. Decodificar Tipo (Anual ou Lifetime ou Trial)
    const keyData = decodeLicenseKey(inputKey);
    if (!keyData) {
       setError("Erro ao ler dados da chave.");
       return;
    }

    // Calcular expiração
    let expiration: string | undefined = undefined;
    const now = new Date();
    
    if (keyData.type === 'ANNUAL') {
       const d = new Date(now);
       d.setDate(d.getDate() + 365); // +365 Dias (Anual)
       expiration = d.toISOString();
    } else if (keyData.type === 'TRIAL') {
       const d = new Date(now);
       d.setDate(d.getDate() + 1); // +1 Dia (Trial)
       expiration = d.toISOString();
    }

    // Se passou, ativa:
    const newLicense: LicenseData = {
      isActive: true,
      key: inputKey,
      activationDate: now.toISOString(),
      type: keyData.type,
      expirationDate: expiration
    };
    
    // 4. Salva a licença no perfil do usuário
    saveLicense(newLicense);

    // 5. Marca a chave como usada GLOBALMENTE (com o nome de quem usou)
    const session = getUserSession();
    markKeyAsUsed(inputKey, session?.name || 'Unknown User');
    
    // 6. Inicia a Animação de Celebração
    setShowCelebration(true);

    // 7. Aguarda 5 segundos antes de mostrar a tela final
    setTimeout(() => {
      setShowCelebration(false);
      setStatus(newLicense);
    }, 5000);
  };

  const handleBuy = (plan: 'ANNUAL' | 'LIFETIME') => {
    const text = plan === 'LIFETIME' 
      ? "Olá! Gostaria de comprar uma licença Vitalícia do Escala Pro+ por R$ 29,99."
      : "Olá! Gostaria de comprar uma licença Anual do Escala Pro+ por R$ 9,90.";
      
    const url = `https://wa.me/5541988192359?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  // --- TELA DE CELEBRAÇÃO (5 SEGUNDOS) ---
  if (showCelebration) {
    // Configura o texto baseado no tipo de licença recém ativada (armazenada temporariamente ou via state)
    // Como o status ainda não atualizou visualmente no render principal, usamos a lógica abaixo
    // Mas o status foi salvo no localStorage. O state local atualiza depois de 5s? Não, o state local não foi atualizado no handleActivate
    // CORREÇÃO: Vamos atualizar o status ANTES de mostrar a celebração no handleActivate? Não, lá está "setTimeout(() => setStatus...".
    // Vamos pegar o tipo da chave que acabou de ser ativada decodificando o inputKey novamente ou passando via state auxiliar seria complexo.
    // Melhor: No handleActivate, já sabemos o tipo. Vamos confiar que o usuário acabou de ativar o que está no input.
    // Mas para simplificar, vou ler o inputKey novamente.
    
    const keyData = decodeLicenseKey(inputKey);
    const type = keyData?.type || 'LIFETIME';

    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-indigo-900 to-purple-900 text-white animate-fade-in p-6 text-center">
         <div className="w-32 h-32 bg-white/10 rounded-full flex items-center justify-center mb-8 animate-bounce backdrop-blur-sm shadow-2xl border border-white/20">
            <i className="fa-solid fa-crown text-6xl text-yellow-400"></i>
         </div>
         
         <h1 className="text-3xl md:text-4xl font-bold mb-6 text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 to-yellow-500 drop-shadow-sm">
           Parabéns!
         </h1>
         
         {/* MENSAGEM CUSTOMIZADA POR PLANO */}
         {type === 'ANNUAL' ? (
            <p className="text-lg md:text-xl text-indigo-100 max-w-2xl leading-relaxed font-medium">
              Você ativou o plano <span className="text-yellow-300 font-bold">Anual</span> do sistema <span className="font-bold">Escala Pro+</span>.
              <br/>
              Aproveite de todos os benefícios e recursos ilimitados durante <span className="font-bold text-white">365 dias</span>!
            </p>
         ) : type === 'TRIAL' ? (
            <p className="text-lg md:text-xl text-indigo-100 max-w-2xl leading-relaxed font-medium">
              Você ativou o plano de <span className="text-yellow-300 font-bold">Teste</span> do sistema <span className="font-bold">Escala Pro+</span>.
              <br/>
              Aproveite todos os recursos ilimitados por <span className="font-bold text-white">24 horas</span>.
            </p>
         ) : (
            <p className="text-lg md:text-xl text-indigo-100 max-w-2xl leading-relaxed font-medium">
              Você ativou o plano <span className="text-yellow-300 font-bold">Premium Vitalício</span> do sistema <span className="font-bold">Escala Pro+</span>.
              <br/>
              Aproveite de todos os benefícios e recursos ilimitados para sempre!
            </p>
         )}

         <div className="mt-12 flex items-center gap-2 text-sm text-indigo-300">
            <i className="fa-solid fa-spinner fa-spin"></i>
            <span>Preparando seu ambiente...</span>
         </div>
      </div>
    );
  }

  // --- TELA PADRÃO (LICENÇA) ---
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-fade-in">
       
       {/* Header */}
       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
             <h2 className="text-2xl font-bold text-slate-800">Licença e Ativação</h2>
             <p className="text-slate-500 text-sm">Gerencie seu plano de uso.</p>
          </div>
          
          {status.isActive && (
            <div className={`px-4 py-2 rounded-lg font-bold text-sm shadow-sm flex items-center gap-2 border 
               ${status.type === 'LIFETIME' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 
                 status.type === 'TRIAL' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                 'bg-blue-50 text-blue-700 border-blue-200'}
            `}>
               <i className="fa-solid fa-check-circle"></i>
               {status.type === 'LIFETIME' ? 'PREMIUM VITALÍCIO' : status.type === 'TRIAL' ? 'MODO TESTE (1 DIA)' : 'PREMIUM ANUAL'}
            </div>
          )}
          
          {!status.isActive && (
            <div className="px-4 py-2 rounded-lg font-bold text-sm shadow-sm flex items-center gap-2 bg-slate-100 text-slate-600 border border-slate-200">
               <i className="fa-solid fa-lock"></i>
               VERSÃO FREE (LIMITADA)
            </div>
          )}
       </div>

       {/* ACTIVE PLAN INFO (IF ANNUAL OR TRIAL) */}
       {status.isActive && (status.type === 'ANNUAL' || status.type === 'TRIAL') && (
          <div className={`rounded-xl p-6 text-white shadow-lg flex flex-col md:flex-row items-center justify-between gap-4 animate-fade-in
             ${status.type === 'TRIAL' ? 'bg-gradient-to-r from-amber-500 to-orange-600' : 'bg-gradient-to-r from-blue-600 to-indigo-700'}
          `}>
             <div>
                <h3 className="font-bold text-lg flex items-center gap-2">
                   <i className="fa-regular fa-clock"></i> Tempo Restante
                </h3>
                <p className="text-white text-sm opacity-90">
                   {status.type === 'TRIAL' ? 'Período de teste.' : 'Seu plano anual.'}
                </p>
             </div>
             <div className="text-3xl font-mono font-bold bg-white/20 px-6 py-2 rounded-lg shadow-inner">
                {timeLeftStr || 'Calculando...'}
             </div>
             <button 
               onClick={() => handleBuy('LIFETIME')}
               className="bg-white text-slate-900 hover:bg-slate-100 font-bold px-6 py-2 rounded-lg shadow-md transition-colors"
             >
                Fazer Upgrade Vitalício
             </button>
          </div>
       )}

       <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-2">
          
          {/* PLANO ANUAL (ANTIGO MENSAL) */}
          <div className={`rounded-2xl p-6 relative overflow-hidden transition-all border-2 flex flex-col
             ${status.type === 'ANNUAL' ? 'border-blue-500 bg-blue-50' : 'border-slate-100 bg-white hover:border-blue-300 shadow-sm'}
          `}>
             <div className="mb-4">
                <h3 className="text-xl font-bold text-slate-800">Anual</h3>
                <p className="text-slate-500 text-sm">Melhor custo-benefício anual.</p>
             </div>
             <div className="flex items-end gap-1 mb-6">
                <span className="text-sm opacity-60 pb-2">R$</span>
                <span className="text-4xl font-bold text-blue-600">9,90</span>
                <span className="text-sm opacity-60 pb-2">/ ano</span>
             </div>
             <ul className="space-y-3 mb-8 text-sm text-slate-600 flex-1">
                <li className="flex gap-2"><i className="fa-solid fa-check text-green-500"></i> Acesso total por 365 dias</li>
                <li className="flex gap-2"><i className="fa-solid fa-check text-green-500"></i> AI Copilot incluído</li>
                <li className="flex gap-2"><i className="fa-solid fa-check text-green-500"></i> Backups ilimitados</li>
                <li className="flex gap-2"><i className="fa-solid fa-check text-green-500"></i> Suporte prioritário</li>
             </ul>
             <button 
               onClick={() => handleBuy('ANNUAL')}
               disabled={status.isActive}
               className={`w-full py-3 rounded-lg font-bold transition-all
                 ${status.isActive 
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                    : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md'}
               `}
             >
               {status.type === 'ANNUAL' ? 'Plano Atual' : 'Assinar Anual'}
             </button>
          </div>

          {/* PLANO VITALÍCIO */}
          <div className={`rounded-2xl p-6 relative overflow-hidden transition-all border-2 flex flex-col transform lg:-translate-y-4 shadow-xl
             ${status.type === 'LIFETIME' ? 'border-purple-500 bg-purple-50' : 'border-purple-100 bg-gradient-to-br from-indigo-50 to-white hover:border-purple-300'}
          `}>
             {/* Badge */}
             <div className="absolute top-0 right-0 bg-yellow-400 text-yellow-900 text-xs font-bold px-3 py-1 rounded-bl-lg shadow-sm">
                MELHOR ESCOLHA
             </div>

             <div className="mb-4">
                <h3 className="text-xl font-bold text-indigo-900">Vitalício <span className="text-purple-600">Premium</span></h3>
                <p className="text-indigo-700/60 text-sm">Pague uma vez, use para sempre.</p>
             </div>
             <div className="flex items-end gap-1 mb-6">
                <span className="text-sm opacity-60 pb-2">R$</span>
                <span className="text-5xl font-bold text-purple-700">29,99</span>
                <span className="text-sm opacity-60 pb-2">/ Único</span>
             </div>
             <ul className="space-y-3 mb-8 text-sm text-slate-700 flex-1 font-medium">
                <li className="flex gap-2"><i className="fa-solid fa-check text-purple-500"></i> Licença Eterna (Lifetime)</li>
                <li className="flex gap-2"><i className="fa-solid fa-check text-purple-500"></i> Sem mensalidades</li>
                <li className="flex gap-2"><i className="fa-solid fa-check text-purple-500"></i> Todos recursos desbloqueados</li>
                <li className="flex gap-2"><i className="fa-solid fa-check text-purple-500"></i> Backups ilimitados</li>
             </ul>
             <button 
               onClick={() => handleBuy('LIFETIME')}
               disabled={status.type === 'LIFETIME'}
               className={`w-full py-3 rounded-lg font-bold transition-all
                 ${status.type === 'LIFETIME'
                    ? 'bg-green-100 text-green-700 border border-green-200 cursor-default' 
                    : 'bg-purple-600 text-white hover:bg-purple-700 shadow-lg hover:shadow-purple-500/30'}
               `}
             >
               {status.type === 'LIFETIME' ? 'Você é Premium!' : 'Comprar Vitalício'}
             </button>
          </div>

          {/* ÁREA DE ATIVAÇÃO */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col">
             {!status.isActive && (
               <>
                 <h4 className="font-bold text-slate-800 mb-2">Já tem uma chave?</h4>
                 <p className="text-sm text-slate-500 mb-6">
                   Insira sua chave recebida no WhatsApp. Lembre-se do prazo de ativação de 30min.
                 </p>
               </>
             )}

             {status.isActive ? (
               <div className="flex-1 flex flex-col items-center justify-center bg-green-50 border border-green-100 rounded-xl p-4 text-center">
                  <i className="fa-solid fa-trophy text-green-500 text-3xl mb-2"></i>
                  <h3 className="text-green-800 font-bold text-sm">Produto Ativado!</h3>
                  <p className="text-green-600 text-xs mt-1">
                    {new Date(status.activationDate).toLocaleDateString('pt-BR')}
                  </p>
                  {(status.type === 'ANNUAL' || status.type === 'TRIAL') && (
                     <p className={`text-[10px] font-bold mt-2 px-2 py-1 rounded 
                        ${status.type === 'TRIAL' ? 'text-amber-600 bg-amber-50' : 'text-blue-600 bg-blue-50'}
                     `}>
                       Expira em {status.type === 'TRIAL' ? '1 dia' : '365 dias'}
                     </p>
                  )}
               </div>
             ) : (
               <div className="space-y-4 mt-auto">
                  <input 
                    type="text" 
                    value={inputKey}
                    onChange={e => setInputKey(e.target.value)}
                    placeholder="Cole a chave aqui..."
                    className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono text-sm text-slate-600 placeholder-slate-400"
                  />
                  
                  {error && (
                    <div className="p-3 bg-red-50 text-red-600 rounded-lg text-xs flex items-center gap-2 border border-red-100">
                      <i className="fa-solid fa-circle-xmark"></i> {error}
                    </div>
                  )}

                  <button 
                    onClick={handleActivate}
                    className="w-full py-3 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-bold transition-colors shadow-md active:scale-95"
                  >
                    Ativar Chave
                  </button>
               </div>
             )}
          </div>

       </div>
    </div>
  );
};
