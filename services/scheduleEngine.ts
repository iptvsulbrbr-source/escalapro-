
import { Employee, ShiftRule, WorkShift, DailyStatus, DayType, ScheduleConfig, Absence, ShiftExchange, ManualOverride } from '../types';

/**
 * MOTOR DE CÁLCULO DE ESCALAS (CORE)
 * Responsável por projetar o status de qualquer funcionário em qualquer data.
 */

// Helper seguro para criar data local sem influência de UTC (YYYY-MM-DD)
const parseLocalDate = (dateStr: string): Date => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d); // Cria data à meia-noite local
};

const getDaysDiff = (start: Date, target: Date): number => {
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.floor((target.getTime() - start.getTime()) / oneDay);
};

// Helper para somar horas a um horário "HH:mm"
const addHoursToTime = (time: string, hoursToAdd: number): string => {
  const [h, m] = time.split(':').map(Number);
  let newH = (h + hoursToAdd) % 24;
  if (newH < 0) newH += 24; 
  return `${newH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

// Helper para determinar período do dia se não houver turno cadastrado
const getPeriodName = (time: string): string => {
  const hour = parseInt(time.split(':')[0]);
  if (hour >= 5 && hour < 12) return 'Manhã';
  if (hour >= 12 && hour < 18) return 'Tarde';
  if (hour >= 18 && hour < 22) return 'Noite';
  return 'Madrugada';
};

// Internal function to calculate BASE status without swaps
export const calculateBaseStatus = (
  dateStr: string,
  config: ScheduleConfig | undefined,
  rules: ShiftRule[],
  shifts: WorkShift[],
  dayTypes: DayType[]
): DailyStatus => {
  const targetDate = parseLocalDate(dateStr);
  const myDayOfWeek = targetDate.getDay(); 
  
  const colorWork = dayTypes.find(d => !d.isOffDay)?.color || 'bg-blue-500';
  const colorOff = dayTypes.find(d => d.name === 'Folga')?.color || 'bg-slate-300';

  if (!config || !config.ruleId || !config.startDate) {
    return { date: dateStr, type: 'OFF', description: 'N/D', color: 'bg-slate-100 text-slate-400' };
  }

  const rule = rules.find(r => r.id === config.ruleId);
  // IMPORTANTE: Busca o turno configurado explicitamente no cadastro do usuário
  const baseShift = shifts.find(s => s.id === config.shiftId);

  if (!rule) return { date: dateStr, type: 'OFF', description: 'Erro', color: 'bg-red-100' };

  const startDate = parseLocalDate(config.startDate);
  const diff = getDaysDiff(startDate, targetDate);

  if (diff < 0) return { date: dateStr, type: 'OFF', description: 'Pré', color: 'bg-slate-50' };

  const cycleLength = rule.workDays + rule.offDays;
  const positionInCycle = diff % cycleLength;
  const isMathematicallyWork = positionInCycle < rule.workDays;

  // --- LÓGICA AVANÇADA: DIAS BLOQUEADOS ---
  let isEffectiveWork = isMathematicallyWork;
  let isBlockedWork = false; 
  
  const isBlocked = rule.blockedWeekDays && rule.blockedWeekDays.includes(myDayOfWeek);

  if (rule.blockedWeekDays && rule.blockedWeekDays.length > 0) {
    if (!isMathematicallyWork && isBlocked) {
       isEffectiveWork = true;
       isBlockedWork = true; 
    }
  }

  // --- RENDERIZAÇÃO FINAL ---

  if (isEffectiveWork) {
    // DIA DE TRABALHO
    
    // 1. Usa os dados do turno configurado (baseShift)
    let finalShiftCode = baseShift ? baseShift.code : (config.customCode || 'T');
    let finalShiftName = baseShift ? baseShift.name : 'Trabalho';
    let startTime = baseShift ? baseShift.startTime : '08:00';
    let endTime = baseShift ? baseShift.endTime : '17:00';
    
    let finalBgColor = baseShift?.backgroundColor || colorWork;
    let finalTextColor = baseShift?.textColor || '#ffffff';

    // --- LÓGICA DE ROTAÇÃO (RODÍZIO) ---
    if (rule.rotationEnabled && rule.rotationHours && baseShift) {
      let rotationsCount = 0;

      if (rule.rotationTrigger === 'AFTER_CYCLE') {
        rotationsCount = Math.floor(diff / cycleLength);
      } else if (rule.rotationTrigger === 'EVERY_15_DAYS') {
        rotationsCount = Math.floor(diff / 15);
      } else if (rule.rotationTrigger === 'MONTHLY_FIXED' && rule.rotationDay) {
         const startMonth = startDate.getMonth() + (startDate.getFullYear() * 12);
         const targetMonth = targetDate.getMonth() + (targetDate.getFullYear() * 12);
         let monthsDiff = targetMonth - startMonth;
         if (targetDate.getDate() < rule.rotationDay) monthsDiff--; 
         rotationsCount = Math.max(0, monthsDiff);
      }

      if (rotationsCount > 0) {
        const totalHoursToAdd = rotationsCount * rule.rotationHours;
        const newStartTime = addHoursToTime(baseShift.startTime, totalHoursToAdd);
        
        // Tenta achar um turno existente com esse horário para pegar a cor/sigla correta
        const existingShift = shifts.find(s => s.startTime === newStartTime);

        if (existingShift) {
           finalShiftCode = existingShift.code;
           finalShiftName = existingShift.name;
           startTime = existingShift.startTime;
           endTime = existingShift.endTime;
           finalBgColor = existingShift.backgroundColor || finalBgColor;
           finalTextColor = existingShift.textColor || finalTextColor;
        } else {
           // Se não achar, calcula matematicamente
           startTime = newStartTime;
           const [origH, origM] = baseShift.startTime.split(':').map(Number);
           const [origEndH, origEndM] = baseShift.endTime.split(':').map(Number);
           let durationMinutes = (origEndH * 60 + origEndM) - (origH * 60 + origM);
           if (durationMinutes < 0) durationMinutes += 24 * 60;
           
           const [newStartH, newStartM] = newStartTime.split(':').map(Number);
           let newEndTotalMinutes = (newStartH * 60 + newStartM) + durationMinutes;
           const newEndH = Math.floor(newEndTotalMinutes / 60) % 24;
           const newEndM = newEndTotalMinutes % 60;
           endTime = `${newEndH.toString().padStart(2, '0')}:${newEndM.toString().padStart(2, '0')}`;

           finalShiftName = getPeriodName(startTime);
           finalShiftCode = `${parseInt(startTime)}h`; 
        }
      }
    }

    const finalShiftTime = `${startTime} - ${endTime}`;

    return {
      date: dateStr,
      type: 'WORK',
      description: finalShiftName,
      shiftCode: finalShiftCode,
      shiftTime: finalShiftTime,
      color: finalBgColor,
      textColor: finalTextColor,
      isBlockedWork: isBlockedWork,
      breakStartTime: baseShift?.breakStartTime,
      breakDuration: baseShift?.breakDuration
    };
  } else {
    // DIA DE FOLGA
    return { 
      date: dateStr, 
      type: 'OFF', 
      description: 'Folga', 
      color: colorOff 
    };
  }
};

/**
 * Calcula o status de um dia específico para um funcionário.
 * Pipeline: Manual Override > Ausências > Trocas > Escala Base
 */
export const calculateDayStatus = (
  dateStr: string,
  config: ScheduleConfig | undefined,
  absences: Absence[] | undefined,
  rules: ShiftRule[],
  shifts: WorkShift[],
  dayTypes: DayType[],
  exchanges: ShiftExchange[] = [], 
  employeeId?: string,
  overrides: ManualOverride[] = [],
  allEmployees?: Employee[] 
): DailyStatus => {
  
  const colorWork = dayTypes.find(d => !d.isOffDay)?.color || 'bg-blue-500';
  const colorOff = dayTypes.find(d => d.name === 'Folga')?.color || 'bg-slate-300';

  // 1. STATUS BASE DO SISTEMA (Fundamental para saber o turno original)
  const baseSystemStatus = calculateBaseStatus(dateStr, config, rules, shifts, dayTypes);

  // 0. PRIORIDADE ABSOLUTA: OVERRIDE MANUAL
  if (employeeId && overrides.length > 0) {
    const override = overrides.find(o => o.employeeId === employeeId && o.date === dateStr);
    if (override) {
      let isRedundant = false;
      if (override.type === 'OFF' && !override.isBankPayment && baseSystemStatus.type === 'OFF') isRedundant = true;
      if (override.type === 'WORK' && override.shiftId) {
         const shift = shifts.find(s => s.id === override.shiftId);
         if (baseSystemStatus.type === 'WORK' && shift && shift.code === baseSystemStatus.shiftCode) isRedundant = true;
      }
      if (isRedundant) return baseSystemStatus;

      // Renderiza Override...
      if (override.type === 'OFF') {
        return {
          date: dateStr, type: 'OFF', description: override.isBankPayment ? 'Pgto Banco' : 'Folga (Manual)',
          color: override.isBankPayment ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : colorOff,
          isManual: true, isBankPayment: override.isBankPayment
        };
      } else if (override.type === 'WORK') {
        const shift = shifts.find(s => s.id === override.shiftId);
        return {
          date: dateStr, type: 'WORK', description: shift ? shift.name : 'Extra',
          shiftCode: shift?.code || 'EXT', shiftTime: shift ? `${shift.startTime} - ${shift.endTime}` : undefined,
          color: shift?.backgroundColor || colorWork, textColor: shift?.textColor || '#ffffff', isManual: true
        };
      } else {
        let sigla = 'OUT', desc = 'Ausência', defaultColor = 'bg-gray-400 text-white';
        if (override.type === 'VACATION') { sigla = 'FE'; desc = 'Férias (Manual)'; defaultColor = 'bg-orange-100 text-orange-600 border border-orange-200'; }
        if (override.type === 'SICK') { sigla = 'AT'; desc = 'Atestado (Manual)'; defaultColor = 'bg-red-50 text-red-400 border border-red-200'; }
        return { date: dateStr, type: 'ABSENCE', description: desc, shiftCode: sigla, color: override.overrideColor || defaultColor, isManual: true };
      }
    }
  }

  // 1. PRIORIDADE ALTA: Ausências
  if (absences && absences.length > 0) {
    const activeAbsence = absences.find(a => {
      const start = parseLocalDate(a.startDate);
      const end = parseLocalDate(a.endDate);
      const target = parseLocalDate(dateStr);
      return target >= start && target <= end;
    });

    if (activeAbsence) {
      const tagConfig = dayTypes.find(dt => dt.name === activeAbsence.type);
      return { 
        date: dateStr, type: tagConfig?.name === 'Férias' ? 'VACATION' : 'ABSENCE', 
        description: tagConfig?.name || activeAbsence.type, 
        color: activeAbsence.color || tagConfig?.color || 'bg-purple-100 text-purple-600', 
        shiftCode: tagConfig?.code || 'AU'
      };
    }
  }

  // 2. VERIFICA TROCAS (SWAPS) - CORREÇÃO DE LÓGICA DE DATA
  if (employeeId && exchanges.length > 0) {
    const activeSwap = exchanges.find(e => {
        if (e.status !== 'APPROVED') return false;
        
        // Verifica se sou o REQUERENTE nesta data
        const isRequesterMatch = e.requesterId === employeeId && e.date === dateStr;
        
        // Verifica se sou o ALVO nesta data
        // Se targetDate existe (troca em dias diferentes), devo usar targetDate.
        // Se não existe (troca mesmo dia), uso date.
        const isTargetMatch = e.targetId === employeeId && (
           (e.targetDate && e.targetDate === dateStr) || 
           (!e.targetDate && e.date === dateStr)
        );

        return isRequesterMatch || isTargetMatch;
    });
    
    if (activeSwap) {
      // Quem é o parceiro?
      const partnerId = (activeSwap.requesterId === employeeId) ? activeSwap.targetId : activeSwap.requesterId;
      
      // Qual a data original "minha"?
      const isMyOriginalDate = (activeSwap.date === dateStr && activeSwap.requesterId === employeeId) || 
                               ((activeSwap.targetDate || activeSwap.date) === dateStr && activeSwap.targetId === employeeId);

      // Qual a data de referência do parceiro (O que eu vou "receber")
      // Se sou Requester (data 29), recebo status do Target (data 30)
      // Se sou Target (data 30), recebo status do Requester (data 29)
      
      let linkedDate = '';
      if (activeSwap.requesterId === employeeId) {
         linkedDate = activeSwap.targetDate || activeSwap.date;
      } else {
         linkedDate = activeSwap.date;
      }

      if (allEmployees) {
         const partner = allEmployees.find(e => e.id === partnerId);
         if (partner) {
            // Calcula o que o parceiro faria na data ligada.
            const partnerBaseStatus = calculateBaseStatus(linkedDate, partner.scheduleConfig, rules, shifts, dayTypes);
            
            // --- NOVA FORMATAÇÃO DE DESCRIÇÃO (F-MN) ---
            
            // 1. Minha sigla original (Antes da troca)
            const myOriginalCode = baseSystemStatus.type === 'OFF' ? 'F' : (baseSystemStatus.shiftCode || 'T');
            
            // 2. Sigla do parceiro (O que eu recebi)
            const partnerReceivedCode = partnerBaseStatus.type === 'OFF' ? 'F' : (partnerBaseStatus.shiftCode || 'T');
            
            // 3. Monta string APENAS com a transformação: (ORIGEM-DESTINO)
            // O nome do parceiro é adicionado via 'swapPartnerId' no front-end (Badge Azul)
            const description = `(${myOriginalCode}-${partnerReceivedCode})`;
            
            // Determina a cor visual (Eu assumo a cor do turno do parceiro)
            const color = partnerBaseStatus.type === 'WORK' 
               ? partnerBaseStatus.color 
               : 'bg-slate-200 text-slate-500 border-dashed border-slate-400';

            return {
               date: dateStr,
               type: partnerBaseStatus.type, // Assumo o tipo do parceiro (WORK ou OFF)
               description: description,
               shiftCode: partnerBaseStatus.shiftCode, // Assumo a sigla do parceiro (Ex: MN, NT)
               shiftTime: partnerBaseStatus.shiftTime, // Assumo o horário do parceiro
               color: color,
               textColor: partnerBaseStatus.textColor,
               isSwap: true,
               swapPartnerId: partnerId,
               swapLinkedDate: linkedDate,
               breakStartTime: partnerBaseStatus.breakStartTime,
               breakDuration: partnerBaseStatus.breakDuration
            };
         }
      }
    }
  }

  // 3. CALCULO BASE NORMAL
  return baseSystemStatus;
};

export const generatePreview = (
  startDateStr: string,
  days: number,
  config: ScheduleConfig,
  rules: ShiftRule[],
  shifts: WorkShift[],
  dayTypes: DayType[],
  absences: Absence[] = [],
  exchanges: ShiftExchange[] = [],
  employeeId?: string
): DailyStatus[] => {
  const result: DailyStatus[] = [];
  const start = parseLocalDate(startDateStr);

  for (let i = 0; i < days; i++) {
    const current = new Date(start);
    current.setDate(start.getDate() + i);
    const isoDate = current.toISOString().split('T')[0];
    result.push(calculateDayStatus(isoDate, config, absences, rules, shifts, dayTypes, exchanges, employeeId));
  }
  return result;
};

export interface BankResult {
  idealOffs: number;
  realOffs: number;
  balance: number;
}

export const calculateMonthlyBank = (
  employee: Employee,
  monthDate: Date,
  rules: ShiftRule[],
  shifts: WorkShift[],
  dayTypes: DayType[],
  exchanges: ShiftExchange[],
  overrides: ManualOverride[],
  allEmployees?: Employee[] 
): BankResult => {
  if (!employee.scheduleConfig || !employee.scheduleConfig.ruleId || !employee.scheduleConfig.startDate) {
    return { idealOffs: 0, realOffs: 0, balance: 0 };
  }

  const rule = rules.find(r => r.id === employee.scheduleConfig?.ruleId);
  if (!rule) return { idealOffs: 0, realOffs: 0, balance: 0 };

  const startOfMonth = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
  const endOfMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0);
  const contractStartDate = parseLocalDate(employee.scheduleConfig.startDate);

  let idealOffs = 0;
  let realOffs = 0;

  for (let d = new Date(startOfMonth); d <= endOfMonth; d.setDate(d.getDate() + 1)) {
    const dateStr = d.toISOString().split('T')[0];
    const targetDate = parseLocalDate(dateStr);

    if (targetDate.getTime() < contractStartDate.getTime()) continue;

    // IDEAL
    const diff = Math.floor((targetDate.getTime() - contractStartDate.getTime()) / (1000 * 60 * 60 * 24));
    if (diff >= 0) {
      const cycleLength = rule.workDays + rule.offDays;
      const positionInCycle = diff % cycleLength;
      if (positionInCycle >= rule.workDays) idealOffs++;
    }

    // REAL (Passando allEmployees para considerar trocas)
    const status = calculateDayStatus(
      dateStr, employee.scheduleConfig, employee.absences, rules, shifts, dayTypes, exchanges, employee.id, overrides, allEmployees
    );

    if (status.type === 'OFF') realOffs++;
  }
  
  return { idealOffs, realOffs, balance: idealOffs - realOffs };
};

export interface BankCredit {
  date: string;
  reason: 'BLOCKED_DAY' | 'SWAP_EXTRA';
  description: string;
}

export const getAvailableBankCredits = (
  employee: Employee,
  rules: ShiftRule[],
  shifts: WorkShift[],
  dayTypes: DayType[],
  exchanges: ShiftExchange[],
  limitDate: Date 
): BankCredit[] => {
  if (!employee.scheduleConfig || !employee.scheduleConfig.startDate) return [];

  const credits: BankCredit[] = [];
  const startDate = parseLocalDate(employee.scheduleConfig.startDate);
  const loopDate = new Date(startDate);
  let safeCount = 0;

  while (loopDate <= limitDate && safeCount < 365) {
    const dateStr = loopDate.toISOString().split('T')[0];
    const baseStatus = calculateBaseStatus(dateStr, employee.scheduleConfig, rules, shifts, dayTypes);
    
    if (baseStatus.isBlockedWork) {
      credits.push({ date: dateStr, reason: 'BLOCKED_DAY', description: `Escala (Bloqueio ${baseStatus.date.split('-').reverse().slice(0,2).join('/')})` });
    }

    // Verifica Crédito por Troca (Trabalhou em dia que seria folga base)
    // Mesma lógica de correção de data aqui
    const activeSwap = exchanges.find(e => {
        if (e.status !== 'APPROVED') return false;
        const isRequester = e.requesterId === employee.id && e.date === dateStr;
        const isTarget = e.targetId === employee.id && (e.targetDate ? e.targetDate === dateStr : e.date === dateStr);
        return isRequester || isTarget;
    });

    if (activeSwap) {
       // Se base era OFF e virou WORK pela troca
       if (baseStatus.type === 'OFF' && !baseStatus.isBlockedWork) {
          credits.push({ date: dateStr, reason: 'SWAP_EXTRA', description: `Troca (${dateStr.split('-').reverse().slice(0,2).join('/')})` });
       }
    }

    loopDate.setDate(loopDate.getDate() + 1);
    safeCount++;
  }

  return credits.reverse();
};
