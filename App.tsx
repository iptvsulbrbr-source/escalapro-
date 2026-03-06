
import React, { useState, useEffect, useRef } from 'react';
import { Sidebar } from './components/Sidebar';
import { StructureView } from './views/StructureView';
import { EmployeesView } from './views/EmployeesView';
import { RulesView } from './views/RulesView';
import { DistributionView } from './views/DistributionView';
import { MatrixView } from './views/MatrixView';
import { DashboardView } from './views/DashboardView';
import { AbsenceView } from './views/AbsenceView';
import { SwapView } from './views/SwapView';
import { AICopilotView } from './views/AICopilotView';
import { ReportsView } from './views/ReportsView';
// New Views
import { LoginView } from './views/LoginView';
import { AdminView } from './views/AdminView';
import { LicenseView } from './views/LicenseView';
import { BackupView } from './views/BackupView';
import { SupportView } from './views/SupportView';
import { IntroView } from './views/IntroView'; 
import { TimeBankView } from './views/TimeBankView'; // Import TimeBank
// Services & Types
import { getUserSession, saveUserSession, updateGlobalUserRecord, renameUser, changeUserPassword, getGlobalUsers, getCooldownStatus } from './services/storage';
import { UserSession, GlobalUserRecord, UserChangeLog } from './types';
// Context
import { DialogProvider } from './contexts/DialogContext';
// Drag Scroll
import { DragScrollContainer } from './components/DragScrollContainer';

const App: React.FC = () => {
  const [showIntro, setShowIntro] = useState(true); // Estado da Splash Screen
  const [user, setUser] = useState<UserSession | null>(null);
  const [currentView, setCurrentView] = useState('dashboard');
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  
  // Landscape Check
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  
  // Avatar Menu State
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const avatarRef = useRef<HTMLDivElement>(null);       
  const mobileAvatarRef = useRef<HTMLDivElement>(null); 

  // Settings Modal State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');
  
  // Security State
  const [currentUserRecord, setCurrentUserRecord] = useState<GlobalUserRecord | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // --- SWIPE LOGIC ---
  const touchStart = useRef<number | null>(null);
  const touchEnd = useRef<number | null>(null);
  const minSwipeDistance = 50;

  useEffect(() => {
    const session = getUserSession();
    if (session) {
      setUser(session);
    }

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedDesktop = avatarRef.current && avatarRef.current.contains(target);
      const clickedMobile = mobileAvatarRef.current && mobileAvatarRef.current.contains(target);

      if (!clickedDesktop && !clickedMobile) {
        setIsAvatarMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    // --- SOFT RESET LISTENER (Backup Restore) ---
    const handleSoftReset = () => {
      console.log("Executando Soft Reset...");
      setUser(null); // Força saída para Login
      saveUserSession(null); // Garante limpeza
      setShowIntro(false); // Pula intro no reset
      setCurrentView('dashboard'); // Reseta view
    };
    window.addEventListener('escala:soft_reset', handleSoftReset);

    // Orientation Listener
    const checkOrientation = () => {
       const isPortrait = window.innerHeight > window.innerWidth;
       const isMobile = window.innerWidth < 1024;
       setIsPortraitMobile(isPortrait && isMobile);
    };
    
    checkOrientation();
    window.addEventListener('resize', checkOrientation);

    return () => {
       document.removeEventListener('mousedown', handleClickOutside);
       window.removeEventListener('escala:soft_reset', handleSoftReset);
       window.removeEventListener('resize', checkOrientation);
    };
  }, []);

  const fetchUserData = () => {
    if (user) {
      const users = getGlobalUsers();
      const rec = users.find(u => u.username === user.name);
      if (rec) setCurrentUserRecord(rec);
    }
  };

  useEffect(() => {
    if (isSettingsOpen) fetchUserData();
  }, [isSettingsOpen, user]);

  const handleLogin = (name: string, isAdmin: boolean) => {
    const session: UserSession = { name, isAdmin, loginTime: Date.now() };
    setUser(session);
    saveUserSession(session);
  };

  const handleLogout = () => {
    setUser(null);
    saveUserSession(null);
    setCurrentView('dashboard');
    setIsAvatarMenuOpen(false);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchEnd.current = null;
    touchStart.current = e.targetTouches[0].clientX;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    touchEnd.current = e.targetTouches[0].clientX;
  };

  const onTouchEnd = () => {
    if (!touchStart.current || !touchEnd.current) return;
    const distance = touchStart.current - touchEnd.current;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    if (isRightSwipe && touchStart.current < 50) setIsMobileOpen(true);
    if (isLeftSwipe && isMobileOpen) setIsMobileOpen(false);
  };

  const handleSavePassword = () => {
    if (newPassword !== confirmPassword) {
      alert("As senhas não coincidem.");
      return;
    }
    if (user) {
      const result = changeUserPassword(user.name, newPassword || undefined);
      if (result.success) {
        alert(newPassword ? "Senha definida com sucesso!" : "Senha removida com sucesso.");
        setIsSettingsOpen(false);
        setNewPassword('');
        setConfirmPassword('');
      } else {
        alert(result.message || "Erro ao alterar senha.");
      }
    }
  };

  const handleStartEditName = () => {
    if (user) {
      setEditNameValue(user.name);
      setIsEditingName(true);
    }
  };

  const handleSaveNewName = () => {
    if (!user || !editNameValue.trim()) return;
    const result = renameUser(user.name, editNameValue.trim());
    if (result.success) {
       setUser({ ...user, name: editNameValue.trim() });
       setIsEditingName(false);
       fetchUserData(); // Atualiza cooldown
       alert("Nome alterado com sucesso!");
    } else {
       alert(result.message || "Erro ao alterar nome.");
    }
  };

  const renderContent = () => {
    switch (currentView) {
      case 'dashboard': return <DashboardView />;
      case 'matrix': return <MatrixView />;
      case 'absences': return <AbsenceView />;
      case 'swaps': return <SwapView />;
      case 'employees': return <EmployeesView />;
      case 'structure': return <StructureView />;
      case 'rules': return <RulesView />;
      case 'distribution': return <DistributionView />;
      case 'timebank': return <TimeBankView />; // Added Case
      case 'ai': return <AICopilotView />;
      case 'reports': return <ReportsView />;
      case 'backup': return <BackupView />;
      case 'license': return <LicenseView />;
      case 'support': return <SupportView />;
      case 'admin': return user?.isAdmin ? <AdminView /> : <DashboardView />;
      default: return <DashboardView />;
    }
  };

  // Cooldown Status Helpers
  const nameCooldown = currentUserRecord ? getCooldownStatus(currentUserRecord.lastUsernameChange) : { canChange: true, daysRemaining: 0 };
  const passCooldown = currentUserRecord ? getCooldownStatus(currentUserRecord.lastPasswordChange) : { canChange: true, daysRemaining: 0 };

  // --- SHOW INTRO SPLASH FIRST ---
  if (showIntro) {
    return <IntroView onFinish={() => setShowIntro(false)} />;
  }

  // --- SHOW LOGIN IF NO USER ---
  if (!user) {
    return (
      <DialogProvider>
        <LoginView onLogin={handleLogin} />
      </DialogProvider>
    );
  }

  const renderDropdownMenu = () => (
    <div className="absolute top-full right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-100 py-2 z-50 animate-fade-in transform origin-top-right">
       <div className="px-4 py-3 border-b border-slate-50">
          <p className="text-sm font-bold text-slate-800 truncate">{user.name}</p>
          <p className="text-xs text-slate-500 truncate">{user.isAdmin ? 'Acesso Total' : 'Acesso Padrão'}</p>
       </div>
       <button 
         onClick={() => { setIsSettingsOpen(true); setIsAvatarMenuOpen(false); setIsEditingName(false); }}
         className="w-full text-left px-4 py-3 text-sm text-slate-600 hover:bg-slate-50 hover:text-blue-600 flex items-center gap-3 transition-colors"
       >
          <i className="fa-solid fa-gear"></i> Configurações
       </button>
       <div className="border-t border-slate-50 mt-1"></div>
       <button 
         onClick={handleLogout}
         className="w-full text-left px-4 py-3 text-sm text-red-500 hover:bg-red-50 flex items-center gap-3 transition-colors"
       >
          <i className="fa-solid fa-right-from-bracket"></i> Sair
       </button>
    </div>
  );

  return (
    <DialogProvider>
      {/* WRAPPER PRINCIPAL - Aplica a rotação forçada se for mobile portrait */}
      <div className={`h-screen w-screen overflow-hidden ${isPortraitMobile ? 'force-landscape-container' : ''}`}>
        
        <div 
          className="flex h-full bg-slate-50 overflow-hidden"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          <Sidebar 
            currentView={currentView} 
            onChangeView={setCurrentView}
            isMobileOpen={isMobileOpen}
            onCloseMobile={() => setIsMobileOpen(false)}
            user={user}
          />

          <div className="flex-1 flex flex-col min-w-0 transition-transform duration-300 h-full">
            
            {/* Header Mobile */}
            <header className="bg-white h-16 border-b border-slate-200 flex items-center justify-between px-4 lg:hidden z-10 sticky top-0 flex-shrink-0">
              <button 
                onClick={() => setIsMobileOpen(true)}
                className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg active:scale-95 transition-transform"
              >
                <i className="fa-solid fa-bars text-lg"></i>
              </button>
              
              <span className="font-bold text-slate-800">Escala Pro+</span>
              
              <div className="relative" ref={mobileAvatarRef}>
                <button 
                  onClick={() => setIsAvatarMenuOpen(!isAvatarMenuOpen)}
                  className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-600 border-2 border-white shadow-md flex items-center justify-center text-white font-bold text-sm active:scale-95 transition-transform"
                >
                  {user.name.charAt(0).toUpperCase()}
                </button>
                {isAvatarMenuOpen && renderDropdownMenu()}
              </div>
            </header>

            {/* Header Desktop */}
            <header className="hidden lg:flex h-16 bg-white border-b border-slate-200 items-center justify-between px-8 flex-shrink-0">
              <div className="text-sm text-slate-500">
                <span className="font-medium text-slate-900">Bem-vindo, {user.name}</span> ao gerenciador inteligente.
              </div>
              
              <div className="flex items-center gap-4 relative" ref={avatarRef}>
                <button 
                  onClick={() => setIsAvatarMenuOpen(!isAvatarMenuOpen)}
                  className="flex items-center gap-3 hover:bg-slate-50 p-2 rounded-full transition-colors focus:outline-none"
                >
                   <span className="text-xs font-bold text-slate-500 text-right">
                     {user.name} <br/>
                     <span className="text-[10px] font-normal text-slate-400">{user.isAdmin ? 'Administrador' : 'Gestor'}</span>
                   </span>
                   <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-600 border-2 border-white shadow-md flex items-center justify-center text-white font-bold text-sm cursor-pointer hover:scale-105 transition-transform">
                      {user.name.charAt(0).toUpperCase()}
                   </div>
                </button>
                {isAvatarMenuOpen && renderDropdownMenu()}
              </div>
            </header>

            {/* Main Content Area - WRAPPED IN DRAG SCROLL */}
            <main className="flex-1 overflow-hidden bg-slate-50/50 relative">
               <DragScrollContainer className="h-full w-full">
                  {renderContent()}
               </DragScrollContainer>
            </main>
          </div>

          {/* Settings Modal */}
          {isSettingsOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4">
               <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 transform transition-all scale-100 relative">
                  
                  {/* Botão de Histórico */}
                  <button 
                    onClick={() => setShowHistoryModal(true)}
                    className="absolute top-6 right-12 text-blue-500 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 p-2 rounded-lg transition-colors text-xs font-bold flex items-center gap-1"
                    title="Ver histórico de alterações"
                  >
                    <i className="fa-solid fa-clock-rotate-left"></i> Histórico
                  </button>

                  <div className="flex justify-between items-center mb-6">
                     <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                        <i className="fa-solid fa-user-gear text-blue-600"></i> Configurações da Conta
                     </h3>
                     <button onClick={() => setIsSettingsOpen(false)} className="text-slate-400 hover:text-red-500">
                        <i className="fa-solid fa-times text-xl"></i>
                     </button>
                  </div>
                  
                  <div className="space-y-6">
                     
                     {/* Username Section */}
                     <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                        <div className="flex items-center gap-4">
                           <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xl font-bold flex-shrink-0">
                              {user.name.charAt(0).toUpperCase()}
                           </div>
                           <div className="flex-1 min-w-0">
                              <p className="text-xs text-slate-400 uppercase font-bold">Usuário Atual</p>
                              {isEditingName ? (
                                 <div className="flex items-center gap-2 mt-1">
                                    <input 
                                      type="text" 
                                      value={editNameValue}
                                      onChange={(e) => setEditNameValue(e.target.value)}
                                      className="w-full px-2 py-1 text-sm border border-blue-300 rounded"
                                      autoFocus
                                    />
                                    <button onClick={handleSaveNewName} className="w-7 h-7 bg-green-500 text-white rounded flex justify-center items-center hover:bg-green-600"><i className="fa-solid fa-check text-xs"></i></button>
                                    <button onClick={() => setIsEditingName(false)} className="w-7 h-7 bg-slate-200 text-slate-500 rounded flex justify-center items-center hover:bg-slate-300"><i className="fa-solid fa-times text-xs"></i></button>
                                 </div>
                              ) : (
                                 <div className="flex items-center gap-2 group">
                                    <p className="font-bold text-slate-800 text-lg truncate">{user.name}</p>
                                    <button 
                                      onClick={nameCooldown.canChange ? handleStartEditName : undefined} 
                                      className={`text-sm transition-colors ${nameCooldown.canChange ? 'text-slate-300 hover:text-blue-600 cursor-pointer' : 'text-slate-200 cursor-not-allowed'}`}
                                      disabled={!nameCooldown.canChange}
                                    >
                                      <i className="fa-solid fa-pen-to-square"></i>
                                    </button>
                                 </div>
                              )}
                           </div>
                        </div>
                        {/* Cooldown Warning Name */}
                        {!nameCooldown.canChange && (
                           <div className="mt-2 text-[10px] text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-100 flex items-center gap-1 font-bold">
                              <i className="fa-solid fa-clock"></i>
                              Próxima troca em {nameCooldown.daysRemaining} dias.
                           </div>
                        )}
                     </div>

                     {/* NOVO: User ID Display (Read-Only) */}
                     {currentUserRecord && (
                        <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center justify-between">
                           <div>
                              <p className="text-xs text-slate-400 uppercase font-bold">ID do Usuário</p>
                              <p className="text-xs font-mono text-slate-600 mt-0.5">{currentUserRecord.deviceId}</p>
                           </div>
                           <button 
                              onClick={() => {
                                 navigator.clipboard.writeText(currentUserRecord.deviceId);
                                 alert("ID copiado!");
                              }}
                              className="text-slate-400 hover:text-blue-500 transition-colors p-2"
                              title="Copiar ID"
                           >
                              <i className="fa-regular fa-copy"></i>
                           </button>
                        </div>
                     )}

                     {/* Password Section */}
                     <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2">Alterar Senha</label>
                        {!passCooldown.canChange ? (
                           <div className="p-4 bg-red-50 border border-red-100 rounded-lg text-red-600 text-xs font-bold flex items-center justify-center gap-2">
                              <i className="fa-solid fa-lock"></i>
                              Alteração bloqueada. Aguarde {passCooldown.daysRemaining} dias.
                           </div>
                        ) : (
                           <div className="space-y-3">
                              <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Nova Senha" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                              <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirmar" class="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                           </div>
                        )}
                     </div>

                     {/* Actions */}
                     <div className="flex gap-3 mt-6">
                        <button onClick={() => setIsSettingsOpen(false)} className="flex-1 py-2.5 bg-slate-100 text-slate-600 font-bold rounded-lg hover:bg-slate-200 transition-colors">Cancelar</button>
                        <button 
                           onClick={handleSavePassword} 
                           disabled={!passCooldown.canChange || !newPassword}
                           className={`flex-1 py-2.5 font-bold rounded-lg transition-colors text-white shadow-md
                              ${(!passCooldown.canChange || !newPassword) ? 'bg-slate-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}
                           `}
                        >
                           Salvar Senha
                        </button>
                     </div>
                  </div>
               </div>
            </div>
          )}

          {/* User History Modal */}
          {showHistoryModal && currentUserRecord && (
             <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in p-4">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6 max-h-[80vh] flex flex-col">
                   <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-2">
                      <h3 className="text-lg font-bold text-slate-800">Seu Histórico de Alterações</h3>
                      <button onClick={() => setShowHistoryModal(false)} className="text-slate-400 hover:text-red-500">
                         <i className="fa-solid fa-times"></i>
                      </button>
                   </div>
                   <div className="flex-1 overflow-y-auto custom-scrollbar">
                      {currentUserRecord.changeHistory && currentUserRecord.changeHistory.length > 0 ? (
                         <div className="space-y-2">
                            {currentUserRecord.changeHistory.slice().reverse().map(log => (
                               <div key={log.id} className="p-3 border border-slate-200 rounded-lg bg-slate-50 flex items-start gap-3">
                                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs shadow-sm flex-shrink-0
                                     ${log.type === 'USERNAME_CHANGE' ? 'bg-blue-500' : 'bg-purple-500'}
                                  `}>
                                     <i className={`fa-solid ${log.type === 'USERNAME_CHANGE' ? 'fa-user' : 'fa-key'}`}></i>
                                  </div>
                                  <div>
                                     <p className="text-xs font-bold text-slate-700 uppercase">
                                        {log.type === 'USERNAME_CHANGE' ? 'Nome Alterado' : 'Senha Alterada'}
                                     </p>
                                     <p className="text-xs text-slate-500 mt-0.5">
                                        {new Date(log.timestamp).toLocaleString('pt-BR')}
                                     </p>
                                     {log.type === 'USERNAME_CHANGE' && log.oldValue && (
                                        <p className="text-[10px] text-slate-400 mt-1">
                                           De: <b>{log.oldValue}</b> Para: <b>{log.newValue}</b>
                                        </p>
                                     )}
                                  </div>
                               </div>
                            ))}
                         </div>
                      ) : (
                         <p className="text-center text-slate-400 text-sm py-10">Nenhuma alteração registrada.</p>
                      )}
                   </div>
                </div>
             </div>
          )}

        </div>
      </div>
    </DialogProvider>
  );
};

export default App;
