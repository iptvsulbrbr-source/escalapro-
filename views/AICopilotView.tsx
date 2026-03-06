
import React, { useState, useEffect, useRef } from 'react';
import { sendMessageToCopilot, resetCopilotSession, aiClient } from '../services/geminiService';
import { ChatMessage } from '../types';
import { getLicense } from '../services/storage';
import { LockOverlay } from '../components/LockOverlay';

export const AICopilotView: React.FC = () => {
  const isPro = getLicense().isActive;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Olá! Sou seu assistente de escala inteligente. Analisei sua grade atual e estou pronto para ajudar.\n\nVocê pode perguntar coisas como:\n- *Quem está de folga hoje?*\n- *Temos cobertura completa no domingo?*\n- *Quem pode substituir o João amanhã?*',
      timestamp: new Date()
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Atualiza o contexto ao entrar na view para pegar dados frescos
  useEffect(() => {
    resetCopilotSession();
  }, []);

  const handleSend = async (textOverride?: string) => {
    const textToSend = textOverride || input;
    if (!textToSend.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: textToSend,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      if (!aiClient) throw new Error("API Key não configurada.");
      
      const responseText = await sendMessageToCopilot(userMsg.text);
      
      const modelMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'model',
        text: responseText,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, modelMsg]);

    } catch (error) {
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'model',
        text: '⚠️ Ocorreu um erro ao conectar com a IA. Verifique sua chave de API.',
        timestamp: new Date(),
        isError: true
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleMicClick = () => {
    if (isListening) return; // Already listening
    
    // Check browser support
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Seu navegador não suporta reconhecimento de voz.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      // Auto send after brief pause to show user what was heard
      setTimeout(() => handleSend(transcript), 800);
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      setIsListening(false);
    };

    recognition.start();
  };

  const suggestions = [
    "Quem folga hoje?",
    "Resumo da escala de amanhã",
    "Sugira um substituto para a Maria domingo",
    "Existem conflitos na próxima semana?"
  ];

  return (
    <div className="flex flex-col h-full bg-slate-50 relative animate-fade-in">
      
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-sm z-10">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <i className="fa-solid fa-wand-magic-sparkles text-purple-600"></i>
            AI Copilot
          </h2>
          <p className="text-sm text-slate-500">Seu especialista em WFM, powered by Gemini.</p>
        </div>
        <div className="flex items-center gap-2">
           <button 
             onClick={() => {
               if(confirm("Limpar histórico e recarregar dados da escala?")) {
                 resetCopilotSession();
                 setMessages([{id: 'new', role: 'model', text: 'Histórico limpo. Dados da escala recarregados. Como posso ajudar?', timestamp: new Date()}]);
               }
             }}
             className="text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-slate-100 transition-colors"
             title="Resetar Chat"
           >
             <i className="fa-solid fa-arrows-rotate"></i>
           </button>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`
              max-w-[85%] md:max-w-[70%] rounded-2xl p-4 shadow-sm relative
              ${msg.role === 'user' 
                ? 'bg-blue-600 text-white rounded-tr-none' 
                : 'bg-white border border-slate-200 text-slate-700 rounded-tl-none'}
              ${msg.isError ? 'bg-red-50 border-red-200 text-red-600' : ''}
            `}>
               {/* Avatar Icon */}
               <div className={`absolute -top-3 ${msg.role === 'user' ? '-right-2' : '-left-2'} w-6 h-6 rounded-full flex items-center justify-center border border-white shadow-sm ${msg.role === 'user' ? 'bg-blue-800' : 'bg-purple-100 text-purple-600'}`}>
                 <i className={`fa-solid ${msg.role === 'user' ? 'fa-user' : 'fa-robot'} text-[10px]`}></i>
               </div>

               {/* Message Content with simple Markdown parsing */}
               <div className="text-sm leading-relaxed whitespace-pre-wrap">
                 {msg.text.split('\n').map((line, i) => (
                   <React.Fragment key={i}>
                     {line}
                     <br />
                   </React.Fragment>
                 ))}
               </div>
               
               <div className={`text-[10px] mt-2 text-right opacity-70 ${msg.role === 'user' ? 'text-blue-100' : 'text-slate-400'}`}>
                 {msg.timestamp.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
               </div>
            </div>
          </div>
        ))}
        
        {isLoading && (
          <div className="flex justify-start">
             <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none p-4 shadow-sm flex items-center gap-2">
                <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce"></div>
                <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce delay-75"></div>
                <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce delay-150"></div>
             </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area LOCKED IF FREE */}
      <div className="relative">
         <LockOverlay isPro={isPro}>
            <div className="p-4 bg-white border-t border-slate-200">
               {/* Suggestions Chips */}
               {messages.length < 3 && (
                 <div className="flex gap-2 overflow-x-auto pb-3 mb-2 no-scrollbar">
                   {suggestions.map((s, i) => (
                     <button 
                       key={i}
                       onClick={() => { setInput(s); setTimeout(() => handleSend(), 0); }} // Hack to send immediately but allowing state update logic if needed
                       className="whitespace-nowrap px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-medium rounded-full border border-blue-100 hover:bg-blue-100 transition-colors"
                     >
                       {s}
                     </button>
                   ))}
                 </div>
               )}

               <div className="relative max-w-4xl mx-auto flex gap-2">
                  <button
                     onClick={handleMicClick}
                     className={`w-14 h-14 rounded-full flex items-center justify-center transition-all shadow-sm
                        ${isListening ? 'bg-red-500 text-white animate-pulse ring-4 ring-red-100' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}
                     `}
                     title="Falar comando"
                  >
                     <i className={`fa-solid ${isListening ? 'fa-microphone-lines' : 'fa-microphone'}`}></i>
                  </button>
                  
                  <div className="flex-1 relative">
                     <textarea
                       value={input}
                       onChange={(e) => setInput(e.target.value)}
                       onKeyDown={handleKeyDown}
                       placeholder={isListening ? "Ouvindo..." : "Pergunte sobre a escala..."}
                       className="w-full pl-4 pr-12 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none h-14 max-h-32 text-sm shadow-inner"
                     />
                     <button 
                       onClick={() => handleSend()}
                       disabled={isLoading || !input.trim()}
                       className={`absolute right-2 top-2 w-10 h-10 flex items-center justify-center rounded-lg transition-all
                         ${!input.trim() || isLoading ? 'text-slate-300 bg-transparent' : 'bg-purple-600 text-white hover:bg-purple-700 shadow-md'}
                       `}
                     >
                        {isLoading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-paper-plane"></i>}
                     </button>
                  </div>
               </div>
               <p className="text-center text-[10px] text-slate-400 mt-2">
                 O Copilot pode cometer erros. Verifique as informações importantes na Matriz.
               </p>
            </div>
         </LockOverlay>
      </div>
    </div>
  );
};
