
import React, { useState, useEffect } from 'react';
import { generateRawLicenseToken, encryptData } from '../services/securityService';
import { 
  getLicense, getUserSession, getBackupMetadata, 
  getEmployees, getShiftRules, getWorkShifts,
  getGlobalUsers, banUser, unbanUser, getRawDataForUser, getCooldownStatus, resetUserCooldown
} from '../services/storage';
import { UserSession, LicenseData, BackupMetadata, GlobalUserRecord } from '../types';
import { useDialog } from '../contexts/DialogContext';

export const AdminView: React.FC = () => {
  const dialog = useDialog(); // Hook do diálogo customizado

  // Key Generator State
  const [generatedKey, setGeneratedKey] = useState('');
  const [keyType, setKeyType] = useState<'LIFETIME' | 'ANNUAL' | 'TRIAL'>('LIFETIME');
  const [copied, setCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);

  // User Inspector State
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [allUsers, setAllUsers] = useState<GlobalUserRecord[]>([]);
  const [selectedUser, setSelectedUser] = useState<GlobalUserRecord | null>(null);
  
  // Real-time Clock for Countdowns
  const [now, setNow] = useState(new Date());

  // Stats
  const [dbStats, setDbStats] = useState({ emps: 0, rules: 0, shifts: 0 });

  // Load Data
  useEffect(() => {
    setCurrentUser(getUserSession());
    setAllUsers(getGlobalUsers()); // Carrega lista global
    setDbStats({
       emps: getEmployees().length,
       rules: getShiftRules().length,
       shifts: getWorkShifts().length
    });

    // Timer para atualizar contagem regressiva a cada segundo
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshUsers = () => {
    setAllUsers(getGlobalUsers());
    if (selectedUser) {
       const updated = getGlobalUsers().find(u => u.username === selectedUser.username);
       if (updated) setSelectedUser(updated);
    }
  };

  // --- Handlers for Key Gen ---
  const handleGenerate = () => {
    const key = generateRawLicenseToken(keyType);
    setGeneratedKey(key);
    setCopied(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // --- Handlers for User Actions (ASYNC FIX) ---
  const handleBan = async (username: string) => {
    if (await dialog.confirm(`Bloquear acesso do usuário ${username}? Ele não conseguirá fazer login.`)) {
      banUser(username);
      refreshUsers();
    }
  };

  const handleUnban = (username: string) => {
    unbanUser(username);
    refreshUsers();
  };

  const handleCopyID = (text: string) => {
    navigator.clipboard.writeText(text);
    setIdCopied(true);
    setTimeout(() => setIdCopied(false), 2000);
  };

  const handleUnlockCooldown = async (type: 'NAME' | 'PASSWORD') => {
    if (!selectedUser) return;
    if (await dialog.confirm(`Deseja liberar a alteração de ${type === 'NAME' ? 'Nome' : 'Senha'} para este usuário imediatamente?`)) {
      resetUserCooldown(selectedUser.username, type);
      refreshUsers();
    }
  };

  const handleBackupUser = (username: string) => {
    try {
      const userData = getRawDataForUser(username);
      // Encrypt like standard backup
      const backupPayload = {
        ...userData,
        backupDate: new Date().toISOString(),
        version: '1.0'
      };
      
      const encrypted = encryptData(backupPayload);
      const blob = new Blob([encrypted], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_admin_${username}_${new Date().toISOString().split('T')[0]}.enc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      alert("Erro ao gerar backup.");
    }
  };

  // --- LOGICA DE EXPIRAÇÃO EM TEMPO REAL ---
  const getExpirationStatus = (license: LicenseData) => {
    if (!license.isActive) return { label: 'Inativo', color: 'bg-slate-100 text-slate-500' };
    if (license.type === 'LIFETIME') return { label: 'Vitalício Ativo', color: 'bg-green-100 text-green-700' };
    
    if (license.expirationDate) {
       const exp = new Date(license.expirationDate);
       const diffMs = exp.getTime() - now.getTime(); // Diferença em milissegundos
       
       // Já venceu
       if (diffMs <= 0) return { label: 'Vencido', color: 'bg-red-100 text-red-600' };
       
       const oneDayMs = 1000 * 60 * 60 * 24;

       // Menos de 24 horas: Mostra Timer HH:MM:SS
       if (diffMs < oneDayMs) {
          const h = Math.floor(diffMs / (1000 * 60 * 60));
          const m = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
          const s = Math.floor((diffMs % (1000 * 60)) / 1000);
          
          const timeStr = `${h.toString().padStart(2, '0')}h:${m.toString().padStart(2, '0')}m:${s.toString().padStart(2, '0')}s`;
          return { label: `Expira em ${timeStr}`, color: 'bg-amber-100 text-amber-700 font-mono font-bold' };
       }
       
       // Mais de 1 dia
       const diffDays = Math.ceil(diffMs / oneDayMs);
       return { label: `Ativo (${diffDays} dias)`, color: 'bg-blue-100 text-blue-700' };
    }
    
    return { label: 'Ativo', color: 'bg-blue-100 text-blue-700' };
  };

  // Helper for Cooldown Display (NOW INTERACTIVE)
  const CooldownBadge = ({ label, lastChange, type }: { label: string, lastChange?: string, type: 'NAME' | 'PASSWORD' }) => {
     const status = getCooldownStatus(lastChange);
     return (
        <div 
          onClick={() => !status.canChange && handleUnlockCooldown(type)}
          className={`flex flex-col items-center justify-center p-3 rounded-lg border text-center flex-1 transition-all
           ${status.canChange ? 'bg-green-50 border-green-200 cursor-default' : 'bg-red-50 border-red-200 cursor-pointer hover:bg-red-100 hover:shadow-sm'}
        `}>
           <span className="text-[10px] font-bold uppercase text-slate-500 mb-1">{label}</span>
           {status.canChange ? (
              <span className="text-xs font-bold text-green-700"><i className="fa-solid fa-unlock"></i> Liberado</span>
           ) : (
              <span className="text-xs font-bold text-red-600 flex items-center gap-1">
                 <i className="fa-solid fa-lock"></i> Bloqueado ({status.daysRemaining}d)
              </span>
           )}
           {lastChange && <span className="text-[9px] text-slate-400 mt-1">Última: {new Date(lastChange).toLocaleDateString()}</span>}
           {!status.canChange && <span className="text-[8px] text-red-400 mt-1">(Clique para liberar)</span>}
        </div>
     );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8 animate-fade-in relative">
       
       <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-purple-600 text-white rounded-lg flex items-center justify-center text-xl shadow-lg">
             <i className="fa-solid fa-user-shield"></i>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800">Painel do Administrador</h2>
            <p className="text-slate-500 text-sm">Gestão global de usuários e licenças.</p>
          </div>
       </div>

       {/* --- SECTION 1: KEY GENERATOR --- */}
       <div className="bg-white rounded-xl shadow-md border border-slate-200 p-8">
          <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
             <i className="fa-solid fa-key text-amber-500"></i> Gerador de Chaves
          </h3>
          
          <div className="flex items-end gap-4 mb-6">
             <div className="flex-1 max-w-xs">
                <label className="text-xs font-bold text-slate-500 uppercase block mb-1">Tipo de Licença</label>
                <select 
                  value={keyType}
                  onChange={(e) => setKeyType(e.target.value as any)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-purple-500"
                >
                   <option value="LIFETIME">Vitalício (R$ 29,99)</option>
                   <option value="ANNUAL">Anual (R$ 9,90)</option>
                   <option value="TRIAL">Teste (1 Dia)</option>
                </select>
             </div>
             
             <button 
               onClick={handleGenerate}
               className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg shadow-sm transition-colors flex items-center gap-2"
             >
               <i className="fa-solid fa-wand-magic-sparkles"></i> Gerar Chave
             </button>
          </div>

          {generatedKey && (
             <div className="animate-fade-in bg-slate-100 p-4 rounded-xl border border-slate-200">
                <label className="text-xs font-bold text-slate-400 uppercase flex justify-between">
                   <span>
                     Chave Gerada ({keyType === 'ANNUAL' ? '365 Dias' : keyType === 'TRIAL' ? '1 Dia (Teste)' : 'Eterna'})
                   </span>
                   <span className="text-red-500">Expira em 30min se não ativada</span>
                </label>
                <div className="flex items-center gap-2 mt-2">
                   <div className="flex-1 font-mono text-sm break-all text-slate-700 select-all bg-white p-2 rounded border border-slate-200">
                      {generatedKey}
                   </div>
                   <button 
                     onClick={handleCopy}
                     className={`px-4 py-2 rounded-lg font-bold text-white transition-colors flex items-center gap-2 text-sm
                       ${copied ? 'bg-green-500' : 'bg-slate-700 hover:bg-slate-800'}
                     `}
                   >
                     {copied ? 'Copiado!' : 'Copiar'}
                   </button>
                </div>
             </div>
          )}
       </div>

       {/* --- SECTION 2: GLOBAL USER BASE --- */}
       <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
             <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <i className="fa-solid fa-users text-blue-600"></i> Base de Usuários ({allUsers.length})
             </h3>
             <button onClick={refreshUsers} className="text-blue-600 hover:bg-blue-50 p-2 rounded-full transition-colors">
                <i className="fa-solid fa-rotate-right"></i>
             </button>
          </div>

          <div className="overflow-x-auto">
             <table className="w-full text-left">
                <thead className="bg-slate-50">
                   <tr>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase">Usuário</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase">Status</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase">Licença</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase">Último Acesso</th>
                      <th className="p-4 text-xs font-bold text-slate-500 uppercase text-center">Ações</th>
                   </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                   {allUsers.map(user => {
                      const licStatus = getExpirationStatus(user.currentLicense);
                      return (
                        <tr 
                           key={user.username} 
                           className={`hover:bg-blue-50 transition-colors cursor-pointer ${user.username === currentUser?.name ? 'bg-blue-50/50' : ''}`}
                           onClick={() => setSelectedUser(user)}
                        >
                           <td className="p-4">
                              <div className="flex items-center gap-3">
                                 <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs
                                    ${user.isAdmin ? 'bg-purple-500' : 'bg-slate-400'}
                                 `}>
                                    {user.username.charAt(0).toUpperCase()}
                                 </div>
                                 <div>
                                    <p className="font-bold text-slate-700 text-sm">{user.username}</p>
                                    <p className="text-[10px] text-slate-400 font-mono">{user.deviceId.substring(0,8)}</p>
                                 </div>
                              </div>
                           </td>
                           <td className="p-4">
                              {user.isBanned ? (
                                 <span className="inline-flex items-center gap-1 bg-red-600 text-white px-2 py-1 rounded-full text-xs font-bold shadow-sm">
                                    <i className="fa-solid fa-ban"></i> BANIDO
                                 </span>
                              ) : (
                                 <span className="inline-flex items-center gap-1 bg-green-100 text-green-700 px-2 py-1 rounded-full text-xs font-bold border border-green-200">
                                    Ativo
                                 </span>
                              )}
                           </td>
                           <td className="p-4">
                              <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-bold border ${licStatus.color}`}>
                                 {licStatus.label}
                              </span>
                           </td>
                           <td className="p-4 text-sm text-slate-600">
                              {new Date(user.lastLogin).toLocaleDateString('pt-BR')}
                           </td>
                           <td className="p-4 text-center">
                              <i className="fa-solid fa-chevron-right text-slate-300"></i>
                           </td>
                        </tr>
                      );
                   })}
                </tbody>
             </table>
          </div>
       </div>

       {/* --- USER DETAIL MODAL --- */}
       {selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4">
             <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Modal Header */}
                <div className="bg-slate-800 p-6 flex justify-between items-start">
                   <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-full bg-white flex items-center justify-center text-2xl text-slate-800 font-bold border-2 border-slate-300">
                         {selectedUser.username.charAt(0).toUpperCase()}
                      </div>
                      <div>
                         <div className="flex items-center gap-2">
                            <h3 className="text-xl font-bold text-white">{selectedUser.username}</h3>
                            <button 
                              onClick={() => handleCopyID(selectedUser.username)}
                              className="text-slate-400 hover:text-white text-xs bg-slate-700 px-2 py-1 rounded transition-colors flex items-center gap-1"
                              title="Copiar Username"
                            >
                               <i className="fa-regular fa-copy"></i>
                            </button>
                         </div>
                         <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs bg-slate-600 text-white px-2 py-0.5 rounded font-mono">
                               ID: {selectedUser.deviceId.substring(0,12)}
                            </span>
                            {/* BOTÃO COPIAR ID */}
                            <button 
                              onClick={() => handleCopyID(selectedUser.deviceId)}
                              className="text-slate-400 hover:text-white text-xs bg-slate-700 px-2 py-1 rounded transition-colors flex items-center gap-1"
                              title="Copiar ID"
                            >
                               {idCopied ? <i className="fa-solid fa-check text-green-400"></i> : <i className="fa-regular fa-copy"></i>}
                            </button>
                            {selectedUser.isAdmin && <span className="text-xs bg-purple-500 text-white px-2 py-0.5 rounded font-bold">Admin</span>}
                         </div>
                      </div>
                   </div>
                   <button onClick={() => setSelectedUser(null)} className="text-slate-400 hover:text-white transition-colors">
                      <i className="fa-solid fa-times text-xl"></i>
                   </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 overflow-y-auto">
                   
                   {/* Status & Actions */}
                   <div className="flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6">
                      <div>
                         <p className="text-xs text-slate-500 font-bold uppercase mb-1">Status da Conta</p>
                         {selectedUser.isBanned ? (
                            <p className="text-red-600 font-bold flex items-center gap-2"><i className="fa-solid fa-ban"></i> BLOQUEADO</p>
                         ) : (
                            <p className="text-green-600 font-bold flex items-center gap-2"><i className="fa-solid fa-check"></i> OPERACIONAL</p>
                         )}
                      </div>
                      <div className="flex gap-2">
                         <button 
                           onClick={() => handleBackupUser(selectedUser.username)}
                           className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-sm transition-colors flex items-center gap-2"
                           title="Baixar Backup deste usuário"
                         >
                            <i className="fa-solid fa-download"></i> Backup
                         </button>

                         {selectedUser.isBanned ? (
                            <button 
                              onClick={() => handleUnban(selectedUser.username)}
                              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg text-sm transition-colors"
                            >
                               Desbloquear Usuário
                            </button>
                         ) : (
                            <button 
                              onClick={() => handleBan(selectedUser.username)}
                              disabled={selectedUser.isAdmin}
                              className={`px-4 py-2 text-white font-bold rounded-lg text-sm transition-colors
                                ${selectedUser.isAdmin ? 'bg-slate-300 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700'}
                              `}
                            >
                               Bloquear / Banir
                            </button>
                         )}
                      </div>
                   </div>

                   {/* --- CREDENTIALS SECTION --- */}
                   <div className="mb-6">
                      <h4 className="text-sm font-bold text-slate-700 mb-3 border-b border-slate-100 pb-1">Credenciais de Acesso</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                         <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 relative group">
                            <p className="text-xs text-slate-400 uppercase font-bold mb-1">Usuário / Login</p>
                            <div className="flex items-center justify-between">
                                <p className="font-bold text-slate-800 break-all text-sm">{selectedUser.username}</p>
                                <button 
                                  onClick={() => navigator.clipboard.writeText(selectedUser.username)}
                                  className="text-slate-300 hover:text-blue-500 transition-colors"
                                  title="Copiar Usuário"
                                >
                                   <i className="fa-regular fa-copy"></i>
                                </button>
                            </div>
                         </div>
                         <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 relative group">
                            <p className="text-xs text-slate-400 uppercase font-bold mb-1">Senha Atual</p>
                            <div className="flex items-center justify-between">
                                <p className={`font-bold text-sm ${selectedUser.password ? 'text-slate-800' : 'text-slate-400 italic'}`}>
                                   {selectedUser.password || 'Não definida (Acesso livre)'}
                                </p>
                                {selectedUser.password && (
                                  <button 
                                    onClick={() => navigator.clipboard.writeText(selectedUser.password!)}
                                    className="text-slate-300 hover:text-blue-500 transition-colors"
                                    title="Copiar Senha"
                                  >
                                     <i className="fa-regular fa-copy"></i>
                                  </button>
                                )}
                            </div>
                         </div>
                      </div>
                   </div>

                   {/* --- SEGURANÇA E LOGS (NOVO) --- */}
                   <div className="mb-6">
                      <h4 className="text-sm font-bold text-slate-700 mb-3 border-b border-slate-100 pb-1">Segurança & Logs</h4>
                      <div className="flex gap-4 mb-4">
                         <CooldownBadge label="Troca de Nome" lastChange={selectedUser.lastUsernameChange} type="NAME" />
                         <CooldownBadge label="Troca de Senha" lastChange={selectedUser.lastPasswordChange} type="PASSWORD" />
                      </div>
                      
                      <div className="bg-slate-50 rounded-lg border border-slate-200 overflow-hidden">
                         <div className="bg-slate-100 px-3 py-2 text-xs font-bold text-slate-500 uppercase border-b border-slate-200">
                            Histórico de Alterações
                         </div>
                         <div className="max-h-40 overflow-y-auto custom-scrollbar p-2 space-y-2">
                            {selectedUser.changeHistory && selectedUser.changeHistory.length > 0 ? (
                               selectedUser.changeHistory.slice().reverse().map(log => (
                                  <div key={log.id} className="flex items-start gap-3 p-2 bg-white rounded border border-slate-100 text-xs">
                                     <div className={`mt-0.5 w-2 h-2 rounded-full ${log.type === 'USERNAME_CHANGE' ? 'bg-blue-500' : 'bg-purple-500'}`}></div>
                                     <div className="flex-1">
                                        <div className="flex justify-between">
                                           <span className="font-bold text-slate-700">{log.type === 'USERNAME_CHANGE' ? 'Alterou Nome' : 'Alterou Senha'}</span>
                                           <span className="text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                                        </div>
                                        {log.type === 'USERNAME_CHANGE' && log.oldValue && (
                                           <p className="text-slate-500 mt-1">De: "{log.oldValue}" Para: "{log.newValue}"</p>
                                        )}
                                        {/* MOSTRANDO SENHA ANTIGA E NOVA CONFORME SOLICITADO */}
                                        {log.type === 'PASSWORD_CHANGE' && (
                                           <p className="text-slate-500 mt-1">
                                              Antiga &gt; <b>{log.oldValue || '...'}</b> / Nova &gt; <b>{log.newValue || '...'}</b>
                                           </p>
                                        )}
                                     </div>
                                  </div>
                               ))
                            ) : (
                               <p className="text-center text-slate-400 text-xs py-2">Nenhum registro encontrado.</p>
                            )}
                         </div>
                      </div>
                   </div>

                   {/* Current License Info */}
                   <div className="mb-6">
                      <h4 className="text-sm font-bold text-slate-700 mb-3 border-b border-slate-100 pb-1">Licença Atual</h4>
                      <div className="grid grid-cols-2 gap-4">
                         <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                            <p className="text-xs text-blue-500 uppercase font-bold">Tipo</p>
                            <p className="font-bold text-slate-800">{selectedUser.currentLicense.type}</p>
                         </div>
                         <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                            <p className="text-xs text-blue-500 uppercase font-bold">Status</p>
                            <p className="font-bold text-slate-800">
                               {selectedUser.currentLicense.isActive ? 'Ativa' : 'Inativa/Expirada'}
                            </p>
                         </div>
                         <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 col-span-2">
                            <p className="text-xs text-slate-400 uppercase font-bold">Chave</p>
                            <p className="font-mono text-xs text-slate-600 break-all">{selectedUser.currentLicense.key || 'Nenhuma'}</p>
                         </div>
                         {selectedUser.currentLicense.expirationDate && (
                            <div className="p-3 bg-red-50 rounded-lg border border-red-100 col-span-2">
                               <p className="text-xs text-red-500 uppercase font-bold">Vencimento</p>
                               <p className="font-bold text-red-800">
                                  {new Date(selectedUser.currentLicense.expirationDate).toLocaleString()}
                               </p>
                            </div>
                         )}
                      </div>
                   </div>

                   {/* History Log (License) */}
                   <div>
                      <h4 className="text-sm font-bold text-slate-700 mb-3 border-b border-slate-100 pb-1">Histórico de Ativações</h4>
                      {(!selectedUser.licenseHistory || selectedUser.licenseHistory.length === 0) ? (
                         <p className="text-slate-400 text-sm italic">Nenhum histórico disponível.</p>
                      ) : (
                         <div className="space-y-2">
                            {selectedUser.licenseHistory.slice().reverse().map((h, i) => (
                               <div key={i} className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg text-sm">
                                  <div>
                                     <span className={`text-xs font-bold px-2 py-0.5 rounded mr-2 
                                        ${h.type === 'LIFETIME' ? 'bg-purple-100 text-purple-700' : 
                                          h.type === 'TRIAL' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}
                                     `}>
                                        {h.type}
                                     </span>
                                     <span className="text-slate-600 font-mono text-xs">{h.key.substring(0, 15)}...</span>
                                  </div>
                                  <div className="text-slate-400 text-xs">
                                     {new Date(h.activatedAt).toLocaleDateString()}
                                  </div>
                               </div>
                            ))}
                         </div>
                      )}
                   </div>

                </div>
             </div>
          </div>
       )}

    </div>
  );
};
