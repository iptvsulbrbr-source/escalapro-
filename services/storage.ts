
import { UserSession, LicenseData, BackupMetadata, GlobalUserRecord, LicenseHistoryItem, UserChangeLog } from '../types';

/**
 * Serviço de Persistência Local (Simulando Banco de Dados)
 * Utiliza localStorage para manter os dados entre recargas.
 * AGORA COM SUPORTE MULTI-USUÁRIO (Isolamento de Dados).
 */

const KEYS = {
  BRANCHES: 'escala_pro_branches',
  DEPARTMENTS: 'escala_pro_departments',
  EMPLOYEES: 'escala_pro_employees',
  DAY_TYPES: 'escala_pro_day_types',
  WORK_SHIFTS: 'escala_pro_work_shifts',
  SHIFT_RULES: 'escala_pro_shift_rules',
  EXCHANGES: 'escala_pro_exchanges',
  MANUAL_OVERRIDES: 'escala_pro_manual_overrides',
  DAY_EXTRAS: 'escala_pro_day_extras', // NOVO: Horas extras manuais
  TIME_BANK_ADJUSTMENTS: 'escala_pro_time_bank_adjustments', 
  // SECURITY & SYSTEM
  USER_SESSION: 'escala_pro_user_session', 
  LICENSE: 'escala_pro_license',
  BACKUP_META: 'escala_pro_backup_meta',
  DEVICE_ID: 'escala_pro_device_id',
  // GLOBAL CONTROLS (Server Simulation)
  GLOBAL_USED_KEYS: 'escala_pro_global_used_keys', 
  GLOBAL_USERS_DB: 'escala_pro_global_users_db' 
};

/**
 * Helper para normalizar nomes de usuário em prefixos de chave segura.
 */
const normalizePrefix = (name: string): string => {
  if (!name) return '';
  return name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') + '_';
}

/**
 * Recupera o prefixo do usuário atual para isolar os dados.
 */
const getCurrentUserPrefix = (): string => {
  try {
    const sessionData = localStorage.getItem(KEYS.USER_SESSION);
    if (!sessionData) return '';
    const session = JSON.parse(sessionData);
    if (!session || !session.name) return '';
    return normalizePrefix(session.name);
  } catch (e) {
    return '';
  }
};

/**
 * Gera a chave real de armazenamento.
 */
const getRealKey = (key: string): string => {
  if (key === KEYS.USER_SESSION || key === KEYS.GLOBAL_USED_KEYS || key === KEYS.GLOBAL_USERS_DB) return key;
  return getCurrentUserPrefix() + key;
};

// Generic Helper com Isolamento
const get = <T>(key: string): T[] => {
  try {
    const realKey = getRealKey(key);
    const data = localStorage.getItem(realKey);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error(`Erro ao ler ${key}`, e);
    return [];
  }
};

const save = <T>(key: string, data: T[]) => {
  try {
    const realKey = getRealKey(key);
    localStorage.setItem(realKey, JSON.stringify(data));
  } catch (e) {
    console.error(`Erro ao salvar ${key}`, e);
  }
};

// Branch Methods
export const getBranches = () => get<any>(KEYS.BRANCHES);
export const saveBranches = (branches: any[]) => save(KEYS.BRANCHES, branches);

// Department Methods
export const getDepartments = () => get<any>(KEYS.DEPARTMENTS);
export const saveDepartments = (departments: any[]) => save(KEYS.DEPARTMENTS, departments);

// Employee Methods
export const getEmployees = () => get<any>(KEYS.EMPLOYEES);
export const saveEmployees = (employees: any[]) => save(KEYS.EMPLOYEES, employees);

// Exchange Methods
export const getExchanges = () => get<any>(KEYS.EXCHANGES);
export const saveExchanges = (exchanges: any[]) => save(KEYS.EXCHANGES, exchanges);

// Manual Overrides Methods
export const getManualOverrides = () => get<any>(KEYS.MANUAL_OVERRIDES);
export const saveManualOverrides = (overrides: any[]) => save(KEYS.MANUAL_OVERRIDES, overrides);

// Day Extras Methods (NOVO)
export const getDayExtras = () => get<any>(KEYS.DAY_EXTRAS);
export const saveDayExtras = (extras: any[]) => save(KEYS.DAY_EXTRAS, extras);

// Time Bank Adjustments
export const getTimeBankAdjustments = () => get<any>(KEYS.TIME_BANK_ADJUSTMENTS);
export const saveTimeBankAdjustments = (adj: any[]) => save(KEYS.TIME_BANK_ADJUSTMENTS, adj);

// ... (Restante do arquivo permanece igual para sistema e backup)
export const getGlobalUsers = (): GlobalUserRecord[] => {
  const data = localStorage.getItem(KEYS.GLOBAL_USERS_DB);
  return data ? JSON.parse(data) : [];
};

export const updateGlobalUserRecord = (username: string, updates: Partial<GlobalUserRecord>) => {
  const users = getGlobalUsers();
  const index = users.findIndex(u => u.username === username);
  
  if (index >= 0) {
    const currentUser = users[index];
    users[index] = { 
      ...currentUser, 
      ...updates, 
      lastLogin: new Date().toISOString(),
      password: updates.password !== undefined ? updates.password : currentUser.password,
      // Preserva histórico se não vier no update
      changeHistory: updates.changeHistory || currentUser.changeHistory || [] 
    };
  } else {
    users.push({
      username,
      isAdmin: updates.isAdmin || false,
      isBanned: false,
      password: updates.password,
      lastLogin: new Date().toISOString(),
      deviceId: updates.deviceId || 'unknown',
      currentLicense: updates.currentLicense || { isActive: false, key: '', activationDate: '', type: 'FREE' },
      licenseHistory: updates.licenseHistory || [],
      changeHistory: []
    });
  }
  localStorage.setItem(KEYS.GLOBAL_USERS_DB, JSON.stringify(users));
};

// --- FUNÇÃO AUXILIAR DE SEGURANÇA ---
const COOLDOWN_DAYS = 7;

export const getCooldownStatus = (lastChangeDate?: string) => {
  if (!lastChangeDate) return { canChange: true, daysRemaining: 0 };
  
  const last = new Date(lastChangeDate).getTime();
  const now = Date.now();
  const diffMs = now - last;
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  
  if (diffDays >= COOLDOWN_DAYS) {
    return { canChange: true, daysRemaining: 0 };
  } else {
    return { canChange: false, daysRemaining: Math.ceil(COOLDOWN_DAYS - diffDays) };
  }
};

// NOVO: Permite ao Admin resetar o bloqueio
export const resetUserCooldown = (username: string, type: 'NAME' | 'PASSWORD') => {
  const users = getGlobalUsers();
  const index = users.findIndex(u => u.username === username);
  
  if (index >= 0) {
    if (type === 'NAME') {
      users[index].lastUsernameChange = undefined; // Reseta data
    } else {
      users[index].lastPasswordChange = undefined; // Reseta data
    }
    localStorage.setItem(KEYS.GLOBAL_USERS_DB, JSON.stringify(users));
  }
};

export const changeUserPassword = (username: string, newPassword?: string): { success: boolean, message?: string } => {
  const users = getGlobalUsers();
  const userIndex = users.findIndex(u => u.username === username);
  
  if (userIndex === -1) return { success: false, message: 'Usuário não encontrado.' };
  
  const user = users[userIndex];
  
  // Verifica Cooldown
  const status = getCooldownStatus(user.lastPasswordChange);
  if (!status.canChange) {
    return { success: false, message: `Aguarde ${status.daysRemaining} dias para alterar a senha novamente.` };
  }

  // Gera Log COM VALORES REAIS (conforme solicitado para o Admin ver)
  const log: UserChangeLog = {
    id: crypto.randomUUID(),
    type: 'PASSWORD_CHANGE',
    timestamp: new Date().toISOString(),
    changedBy: 'Usuario',
    oldValue: user.password || 'Sem Senha',
    newValue: newPassword || 'Senha Removida'
  };

  // Atualiza
  users[userIndex].password = newPassword;
  users[userIndex].lastPasswordChange = new Date().toISOString();
  users[userIndex].changeHistory = [...(user.changeHistory || []), log];

  localStorage.setItem(KEYS.GLOBAL_USERS_DB, JSON.stringify(users));
  return { success: true };
};

export const renameUser = (oldName: string, newName: string): { success: boolean, message?: string } => {
  const cleanOld = oldName.trim();
  const cleanNew = newName.trim();

  if (cleanOld === cleanNew) return { success: true };
  if (!cleanNew) return { success: false, message: 'Nome inválido.' };

  const users = getGlobalUsers();
  const userIndex = users.findIndex(u => u.username === cleanOld);
  
  if (userIndex === -1) return { success: false, message: 'Usuário não encontrado.' };
  const user = users[userIndex];

  // Verifica Cooldown
  const status = getCooldownStatus(user.lastUsernameChange);
  if (!status.canChange) {
    return { success: false, message: `Aguarde ${status.daysRemaining} dias para alterar o nome novamente.` };
  }
  
  if (users.some(u => u.username.toLowerCase() === cleanNew.toLowerCase())) {
    return { success: false, message: 'Este nome de usuário já está em uso.' };
  }

  // LOGICA DE MIGRAÇÃO
  const oldPrefix = normalizePrefix(cleanOld);
  const newPrefix = normalizePrefix(cleanNew);

  const keysToMove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(oldPrefix)) {
      keysToMove.push(key);
    }
  }

  keysToMove.forEach(oldKey => {
    const suffix = oldKey.substring(oldPrefix.length); 
    const newKey = newPrefix + suffix;
    const value = localStorage.getItem(oldKey);
    if (value !== null) {
      localStorage.setItem(newKey, value);
      localStorage.removeItem(oldKey);
    }
  });

  // Atualiza Registro do Usuário + Log
  const log: UserChangeLog = {
    id: crypto.randomUUID(),
    type: 'USERNAME_CHANGE',
    timestamp: new Date().toISOString(),
    changedBy: 'Usuario',
    oldValue: cleanOld,
    newValue: cleanNew
  };

  users[userIndex].username = cleanNew;
  users[userIndex].lastUsernameChange = new Date().toISOString();
  users[userIndex].changeHistory = [...(user.changeHistory || []), log];

  localStorage.setItem(KEYS.GLOBAL_USERS_DB, JSON.stringify(users));

  // Atualiza Sessão Atual
  const currentSession = getUserSession();
  if (currentSession && currentSession.name === cleanOld) {
    const updatedSession = { ...currentSession, name: cleanNew };
    saveUserSession(updatedSession);
  }

  return { success: true };
};

export const banUser = (username: string) => {
  const users = getGlobalUsers();
  const updated = users.map(u => u.username === username ? { ...u, isBanned: true } : u);
  localStorage.setItem(KEYS.GLOBAL_USERS_DB, JSON.stringify(updated));
};

export const unbanUser = (username: string) => {
  const users = getGlobalUsers();
  const updated = users.map(u => u.username === username ? { ...u, isBanned: false } : u);
  localStorage.setItem(KEYS.GLOBAL_USERS_DB, JSON.stringify(updated));
};

export const isUserBanned = (username: string): boolean => {
  const users = getGlobalUsers();
  const user = users.find(u => u.username === username);
  return user ? user.isBanned : false;
};

export const getRawDataForUser = (username: string) => {
  const prefix = normalizePrefix(username);
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(prefix)) {
       const val = localStorage.getItem(key);
       if(val) data[key] = val;
    }
  }
  return data;
};

export const getUserSession = (): UserSession | null => {
  const data = localStorage.getItem(KEYS.USER_SESSION);
  return data ? JSON.parse(data) : null;
};

export const saveUserSession = (session: UserSession | null) => {
  if (session) {
    localStorage.setItem(KEYS.USER_SESSION, JSON.stringify(session));
  } else {
    localStorage.removeItem(KEYS.USER_SESSION);
  }
};

export const getLicense = (): LicenseData => {
  const realKey = getRealKey(KEYS.LICENSE);
  const data = localStorage.getItem(realKey);
  return data ? JSON.parse(data) : { isActive: false, key: '', activationDate: '', type: 'FREE' };
};

export const saveLicense = (data: LicenseData) => {
  const realKey = getRealKey(KEYS.LICENSE);
  localStorage.setItem(realKey, JSON.stringify(data));

  const session = getUserSession();
  if (session) {
    const users = getGlobalUsers();
    const user = users.find(u => u.username === session.name);
    const history = user ? [...user.licenseHistory] : [];
    
    if (data.isActive && data.key) {
       if (!history.some(h => h.key === data.key)) {
         history.push({
           key: data.key,
           type: data.type as any,
           activatedAt: data.activationDate
         });
       }
    }

    updateGlobalUserRecord(session.name, {
      currentLicense: data,
      licenseHistory: history
    });
  }
};

interface UsedKeyRecord {
  key: string;
  usedBy: string; 
  usedAt: string;
}

export const isKeyAlreadyUsed = (keyToken: string): boolean => {
  const data = localStorage.getItem(KEYS.GLOBAL_USED_KEYS);
  const usedKeys: UsedKeyRecord[] = data ? JSON.parse(data) : [];
  return usedKeys.some(k => k.key === keyToken);
};

export const markKeyAsUsed = (keyToken: string, username: string) => {
  const data = localStorage.getItem(KEYS.GLOBAL_USED_KEYS);
  const usedKeys: UsedKeyRecord[] = data ? JSON.parse(data) : [];
  
  if (!usedKeys.some(k => k.key === keyToken)) {
    usedKeys.push({
      key: keyToken,
      usedBy: username,
      usedAt: new Date().toISOString()
    });
    localStorage.setItem(KEYS.GLOBAL_USED_KEYS, JSON.stringify(usedKeys));
  }
};

export const getDeviceId = (): string => {
  const realKey = getRealKey(KEYS.DEVICE_ID);
  let id = localStorage.getItem(realKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(realKey, id);
  }
  return id;
};

export const getBackupMetadata = (): BackupMetadata => {
  const realKey = getRealKey(KEYS.BACKUP_META);
  const data = localStorage.getItem(realKey);
  return data ? JSON.parse(data) : { deviceId: getDeviceId(), restoreCount: 0, lastRestore: '' };
};

export const incrementRestoreCount = () => {
  const meta = getBackupMetadata();
  const currentDevice = getDeviceId();
  const realKey = getRealKey(KEYS.BACKUP_META);
  
  const newMeta = {
    ...meta,
    restoreCount: meta.restoreCount + 1,
    lastRestore: new Date().toISOString(),
    deviceId: currentDevice 
  };
  localStorage.setItem(realKey, JSON.stringify(newMeta));
};

// --- FASE 4: DNA Methods ---

export const getDayTypes = () => {
  const data = get<any>(KEYS.DAY_TYPES);
  const defaults = [
      { id: '1', name: 'Trabalho', code: 'T', color: 'bg-blue-500', isOffDay: false },
      { id: '2', name: 'Folga', code: 'F', color: 'bg-slate-300', isOffDay: true },
      { id: '3', name: 'Férias', code: 'FE', color: 'bg-orange-400', isOffDay: true },
      { id: '4', name: 'Atestado', code: 'AT', color: 'bg-red-400', isOffDay: true },
      { id: '5', name: 'Treinamento', code: 'TR', color: 'bg-cyan-400', isOffDay: true },
      { id: '6', name: 'Licença', code: 'LC', color: 'bg-red-400', isOffDay: true },
  ];

  const missingDefaults = defaults.filter(def => !data.some(d => d.id === def.id));
  
  if (data.length === 0 || missingDefaults.length > 0) {
    const updated = [...data, ...missingDefaults];
    save(KEYS.DAY_TYPES, updated);
    return updated;
  }
  return data;
};
export const saveDayTypes = (types: any[]) => save(KEYS.DAY_TYPES, types);

export const getWorkShifts = () => {
  const data = get<any>(KEYS.WORK_SHIFTS);
  const defaults = [
      { id: '1', name: 'Manhã', code: 'MN', startTime: '07:00', endTime: '15:00', backgroundColor: '#3b82f6', textColor: '#ffffff' }, 
      { id: '2', name: 'Tarde', code: 'TR', startTime: '15:00', endTime: '23:00', backgroundColor: '#f59e0b', textColor: '#ffffff' }, 
      { id: '3', name: 'Noite', code: 'NT', startTime: '23:00', endTime: '07:00', backgroundColor: '#1e293b', textColor: '#ffffff' }, 
      { id: '4', name: 'Comercial', code: 'ADM', startTime: '08:00', endTime: '18:00', backgroundColor: '#10b981', textColor: '#ffffff' }, 
  ];

  const missingDefaults = defaults.filter(def => !data.some(d => d.id === def.id));

  if (data.length === 0 || missingDefaults.length > 0) {
    const updated = [...data, ...missingDefaults];
    save(KEYS.WORK_SHIFTS, updated);
    return updated;
  }
  return data;
};
export const saveWorkShifts = (shifts: any[]) => save(KEYS.WORK_SHIFTS, shifts);

export const getShiftRules = () => {
  const data = get<any>(KEYS.SHIFT_RULES);
  const defaults = [
      { id: '1', name: 'Escala 5x1', workDays: 5, offDays: 1 },
      { id: '2', name: 'Escala 6x1', workDays: 6, offDays: 1 },
      { id: '3', name: 'Escala 12x36', workDays: 1, offDays: 1 },
      { id: '4', name: 'Seg a Sex (ADM)', workDays: 5, offDays: 2 },
      { id: '5', name: 'Escala 6x2', workDays: 6, offDays: 2 },
      { id: '6', name: 'Escala 24x48', workDays: 1, offDays: 2 },
  ];

  const missingDefaults = defaults.filter(def => !data.some(d => d.id === def.id));

  if (data.length === 0 || missingDefaults.length > 0) {
    const updated = [...data, ...missingDefaults];
    save(KEYS.SHIFT_RULES, updated);
    return updated;
  }
  return data;
};
export const saveShiftRules = (rules: any[]) => save(KEYS.SHIFT_RULES, rules);
