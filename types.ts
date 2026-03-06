
// Definição das fases do projeto
export enum ProjectPhaseStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED'
}

export interface ProjectPhase {
  id: number;
  title: string;
  description: string;
  details: string[];
  status: ProjectPhaseStatus;
  icon: string;
}

// Fase 2: Estrutura Organizacional
export interface Branch {
  id: string;
  name: string;
  code: string;
  city: string;
  active: boolean;
}

export interface Department {
  id: string;
  branchId: string;
  name: string;
  color: string;
}

// Fase 4: DNA da Escala
export interface DayType {
  id: string;
  name: string; // Trabalho, Folga, Férias, Atestado
  code?: string; // NOVO: Sigla personalizada (Ex: FE, AT, CGR)
  color: string; // Hex ou Tailwind class
  isOffDay: boolean; // Se conta como folga para calculos
}

export interface WorkShift {
  id: string;
  name: string; // Manhã A, Tarde B
  code: string; // M1, T1, N1
  startTime: string; // "08:00"
  endTime: string; // "17:00"
  // NOVOS CAMPOS DE INTERVALO
  breakStartTime?: string; // "12:00"
  breakDuration?: number; // minutos (ex: 60)
  // NOVOS CAMPOS DE COR
  backgroundColor?: string; // Hex code ex: #2563eb
  textColor?: string;       // Hex code ex: #ffffff
}

export interface ShiftRule {
  id: string;
  name: string; // Ex: 5x1, 6x1
  workDays: number;
  offDays: number;
  
  // ROTAÇÃO / RODÍZIO
  rotationEnabled?: boolean;
  rotationHours?: number; // Ex: 8 (Pula 8 horas a frente)
  rotationTrigger?: 'AFTER_CYCLE' | 'EVERY_15_DAYS' | 'MONTHLY_FIXED' | 'YEARLY_FIXED';
  rotationDay?: number; // Dia do mês (para MONTHLY/YEARLY) ou Dia do Ano

  // REGRAS DE BLOQUEIO E RECUO (Personalizado)
  blockedWeekDays?: number[]; // [0, 6] para Dom, Sáb. Se vazio, sem bloqueio.
  fallbackPattern?: number[]; // [1] (Volta 1 dia), [2, 3] (Revezamento: volta 2, depois 3)
}

// Fase 5: Motor de Cálculo
export interface ScheduleConfig {
  ruleId: string;
  shiftId: string;
  startDate: string; // Data "Pivô" onde o ciclo inicia (Dia 1 de trabalho)
  customCode?: string; // NOVO: Sigla personalizada (Ex: M1, A1)
}

// Sobrescrita manual para um dia específico na Matrix
export interface ManualOverride {
  id: string;
  employeeId: string;
  date: string;
  // Expandido com TRAINING e COMPENSATORY
  type: 'WORK' | 'OFF' | 'VACATION' | 'SICK' | 'LICENSE' | 'TRAINING' | 'COMPENSATORY'; 
  shiftId?: string; // Se for WORK, qual turno
  overrideColor?: string; // Cor opcional para overrides de ausência
  isBankPayment?: boolean; // NOVO: Indica se essa folga manual é pagamento de banco
  paidForDate?: string; // NOVO: Data do crédito que está sendo pago (Referência)
}

// NOVO: Horas Extras Manuais na Matrix
export interface DayExtra {
  id: string;
  employeeId: string;
  date: string;
  minutes: number;
}

export interface DailyStatus {
  date: string;
  type: 'WORK' | 'OFF' | 'VACATION' | 'ABSENCE';
  description: string; // "Trabalho", "Folga"
  color: string; // Pode ser Class Tailwind ou HEX
  textColor?: string; // NOVO: Cor do texto (HEX)
  shiftCode?: string;
  shiftTime?: string;
  // Detalhes do Turno para Exportação
  breakStartTime?: string;
  breakDuration?: number;
  // Flags
  isSwap?: boolean; // Novo: Indica se é fruto de uma troca
  swapPartnerId?: string; // NOVO FASE 3: ID de quem trocou
  swapLinkedDate?: string; // NOVO FASE 3: Data original da troca (se cruzada)
  isManual?: boolean; // Novo: Indica se foi editado manualmente na matrix
  isBankPayment?: boolean; // Novo: Indica pagamento de banco
  isBlockedWork?: boolean; // NOVO: Indica se é um dia trabalhado por bloqueio (Sáb/Dom) que gerou crédito
  extraMinutes?: number; // NOVO: Minutos extras manuais
}

// Ajuste Manual de Banco de Horas (Fase 3 - Banco)
export interface TimeBankAdjustment {
  id: string;
  employeeId: string;
  date: string; // Data de referência (geralmente YYYY-MM-01 do mês do banco ou data específica)
  minutes: number; // Positivo (Crédito) ou Negativo (Débito)
  reason: string;
  createdAt: string;
}

// Fase 8: Gestão de Ausências
export interface Absence {
  id: string;
  startDate: string;
  endDate: string;
  // Expandido com TRAINING e COMPENSATORY
  type: 'VACATION' | 'SICK' | 'PERSONAL' | 'TRAINING' | 'COMPENSATORY' | 'OTHER';
  note: string;
  color?: string; // NOVO: Cor personalizada
}

// Fase 9: Trocas e Conflitos
export interface ShiftExchange {
  id: string;
  date: string; // Data original do Requester
  targetDate?: string; // NOVO: Data original do Target (se for troca em dias diferentes)
  requesterId: string;
  targetId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  note?: string;
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  messages: string[];
  severity: 'INFO' | 'WARNING' | 'ERROR';
}

// Fase 10: AI Copilot
export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
  isError?: boolean;
}

// Fase 3: Gestão de Pessoas
export interface Employee {
  id: string;
  name: string;
  role: string; // Ex: Enfermeiro, Segurança
  departmentId: string; // FK para Department
  hireDate: string;
  email: string;
  phone?: string; // NOVO: Campo de Telefone/WhatsApp
  avatarUrl?: string; // Pode ser URL (DiceBear) ou Base64 (Gemini)
  active: boolean;
  scheduleConfig?: ScheduleConfig; // Adicionado na Fase 5
  absences?: Absence[]; // Adicionado na Fase 8
}

// --- NOVOS TIPOS PARA AUTH & SECURITY ---

export interface UserSession {
  name: string;
  isAdmin: boolean;
  loginTime: number;
}

export interface LicenseHistoryItem {
  key: string;
  type: 'ANNUAL' | 'LIFETIME' | 'TRIAL';
  activatedAt: string;
}

export interface LicenseData {
  isActive: boolean;
  key: string;
  activationDate: string;
  type: 'FREE' | 'ANNUAL' | 'LIFETIME' | 'TRIAL';
  expirationDate?: string; // NOVO: Data de expiração para planos anuais
}

// NOVO: Log de alterações de conta
export interface UserChangeLog {
  id: string;
  type: 'USERNAME_CHANGE' | 'PASSWORD_CHANGE';
  oldValue?: string; // Opcional (para senha não salvamos o valor antigo inseguro, apenas log)
  newValue?: string; // Mascarado para senha
  timestamp: string;
  changedBy: string; // "Usuario" ou "Admin"
}

export interface GlobalUserRecord {
  username: string; // ID único
  password?: string; // NOVO: Senha do usuário (opcional)
  isAdmin: boolean;
  isBanned: boolean; // NOVO: Controle de Banimento
  lastLogin: string;
  deviceId: string;
  currentLicense: LicenseData;
  licenseHistory: LicenseHistoryItem[]; // NOVO: Histórico de ativações
  
  // NOVOS CAMPOS DE SEGURANÇA
  lastUsernameChange?: string; // ISO Date
  lastPasswordChange?: string; // ISO Date
  changeHistory: UserChangeLog[];
}

export interface BackupMetadata {
  deviceId: string;
  restoreCount: number;
  lastRestore: string;
}
