
import React, { useState } from 'react';
import { LockOverlay } from '../components/LockOverlay';
import { getLicense, getUserSession, getGlobalUsers } from '../services/storage';
import { encryptData, decryptData } from '../services/securityService';
import { useDialog } from '../contexts/DialogContext';

export const BackupView: React.FC = () => {
  const isPro = getLicense().isActive;
  const dialog = useDialog();
  const [restoreStatus, setRestoreStatus] = useState('');
  
  // States for Security Modal
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [pendingData, setPendingData] = useState<any>(null); // Dados aguardando senha para serem restaurados
  const [backupOriginPassword, setBackupOriginPassword] = useState<string | null>(null); // Senha extraída do arquivo

  // --- NOVO: ESTADOS PARA TELA DE TRANSIÇÃO ---
  const [isSuccessVisible, setIsSuccessVisible] = useState(false);
  const [restoredUser, setRestoredUser] = useState('');
  const [restoredLicenseType, setRestoredLicenseType] = useState('FREE');

  const handleExport = async () => {
    const session = getUserSession();
    if (!session) return;

    // 1. Busca o registro completo do usuário para verificar a senha
    const users = getGlobalUsers();
    const currentUser = users.find(u => u.username === session.name);

    // 2. Validação de Senha Obrigatória
    if (!currentUser || !currentUser.password) {
      await dialog.alert("⚠️ Segurança Obrigatória\n\nPara realizar o backup, você precisa cadastrar uma senha de acesso.\n\nVá no menu do seu perfil (canto superior direito) > Configurações e crie sua senha.");
      return;
    }

    try {
      // 3. FILTRAGEM DE EXPORTAÇÃO
      const prefix = session.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') + '_';
      const cleanData: Record<string, string | null> = {};

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
           const isUserKey = key.startsWith(prefix);
           const isGlobal = key.startsWith('escala_pro_global_');
           const isSession = key === 'escala_pro_user_session';

           // Regra: Exporta se for do usuário OU global, MAS não exporta a sessão ativa
           if ((isUserKey || isGlobal) && !isSession) {
              cleanData[key] = localStorage.getItem(key);
           }
        }
      }

      // 4. Gera Payload Limpo
      const payload = {
        ...cleanData,
        backupDate: new Date().toISOString(),
        version: '1.0',
        owner: session.name // Marca o dono do backup
      };
      
      // Encrypt
      const encrypted = encryptData(payload);
      const blob = new Blob([encrypted], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_${session.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.enc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      dialog.alert("Erro ao gerar backup.");
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = ''; 
    setRestoreStatus(''); 
    setBackupOriginPassword(null);

    const session = getUserSession();
    if (!session) return;

    const users = getGlobalUsers();
    const currentUser = users.find(u => u.username === session.name);

    if (!currentUser || !currentUser.password) {
      await dialog.alert("⚠️ Configuração Necessária\n\nPara restaurar dados neste dispositivo, você primeiro precisa configurar sua senha aqui.\n\nVá em Configurações > Criar Senha e use a mesma senha do seu backup.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const encryptedContent = event.target?.result as string;
        let decrypted = decryptData(encryptedContent);
        
        if (typeof decrypted === 'string') {
            try { decrypted = JSON.parse(decrypted); } catch (e) { console.warn("Falha no segundo parse JSON."); }
        }

        if (!decrypted) throw new Error("FALHA_DESCRIPTOGRAFIA");

        const payload = decrypted.data || decrypted.backup || decrypted;
        const keys = Object.keys(payload);
        const hasSystemData = keys.some(k => k.includes('escala_pro_'));
        const hasMetadata = payload.backupDate && payload.version;

        if (!hasSystemData && !hasMetadata) throw new Error("FORMATO_INVALIDO");

        const fileOwner = payload.owner ? String(payload.owner).trim().toLowerCase() : '';
        const sessionUser = session.name ? String(session.name).trim().toLowerCase() : '';
        const isLegacyAdminMigration = (fileOwner === 'administrador' && sessionUser === 'mcn.coutinho@gmail.com');

        if (fileOwner && fileOwner !== sessionUser && !isLegacyAdminMigration) {
           const rawOwner = String(payload.owner || '');
           const maskedOwner = rawOwner.length > 3 
             ? rawOwner.substring(0, 3) + '*'.repeat(Math.min(rawOwner.length - 3, 10)) 
             : rawOwner;

           await dialog.alert(`⛔ Backup Incompatível\n\nEste backup pertence ao usuário "${maskedOwner}".\nVocê está conectado como "${session.name}".\n\nFaça login com o usuário correto para restaurar.`);
           return;
        }

        // --- LÓGICA DE EXTRAÇÃO DE SENHA DO BACKUP ---
        const globalUsersKey = 'escala_pro_global_users_db';
        let foundBackupPass = '';
        const rawGlobalUsers = payload[globalUsersKey]; 
        
        if (rawGlobalUsers) {
            const parsedUsers = JSON.parse(typeof rawGlobalUsers === 'string' ? rawGlobalUsers : JSON.stringify(rawGlobalUsers));
            // Tenta encontrar o usuário dono do backup dentro do banco de usuários restaurado
            const backupUserRecord = parsedUsers.find((u: any) => u.username === (payload.owner || session.name));
            if (backupUserRecord) {
                foundBackupPass = backupUserRecord.password;
            }
        }
        setBackupOriginPassword(foundBackupPass);
        // ----------------------------------------------

        setPendingData(payload);
        setPasswordInput('');
        setIsPasswordModalOpen(true);

      } catch (err: any) {
        console.error("Erro detalhado:", err);
        if (err.message === "FALHA_DESCRIPTOGRAFIA") {
            setRestoreStatus("Erro: Falha na leitura do arquivo. Senha/Chave incorreta ou arquivo corrompido.");
        } else if (err.message === "FORMATO_INVALIDO") {
            setRestoreStatus("Erro: O arquivo não contém dados reconhecíveis do Escala Pro+.");
        } else {
            setRestoreStatus(`Erro desconhecido: ${err.message}`);
        }
      }
    };
    reader.readAsText(file);
  };

  const confirmRestore = async () => {
    const session = getUserSession();
    const users = getGlobalUsers();
    const currentUser = users.find(u => u.username === session?.name);

    if (!currentUser || !currentUser.password) {
       alert("Erro de sessão. Tente relogar.");
       setIsPasswordModalOpen(false);
       return;
    }

    // 1. Verifica se a senha digitada bate com a senha do usuário ATUAL (Autenticação básica)
    if (passwordInput !== currentUser.password) {
       alert("Senha incorreta! Digite sua senha atual para confirmar.");
       return;
    }

    // 2. VALIDAÇÃO RIGOROSA: Verifica se a senha do BACKUP bate com a senha digitada
    if (backupOriginPassword && passwordInput !== backupOriginPassword) {
        await dialog.alert(`⛔ Ação Bloqueada\n\nA senha da sua conta atual (${passwordInput}) não é a mesma senha salva neste backup.\n\nPara restaurar, você deve alterar a senha da sua conta atual para ser idêntica à senha usada quando o backup foi criado.`);
        return;
    }

    if (pendingData && session) {
        try {
            // 1. Prepara prefixos
            const currentPrefix = session.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') + '_';
            
            // 2. Extrai info da licença para exibir na UI
            let detectedLicense = 'FREE';
            try {
                const licenseKey = currentPrefix + 'escala_pro_license';
                if (pendingData[licenseKey]) {
                    const licObj = JSON.parse(typeof pendingData[licenseKey] === 'string' ? pendingData[licenseKey] : JSON.stringify(pendingData[licenseKey]));
                    if (licObj && licObj.isActive) detectedLicense = licObj.type || 'PREMIUM';
                }
            } catch(e) { console.warn("Could not read restored license type"); }

            setRestoredUser(pendingData.owner || session.name);
            setRestoredLicenseType(detectedLicense);

            // 3. EXECUTA A RESTAURAÇÃO (In-Memory -> Storage)
            // Limpa tudo
            localStorage.clear();

            // Injeta dados filtrados
            const sessionKey = 'escala_pro_user_session';
            Object.entries(pendingData).forEach(([key, value]) => {
                if (['owner', 'backupDate', 'version', 'data', 'backup'].includes(key)) return;
                if (key === sessionKey) return; 

                const isGlobal = key.startsWith('escala_pro_global_');
                const isOwned = key.startsWith(currentPrefix);

                if (isGlobal || isOwned) {
                    const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
                    localStorage.setItem(key, stringValue);
                }
            });

            // 4. Finaliza UI
            setIsPasswordModalOpen(false);
            setIsSuccessVisible(true);

        } catch (e: any) {
            setRestoreStatus("Erro fatal na restauração: " + e.message);
            setIsPasswordModalOpen(false);
        }
    }
  };

  const handleManualRestart = () => {
    // 1. Limpa a sessão para garantir que o App.jsx force o reset
    localStorage.removeItem('escala_pro_user_session');

    // 2. SOFT RESET VIA EVENTO (Evita 404 em Single Page Apps)
    // Isso instrui o App.tsx a setar user = null e trocar a tela instantaneamente
    window.dispatchEvent(new Event('escala:soft_reset'));
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6 animate-fade-in relative">
       
       {/* --- TELA DE SUCESSO (OVERLAY COM BOTÃO MANUAL) --- */}
       {isSuccessVisible && (
         <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gradient-to-br from-emerald-600 to-teal-800 text-white animate-fade-in p-6 text-center">
            
            <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mb-6 animate-bounce shadow-xl backdrop-blur-sm border border-white/30">
               <i className="fa-solid fa-check text-5xl text-white"></i>
            </div>

            <h2 className="text-3xl font-bold mb-2">Restauração Concluída!</h2>
            <p className="text-emerald-100 text-lg mb-8">Os dados foram carregados com sucesso.</p>

            <div className="bg-white/10 rounded-xl p-6 backdrop-blur-md border border-white/20 w-full max-w-sm mb-10">
               <div className="flex justify-between items-center mb-4 border-b border-white/10 pb-4">
                  <span className="text-emerald-200 text-xs font-bold uppercase">Usuário Restaurado</span>
                  <span className="font-bold text-white">{restoredUser}</span>
               </div>
               <div className="flex justify-between items-center">
                  <span className="text-emerald-200 text-xs font-bold uppercase">Licença</span>
                  <span className={`px-2 py-1 rounded text-xs font-bold 
                     ${restoredLicenseType === 'LIFETIME' ? 'bg-purple-500 text-white' : 
                       restoredLicenseType === 'FREE' ? 'bg-slate-500 text-white' : 'bg-blue-500 text-white'}
                  `}>
                     {restoredLicenseType}
                  </span>
               </div>
            </div>

            <button 
                onClick={handleManualRestart}
                className="px-8 py-4 bg-white text-emerald-800 font-bold text-lg rounded-xl shadow-2xl hover:bg-emerald-50 hover:scale-105 transition-all transform active:scale-95 flex items-center gap-3 animate-pulse"
            >
                <i className="fa-solid fa-power-off"></i>
                REINICIAR APLICAÇÃO AGORA
            </button>
            
            <p className="text-emerald-200 text-sm mt-4 font-medium">
                Clique no botão acima para aplicar as mudanças com segurança.
            </p>
         </div>
       )}

       <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 bg-slate-800 text-white rounded-lg flex items-center justify-center text-xl shadow-lg">
             <i className="fa-solid fa-cloud-arrow-up"></i>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800">Backup & Segurança</h2>
            <p className="text-slate-500 text-sm">Protegido por Senha e Criptografia AES-256.</p>
          </div>
       </div>

       <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-lg mb-6 shadow-sm">
          <div className="flex gap-3">
             <i className="fa-solid fa-shield-halved text-blue-600 mt-1"></i>
             <div>
                <h4 className="font-bold text-blue-800 text-sm uppercase">Novo Protocolo de Segurança</h4>
                <p className="text-sm text-blue-700 mt-1 leading-relaxed">
                   Agora seus backups são vinculados ao seu <strong>Usuário e Senha</strong>. 
                   Ao trocar de dispositivo, basta criar o mesmo usuário, configurar sua senha e restaurar o arquivo.
                </p>
             </div>
          </div>
       </div>

       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Export Card */}
          <div className="relative">
            <LockOverlay isPro={isPro}>
               <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm h-full flex flex-col hover:border-blue-300 transition-colors">
                  <div className="mb-4">
                     <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-3">
                        <i className="fa-solid fa-download"></i>
                     </div>
                     <h3 className="font-bold text-slate-800 text-lg">Exportar Dados</h3>
                     <p className="text-sm text-slate-500 mt-2">
                       Gera um arquivo seguro contendo apenas os dados do usuário atual e configurações globais.
                     </p>
                  </div>
                  <div className="mt-auto">
                     <button 
                       onClick={handleExport}
                       className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-2 shadow-md"
                     >
                       Baixar Backup
                     </button>
                  </div>
               </div>
            </LockOverlay>
          </div>

          {/* Import Card */}
          <div className="relative">
             <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm h-full flex flex-col hover:border-green-300 transition-colors">
                <div className="mb-4">
                   <div className="w-10 h-10 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-3">
                      <i className="fa-solid fa-upload"></i>
                   </div>
                   <h3 className="font-bold text-slate-800 text-lg">Restaurar Dados</h3>
                   <p className="text-sm text-slate-500 mt-2">
                     Recupere seus dados a partir de um arquivo. Requer confirmação de senha.
                   </p>
                </div>

                <div className="mt-auto relative">
                   <input 
                     type="file" 
                     accept=".enc"
                     onChange={handleFileSelect}
                     className="hidden" 
                     id="backup-input"
                   />
                   <label 
                     htmlFor="backup-input"
                     className="w-full py-3 border-2 border-dashed border-slate-300 hover:border-green-500 bg-slate-50 hover:bg-green-50 text-slate-600 hover:text-green-700 rounded-lg font-bold flex items-center justify-center gap-2 cursor-pointer transition-all"
                   >
                     <i className="fa-solid fa-folder-open"></i> 
                     Selecionar Arquivo
                   </label>
                   {/* AVISO DE SEGURANÇA EM VERMELHO */}
                   <p className="text-[10px] text-red-500 font-bold mt-2 text-center border border-red-100 bg-red-50 p-2 rounded">
                      Para restaurar o backup é necessário alterar a senha para a mesma utilizada quando foi realizado o backup.
                   </p>
                </div>
                {restoreStatus && <p className="text-xs text-red-500 mt-3 text-center font-bold bg-red-50 p-2 rounded border border-red-100">{restoreStatus}</p>}
             </div>
          </div>
       </div>

       {/* PASSWORD CONFIRMATION MODAL */}
       {isPasswordModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in p-4">
             <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 transform scale-100 transition-all">
                <div className="text-center mb-6">
                   <div className="w-16 h-16 bg-amber-100 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
                      <i className="fa-solid fa-lock"></i>
                   </div>
                   <h3 className="text-xl font-bold text-slate-800">Confirmação de Segurança</h3>
                   <p className="text-sm text-slate-500 mt-2">
                      Para restaurar os dados e substituir as informações atuais, confirme sua senha original do backup.
                   </p>
                </div>

                <div className="space-y-4">
                   <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Senha do Backup</label>
                      <input 
                        type="password" 
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Digite a senha..."
                        autoFocus
                        className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none text-center font-bold text-slate-800"
                      />
                   </div>

                   <button 
                     onClick={confirmRestore}
                     className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg shadow-md transition-colors"
                   >
                     Confirmar Restauração
                   </button>
                   
                   <button 
                     onClick={() => { setIsPasswordModalOpen(false); setPendingData(null); }}
                     className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-lg transition-colors"
                   >
                     Cancelar
                   </button>
                </div>
             </div>
          </div>
       )}

    </div>
  );
};
