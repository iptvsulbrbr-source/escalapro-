
import React, { createContext, useContext, useState, useRef, useCallback } from 'react';

interface DialogContextType {
  confirm: (message: string) => Promise<boolean>;
  alert: (message: string) => Promise<void>;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

export const useDialog = () => {
  const context = useContext(DialogContext);
  if (!context) throw new Error('useDialog must be used within a DialogProvider');
  return context;
};

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'CONFIRM' | 'ALERT'>('ALERT');
  
  // Refs para guardar as funções de resolução da Promise
  const resolveRef = useRef<(value: any) => void>(() => {});

  const confirm = useCallback((msg: string): Promise<boolean> => {
    setMessage(msg);
    setType('CONFIRM');
    setIsOpen(true);
    return new Promise((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  const alert = useCallback((msg: string): Promise<void> => {
    setMessage(msg);
    setType('ALERT');
    setIsOpen(true);
    return new Promise((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  const handleConfirm = () => {
    setIsOpen(false);
    resolveRef.current(true);
  };

  const handleCancel = () => {
    setIsOpen(false);
    if (type === 'CONFIRM') {
      resolveRef.current(false);
    } else {
      resolveRef.current(true); // Alert só tem um caminho
    }
  };

  return (
    <DialogContext.Provider value={{ confirm, alert }}>
      {children}
      
      {/* Modal Overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 transform scale-100 transition-all border border-slate-200">
            <div className="mb-4 flex flex-col items-center text-center">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${type === 'CONFIRM' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'}`}>
                <i className={`fa-solid ${type === 'CONFIRM' ? 'fa-question' : 'fa-info'} text-xl`}></i>
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">
                {type === 'CONFIRM' ? 'Confirmação' : 'Aviso'}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {message}
              </p>
            </div>
            
            <div className="flex gap-3 mt-6">
              {type === 'CONFIRM' && (
                <button 
                  onClick={handleCancel}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors text-sm"
                >
                  Cancelar
                </button>
              )}
              <button 
                onClick={handleConfirm}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors text-sm shadow-sm"
              >
                {type === 'CONFIRM' ? 'Confirmar' : 'Entendi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
};
