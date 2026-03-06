
import React, { useState, useEffect } from 'react';
import { 
  getEmployees, getShiftRules, getWorkShifts, getDayTypes, 
  getExchanges, getManualOverrides, getLicense, 
  getTimeBankAdjustments, saveTimeBankAdjustments,
  getDayExtras 
} from '../services/storage';
import { exportTimeBankReport } from '../services/exportService';
import { calculateDayStatus, calculateBaseStatus } from '../services/scheduleEngine';
import { Employee, WorkShift, TimeBankAdjustment } from '../types';
import { LockOverlay } from '../components/LockOverlay';

// Interface detalhada do dia para exportação
export interface DailyTimeBankDetail {
  date: string;
  dayOfWeek: string;
  statusType: string; 
  description: string;
  shiftTime: string;
  breakStartTime?: string; 
  breakDuration?: number; 
  workedMinutes: number;
  balanceMinutes: number; 
  manualExtraMinutes: number; 
  isManual: boolean;
  // NOVO FASE 3: Detalhes de Troca para Exportação
  swapDetails?: string; 
}

// Interface para o relatório consolidado
export interface TimeBankRow {
  employee: Employee;
  expectedMinutes: number; 
  realizedMinutes: number; 
  extraMinutes: number; 
  adjustmentsMinutes: number;
  adjustmentsList: TimeBankAdjustment[]; 
  balanceMinutes: number; 
  formattedExpected: string;
  formattedRealized: string;
  formattedExtra: string; 
  formattedAdjustments: string;
  formattedBalance: string;
  isOverLimit: boolean;
  details: DailyTimeBankDetail[]; 
}

// Configuração de Visualização
interface ViewSettings {
  showExpected: boolean;
  showRealized: boolean;
  showExtra: boolean; 
  showAdjustments: boolean;
  showBalance: boolean;
}

// Configuração de Carga Fixa
interface TargetConfig {
  enabled: boolean;
  hours: number;
}

export const TimeBankView: React.FC = () => {
  const isPro = getLicense().isActive;

  // Estados de Dados
  const [employees, setEmployees] = useState<Employee[]>([]);
  
  // Filtros - Seleção de Pessoas
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [filterText, setFilterText] = useState('');

  // Filtros - Data
  const [dateMode, setDateMode] = useState<'MONTH' | 'CUSTOM'>('MONTH');
  const currentYear = new Date().getFullYear();
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(currentYear); // Inicializa com ano atual
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Configurações de View
  const [viewSettings, setViewSettings] = useState<ViewSettings>({
    showExpected: true, 
    showRealized: true, 
    showExtra: true, 
    showAdjustments: true,
    showBalance: true
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Configuração de Carga Mensal
  const [targetConfig, setTargetConfig] = useState<TargetConfig>(() => {
    const saved = localStorage.getItem('escala_pro_target_config');
    return saved ? JSON.parse(saved) : { enabled: false, hours: 220 };
  });
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [tempTargetHours, setTempTargetHours] = useState(220);

  // Modal de Ajuste Manual
  const [adjustmentModal, setAdjustmentModal] = useState<{ isOpen: boolean, empId: string }>({ isOpen: false, empId: '' });
  // Adicionado campo 'date' ao formulário de ajuste
  const [adjForm, setAdjForm] = useState({ 
    type: 'ADD', 
    hours: 0, 
    minutes: 0, 
    reason: '', 
    date: new Date().toISOString().split('T')[0] 
  });

  // Modal de Detalhes Completos (Extrato)
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedDetailRow, setSelectedDetailRow] = useState<TimeBankRow | null>(null);

  // Resultado
  const [reportData, setReportData] = useState<TimeBankRow[]>([]);
  const [isCalculating, setIsCalculating] = useState(false);
  const [trendData, setTrendData] = useState<number[]>([0, 0, 0]); 

  useEffect(() => {
    setEmployees(getEmployees());
  }, []);

  // --- AUTO-CALCULATION TRIGGER ---
  // Recalcula automaticamente quando filtros mudam, com debounce
  useEffect(() => {
    const timer = setTimeout(() => {
        handleGenerateReport();
    }, 500); 
    return () => clearTimeout(timer);
  }, [filterText, selectedMonth, selectedYear, dateMode, startDate, endDate, selectedEmpIds, targetConfig.enabled, targetConfig.hours]);


  // Helpers
  const toggleEmployee = (id: string) => {
    if (selectedEmpIds.includes(id)) {
      setSelectedEmpIds(prev => prev.filter(e => e !== id));
    } else {
      setSelectedEmpIds(prev => [...prev, id]);
    }
  };

  const filteredEmployees = employees.filter(e => e.name.toLowerCase().includes(filterText.toLowerCase()));

  const selectAllFiltered = () => {
    const ids = filteredEmployees.map(e => e.id);
    const newSelection = [...new Set([...selectedEmpIds, ...ids])];
    setSelectedEmpIds(newSelection);
  };

  const clearSelection = () => setSelectedEmpIds([]);

  const getMinutesFromShift = (start: string, end: string, breakMins: number = 0): number => {
    if (!start || !end) return 0;
    const [h1, m1] = start.split(':').map(Number);
    const [h2, m2] = end.split(':').map(Number);
    let totalMinutes = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (totalMinutes < 0) totalMinutes += 24 * 60;
    
    return Math.max(0, totalMinutes - breakMins); 
  };

  const formatMinutes = (totalMinutes: number, showSign: boolean = false): string => {
    const absMinutes = Math.abs(totalMinutes);
    const hours = Math.floor(absMinutes / 60);
    const mins = absMinutes % 60;
    const timeStr = `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
    if (!showSign) return timeStr + 'h';
    if (totalMinutes > 0) return `+${timeStr}h`;
    if (totalMinutes < 0) return `-${timeStr}h`;
    return `00:00h`;
  };

  const handleSaveTarget = () => {
    const newConfig: TargetConfig = { 
        enabled: targetConfig.enabled, 
        hours: tempTargetHours,
    };
    setTargetConfig(newConfig);
    localStorage.setItem('escala_pro_target_config', JSON.stringify(newConfig));
    setIsTargetModalOpen(false);
  };

  const toggleTargetEnabled = () => {
    const newConfig = { ...targetConfig, enabled: !targetConfig.enabled };
    setTargetConfig(newConfig);
    localStorage.setItem('escala_pro_target_config', JSON.stringify(newConfig));
  };

  const openTargetModal = () => {
      setTempTargetHours(targetConfig.hours);
      setIsTargetModalOpen(true);
  }

  // --- Core Calculation Logic ---
  const handleGenerateReport = () => {
    setIsCalculating(true);
    setReportData([]); 

    setTimeout(() => {
        // 1. Data Range Check
        let start: Date;
        let end: Date;

        if (dateMode === 'MONTH') {
            start = new Date(selectedYear, selectedMonth - 1, 1);
            end = new Date(selectedYear, selectedMonth, 0); // Último dia do mês
        } else {
            if (!startDate || !endDate) {
                setIsCalculating(false);
                return;
            }
            start = new Date(startDate);
            end = new Date(endDate);
        }

        // Garante strings de filtro para comparação exata (YYYY-MM-DD)
        // Usamos formatação manual para evitar problemas de timezone com toISOString
        const formatDateStr = (d: Date) => {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        };

        const rangeStartStr = formatDateStr(start);
        const rangeEndStr = formatDateStr(end);

        // 2. Targets
        let targets = filteredEmployees;
        if (selectedEmpIds.length > 0) {
            targets = filteredEmployees.filter(e => selectedEmpIds.includes(e.id));
        }

        if (targets.length === 0) {
            setIsCalculating(false);
            return;
        }

        // 3. Load Data (Fresh from storage to ensure updates are seen)
        const rules = getShiftRules();
        const shifts = getWorkShifts();
        const dayTypes = getDayTypes();
        const exchanges = getExchanges();
        const overrides = getManualOverrides();
        const adjustments = getTimeBankAdjustments(); 
        const dayExtras = getDayExtras(); 
        // Need full employees list to resolve names in swaps
        const allEmployees = getEmployees();

        // 4. Calculate Main Data
        const results: TimeBankRow[] = targets.map(emp => {
            let expectedMinutes = 0; 
            let realizedMinutes = 0; 
            let manualExtraTotal = 0; 
            const details: DailyTimeBankDetail[] = [];

            const defaultShift = shifts.find(s => s.id === emp.scheduleConfig?.shiftId);
            const defaultDuration = defaultShift 
                ? getMinutesFromShift(defaultShift.startTime, defaultShift.endTime, defaultShift.breakDuration || 0) 
                : 480;

            // Loop por cada dia do intervalo
            // Usamos um loop de data manual para evitar problemas de "pulo" de dia ou fuso horário
            const loopDate = new Date(start);
            while (loopDate <= end) {
                const dateStr = formatDateStr(loopDate);
                
                let dayExpected = 0;
                const baseStatus = calculateBaseStatus(dateStr, emp.scheduleConfig, rules, shifts, dayTypes);
                
                if (!targetConfig.enabled) {
                    if (baseStatus.type === 'WORK') {
                        const shift = shifts.find(s => s.code === baseStatus.shiftCode) || defaultShift;
                        if (shift) {
                            dayExpected = getMinutesFromShift(shift.startTime, shift.endTime, shift.breakDuration || 0);
                        } else {
                            dayExpected = defaultDuration;
                        }
                    }
                }
                
                // --- PASSANDO allEmployees AQUI ---
                const realStatus = calculateDayStatus(
                   dateStr, 
                   emp.scheduleConfig, 
                   emp.absences, 
                   rules, 
                   shifts, 
                   dayTypes, 
                   exchanges, 
                   emp.id, 
                   overrides,
                   allEmployees
                );

                let dayRealized = 0;
                let dayBreakMins = 0;
                let dayBreakStart = '';

                if (realStatus.type === 'WORK') {
                    const usedShift = shifts.find(s => s.code === realStatus.shiftCode) || defaultShift;
                    
                    if (usedShift) {
                        dayBreakMins = usedShift.breakDuration || 0;
                        dayBreakStart = usedShift.breakStartTime || '';
                        dayRealized = getMinutesFromShift(usedShift.startTime, usedShift.endTime, dayBreakMins);
                    } else if (realStatus.shiftTime) {
                        const [s, e] = realStatus.shiftTime.split('-').map(x=>x.trim());
                        dayRealized = getMinutesFromShift(s, e, 60); 
                    }
                } else if (['VACATION', 'SICK', 'LICENSE', 'TRAINING', 'COMPENSATORY'].includes(realStatus.type)) {
                    dayRealized = dayExpected; 
                }

                // BUSCA ESTRITA DE EXTRAS (Correção do Bug)
                // A comparação dateStr === e.date deve ser exata.
                const manualExtra = dayExtras.find(e => e.employeeId === emp.id && e.date === dateStr);
                const dayManualExtra = manualExtra ? manualExtra.minutes : 0;

                expectedMinutes += dayExpected;
                realizedMinutes += dayRealized;
                manualExtraTotal += dayManualExtra;

                let dayBalance = (dayRealized + dayManualExtra) - dayExpected;
                
                // LÓGICA DE SALDO ZERO EM TROCAS
                // Se for troca, zeramos o saldo do dia (não conta como extra nem falta no banco)
                // Mas as horas trabalhadas ainda aparecem em realizedMinutes
                if (realStatus.isSwap) {
                    dayBalance = 0;
                }
                
                // RESOLVE SWAP DETAILS FOR REPORT
                let swapDetails = '';
                if (realStatus.isSwap && realStatus.swapPartnerId) {
                   const partner = allEmployees.find(p => p.id === realStatus.swapPartnerId);
                   swapDetails = partner ? `Com: ${partner.name}` : '';
                   if (realStatus.swapLinkedDate && realStatus.swapLinkedDate !== dateStr) {
                      const origDate = new Date(realStatus.swapLinkedDate).toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'});
                      swapDetails += ` (Ref: ${origDate})`;
                   }
                }

                details.push({
                  date: dateStr,
                  dayOfWeek: loopDate.toLocaleDateString('pt-BR', { weekday: 'short' }),
                  statusType: realStatus.type,
                  description: realStatus.description,
                  shiftTime: realStatus.shiftTime || '',
                  breakStartTime: dayBreakStart,
                  breakDuration: dayBreakMins,
                  workedMinutes: dayRealized,
                  manualExtraMinutes: dayManualExtra,
                  balanceMinutes: dayBalance,
                  isManual: realStatus.isManual || false,
                  swapDetails: swapDetails // Passa detalhe para exportação
                });

                // Incrementa dia
                loopDate.setDate(loopDate.getDate() + 1);
            }

            if (targetConfig.enabled && targetConfig.hours > 0) {
               expectedMinutes = targetConfig.hours * 60;
            }

            // RECALCULO DE SALDO FINAL COM BASE NOS SALDOS DIÁRIOS JÁ AJUSTADOS
            // (Para garantir que a regra de swap zero balance afete o total)
            
            // Soma dos saldos diários (que já tem Swap=0)
            const sumDailyBalance = details.reduce((acc, curr) => acc + curr.balanceMinutes, 0);

            // FILTER ADJUSTMENTS BY DATE RANGE CORRECTLY
            const empAdjustmentsList = adjustments.filter(a => 
                a.employeeId === emp.id && 
                a.date >= rangeStartStr && 
                a.date <= rangeEndStr
            );

            const empAdjustmentsTotal = empAdjustmentsList.reduce((acc, curr) => acc + curr.minutes, 0);

            // Saldo final = Soma dos saldos diários + Ajustes
            const balanceMinutes = sumDailyBalance + empAdjustmentsTotal;
            const isOverLimit = balanceMinutes > 1200; 

            return {
                employee: emp,
                expectedMinutes,
                realizedMinutes,
                extraMinutes: manualExtraTotal, 
                adjustmentsMinutes: empAdjustmentsTotal,
                adjustmentsList: empAdjustmentsList,
                balanceMinutes,
                formattedExpected: formatMinutes(expectedMinutes),
                formattedRealized: formatMinutes(realizedMinutes),
                formattedExtra: formatMinutes(manualExtraTotal, true),
                formattedAdjustments: formatMinutes(empAdjustmentsTotal, true),
                formattedBalance: formatMinutes(balanceMinutes, true),
                isOverLimit,
                details 
            };
        });

        setReportData(results);

        const trend = [0, 0, 0];
        if (results.length > 0) {
            trend[2] = results.reduce((acc, r) => acc + r.balanceMinutes, 0) / 60;
            trend[1] = trend[2] * 0.8; 
            trend[0] = trend[2] * 0.6;
        }
        setTrendData(trend);

        setIsCalculating(false);
    }, 100);
  };

  const handleSaveAdjustment = () => {
    if (!adjustmentModal.empId || !adjForm.reason || !adjForm.date) {
      alert("Selecione um colaborador, a data e o motivo.");
      return;
    }
    
    const totalMinutes = (Number(adjForm.hours) * 60) + Number(adjForm.minutes);
    const finalMinutes = adjForm.type === 'ADD' ? totalMinutes : -totalMinutes;

    // Usa a data específica informada no formulário
    const refDate = adjForm.date;

    const newAdj: TimeBankAdjustment = {
      id: crypto.randomUUID(),
      employeeId: adjustmentModal.empId,
      date: refDate,
      minutes: finalMinutes,
      reason: adjForm.reason,
      createdAt: new Date().toISOString()
    };

    const currentAdjs = getTimeBankAdjustments();
    saveTimeBankAdjustments([...currentAdjs, newAdj]);
    
    setAdjustmentModal({ isOpen: false, empId: '' });
    handleGenerateReport(); 
  };

  const handleExport = (format: 'pdf' | 'excel') => {
    if (reportData.length === 0) {
      alert("Gere o relatório primeiro.");
      return;
    }
    const label = dateMode === 'MONTH' 
       ? `${new Date(selectedYear, selectedMonth-1, 1).toLocaleDateString('pt-BR', {month:'long', year:'numeric'})}`
       : `${new Date(startDate).toLocaleDateString()} a ${new Date(endDate).toLocaleDateString()}`;
       
    exportTimeBankReport(reportData, label, format, viewSettings);
  };

  const handleOpenDetailModal = (row: TimeBankRow) => {
     setSelectedDetailRow(row);
     setDetailModalOpen(true);
  };

  // INCLUINDO 2025 NA LISTA DE ANOS
  const years = Array.from({ length: 75 }, (_, i) => 2025 + i);

  // --- SVG Chart Helper ---
  const renderSparkline = () => {
    const min = Math.min(...trendData, 0);
    const max = Math.max(...trendData, 0);
    const range = max - min || 1;
    const height = 50;
    const width = 100;
    
    const points = trendData.map((val, i) => {
      const x = (i / (trendData.length - 1)) * width;
      const y = height - ((val - min) / range) * height; 
      return `${x},${y}`;
    }).join(' ');

    return (
      <div className="w-24 h-12">
         <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
            <polyline fill="none" stroke="#6366f1" strokeWidth="2" points={points} />
            {trendData.map((val, i) => {
               const x = (i / (trendData.length - 1)) * width;
               const y = height - ((val - min) / range) * height;
               return <circle key={i} cx={x} cy={y} r="2" fill="#6366f1" />;
            })}
         </svg>
      </div>
    );
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in relative h-full flex flex-col">
      
      {/* Header com Cards de Topo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-white shadow-md">
             <i className="fa-solid fa-clock-rotate-left"></i>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-800">Banco de Horas</h2>
            <p className="text-slate-500 text-sm">Controle de saldo, horas extras e ajustes.</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
            
            {/* CARD: CARGA MENSAL */}
            <div 
              onClick={openTargetModal}
              className={`px-4 py-2 rounded-xl border shadow-sm flex items-center gap-4 cursor-pointer transition-all hover:shadow-md active:scale-95 select-none
                ${targetConfig.enabled 
                   ? 'bg-blue-600 text-white border-blue-700' 
                   : 'bg-white text-slate-500 border-slate-200 hover:border-blue-300'}
              `}
              title="Clique para configurar a carga horária"
            >
               <div>
                  <p className={`text-[10px] uppercase font-bold ${targetConfig.enabled ? 'text-blue-200' : 'text-slate-400'}`}>
                    {targetConfig.enabled ? 'Meta Mensal' : 'Meta Padrão'}
                  </p>
                  <div className="flex items-baseline gap-1">
                     <span className={`text-lg font-bold ${targetConfig.enabled ? 'text-white' : 'text-slate-700'}`}>
                        {targetConfig.enabled ? targetConfig.hours : 'Auto'}
                     </span>
                     <span className={`text-xs ${targetConfig.enabled ? 'text-blue-200' : 'text-slate-400'}`}>h</span>
                  </div>
               </div>
               <div className={`w-10 h-10 rounded-full flex items-center justify-center ${targetConfig.enabled ? 'bg-white/20' : 'bg-slate-100'}`}>
                  <i className="fa-solid fa-bullseye"></i>
               </div>
            </div>

            {/* Mini Dashboard de Tendência */}
            {reportData.length > 0 && (
               <div className="bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4 animate-fade-in hidden sm:flex">
                  <div>
                     <p className="text-[10px] text-slate-400 uppercase font-bold">Tendência (3 Meses)</p>
                     <div className="flex items-baseline gap-1">
                        <span className={`text-lg font-bold ${trendData[2] >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                           {trendData[2].toFixed(1)}h
                        </span>
                        <span className="text-xs text-slate-400">acumulado</span>
                     </div>
                  </div>
                  {renderSparkline()}
               </div>
            )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
        
        {/* ESQUERDA: Filtros */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-full overflow-hidden">
           <div className="p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-bold text-slate-700 flex items-center gap-2">
                 <i className="fa-solid fa-filter text-indigo-500"></i> Parâmetros
              </h3>
           </div>
           
           <div className="p-4 space-y-6 overflow-y-auto flex-1 custom-scrollbar">
              {/* Filtros de data */}
              <div>
                 <label className="text-xs font-bold text-slate-400 uppercase block mb-2">Período de Apuração</label>
                 
                 {/* BOTÕES DE ALTERNÂNCIA RESTAURADOS AQUI */}
                 <div className="flex bg-slate-100 p-1 rounded-lg mb-3">
                    <button 
                      onClick={() => setDateMode('MONTH')}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${dateMode === 'MONTH' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                    >
                      Mensal
                    </button>
                    <button 
                      onClick={() => setDateMode('CUSTOM')}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${dateMode === 'CUSTOM' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                    >
                      Personalizado
                    </button>
                 </div>

                 {dateMode === 'MONTH' ? (
                    <div className="grid grid-cols-2 gap-2">
                       <select 
                         value={selectedMonth} 
                         onChange={(e) => setSelectedMonth(Number(e.target.value))}
                         className="w-full px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                       >
                          {Array.from({length: 12}, (_, i) => (
                             <option key={i+1} value={i+1}>{new Date(0, i).toLocaleDateString('pt-BR', {month: 'long'})}</option>
                          ))}
                       </select>
                       <select 
                         value={selectedYear} 
                         onChange={(e) => setSelectedYear(Number(e.target.value))}
                         className="w-full px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                       >
                          {years.map(y => <option key={y} value={y}>{y}</option>)}
                       </select>
                    </div>
                 ) : (
                    <div className="space-y-2">
                        <LockOverlay isPro={isPro} message="Datas personalizadas" compact={true}>
                           <div className="flex items-center gap-2">
                              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-sm text-slate-600" />
                              <span className="text-slate-400 text-xs">até</span>
                              <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-sm text-slate-600" />
                           </div>
                        </LockOverlay>
                    </div>
                 )}
              </div>

              {/* Lista de Colaboradores */}
              <div className="flex-1 flex flex-col min-h-[300px]">
                 <div className="flex justify-between items-end mb-2">
                    <label className="text-xs font-bold text-slate-400 uppercase">Colaboradores</label>
                    <div className="flex gap-2">
                       <button onClick={selectAllFiltered} className="text-[10px] text-blue-600 hover:underline">Todos</button>
                       <button onClick={clearSelection} className="text-[10px] text-slate-400 hover:underline">Limpar</button>
                    </div>
                 </div>
                 
                 <div className="relative mb-2">
                    <i className="fa-solid fa-search absolute left-3 top-2.5 text-slate-400 text-xs"></i>
                    <input 
                      type="text" 
                      placeholder="Buscar..." 
                      value={filterText}
                      onChange={e => setFilterText(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400"
                    />
                 </div>

                 <div className="border border-slate-200 rounded-lg flex-1 overflow-y-auto max-h-[350px] custom-scrollbar bg-slate-50/30 p-1">
                    {filteredEmployees.map(emp => (
                       <label key={emp.id} className="flex items-center gap-3 p-2 hover:bg-slate-100 rounded cursor-pointer transition-colors">
                          <input 
                            type="checkbox" 
                            checked={selectedEmpIds.includes(emp.id)}
                            onChange={() => toggleEmployee(emp.id)}
                            className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                          />
                          <div className="flex items-center gap-2 overflow-hidden">
                             <div className="w-6 h-6 rounded-full bg-slate-200 overflow-hidden flex-shrink-0">
                                <img src={emp.avatarUrl} alt="" className="w-full h-full object-cover" />
                             </div>
                             <span className="text-sm text-slate-700 truncate">{emp.name}</span>
                          </div>
                       </label>
                    ))}
                 </div>
              </div>

              <button 
                onClick={handleGenerateReport}
                disabled={isCalculating}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                {isCalculating ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-calculator"></i>}
                {isCalculating ? 'Calculando...' : 'Atualizar Saldo'}
              </button>

           </div>
        </div>

        {/* DIREITA: Resultados (Mantidos iguais, omitidos para brevidade se não houve alteração visual) */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-full overflow-hidden">
           
           {/* Toolbar de Ações */}
           <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
              <h3 className="font-bold text-slate-700">Extrato de Horas</h3>
              
              <div className="flex gap-2">
                 <button 
                   onClick={() => {
                      // RESETANDO O MODAL PARA DATA ATUAL AO ABRIR
                      const today = new Date().toISOString().split('T')[0];
                      setAdjForm(prev => ({...prev, date: today, reason: '', hours: 0, minutes: 0}));
                      setAdjustmentModal({ isOpen: true, empId: '' });
                   }}
                   className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
                   title="Adicionar Ajuste Manual"
                 >
                    <i className="fa-solid fa-sliders"></i>
                 </button>

                 <button 
                   onClick={() => setIsSettingsOpen(true)}
                   className="w-8 h-8 flex items-center justify-center bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-blue-600 hover:border-blue-300 transition-colors"
                   title="Configurar Visualização"
                 >
                    <i className="fa-solid fa-gear"></i>
                 </button>
                 
                 <div className="relative group">
                    <button className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-600 text-sm font-bold flex items-center gap-2 hover:border-green-300 hover:text-green-700 transition-colors">
                       <i className="fa-solid fa-download"></i> Exportar
                    </button>
                    <div className="absolute right-0 top-full mt-1 w-32 bg-white border border-slate-200 rounded-lg shadow-lg hidden group-hover:block z-20">
                       <button onClick={() => handleExport('pdf')} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 text-red-600 flex items-center gap-2">
                          <i className="fa-solid fa-file-pdf"></i> PDF
                       </button>
                       <button onClick={() => handleExport('excel')} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 text-green-600 flex items-center gap-2">
                          <i className="fa-solid fa-file-excel"></i> Excel
                       </button>
                    </div>
                 </div>
              </div>
           </div>

           {/* Tabela de Resultados */}
           <div className="flex-1 overflow-y-auto p-0">
              {reportData.length === 0 ? (
                 <div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-60">
                    <i className="fa-solid fa-scale-balanced text-6xl mb-4"></i>
                    <p className="text-sm">Configure os filtros para ver o saldo.</p>
                 </div>
              ) : (
                 <table className="w-full text-left border-collapse">
                    <thead className="bg-white sticky top-0 z-10 shadow-sm">
                       <tr>
                          <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200">Colaborador</th>
                          {viewSettings.showExpected && <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200 text-center">Previsto</th>}
                          {viewSettings.showRealized && <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200 text-center">Realizado</th>}
                          {viewSettings.showExtra && <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200 text-center text-green-600">Extra (Manual)</th>}
                          {viewSettings.showAdjustments && <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200 text-center">Ajustes</th>}
                          {viewSettings.showBalance && <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200 text-center">Saldo Final</th>}
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                       {reportData.map((row, idx) => (
                          <tr 
                             key={idx} 
                             onClick={() => handleOpenDetailModal(row)}
                             className="hover:bg-slate-50 transition-colors cursor-pointer group"
                             title="Clique para ver detalhes"
                          >
                             <td className="p-4">
                                <div className="flex items-center gap-3">
                                   <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden border border-slate-200 group-hover:border-blue-300">
                                      <img src={row.employee.avatarUrl} alt="" className="w-full h-full object-cover" />
                                   </div>
                                   <div>
                                      <p className="font-bold text-slate-800 text-sm group-hover:text-blue-600">{row.employee.name}</p>
                                      <p className="text-xs text-slate-500">{row.employee.role}</p>
                                   </div>
                                </div>
                             </td>
                             {viewSettings.showExpected && (
                               <td className="p-4 text-center">
                                  <span className={`font-mono text-sm ${targetConfig.enabled ? 'text-blue-600 font-bold' : 'text-slate-500'}`}>
                                    {row.formattedExpected}
                                  </span>
                               </td>
                             )}
                             {viewSettings.showRealized && (
                               <td className="p-4 text-center">
                                  <span className="text-slate-800 font-mono font-bold text-sm">{row.formattedRealized}</span>
                               </td>
                             )}
                             {viewSettings.showExtra && (
                               <td className="p-4 text-center">
                                  <span className={`text-sm font-mono font-bold ${row.extraMinutes > 0 ? 'text-green-600' : 'text-slate-300'}`}>
                                     {row.formattedExtra}
                                  </span>
                               </td>
                             )}
                             {viewSettings.showAdjustments && (
                               <td className="p-4 text-center">
                                  <span className={`text-xs font-mono font-bold ${row.adjustmentsMinutes !== 0 ? 'text-purple-600' : 'text-slate-300'}`}>
                                     {row.formattedAdjustments}
                                  </span>
                               </td>
                             )}
                             {viewSettings.showBalance && (
                               <td className="p-4 text-center relative">
                                  <span className={`inline-block px-3 py-1 rounded-lg text-sm font-bold shadow-sm font-mono border 
                                     ${row.balanceMinutes > 0 ? 'bg-green-100 text-green-700 border-green-200' : 
                                       row.balanceMinutes < 0 ? 'bg-red-100 text-red-700 border-red-200' : 
                                       'bg-slate-100 text-slate-500 border-slate-200'}
                                  `}>
                                     {row.formattedBalance}
                                  </span>
                                  {row.isOverLimit && (
                                     <div className="absolute right-2 top-1/2 -translate-y-1/2" title="Limite de Horas Excedido!">
                                        <i className="fa-solid fa-triangle-exclamation text-amber-500 animate-pulse"></i>
                                     </div>
                                  )}
                               </td>
                             )}
                          </tr>
                       ))}
                    </tbody>
                 </table>
              )}
           </div>
        </div>

      </div>

      {/* --- MODAL: DETALHE COMPLETO DO COLABORADOR --- */}
      {detailModalOpen && selectedDetailRow && (
         <div 
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4"
            onClick={() => setDetailModalOpen(false)}
         >
            <div 
               className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
               onClick={e => e.stopPropagation()}
            >
               {/* Modal Header */}
               <div className="bg-slate-50 p-6 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                     <div className="w-16 h-16 rounded-full bg-white border-2 border-white shadow-md overflow-hidden">
                        <img src={selectedDetailRow.employee.avatarUrl} alt="" className="w-full h-full object-cover" />
                     </div>
                     <div>
                        <h2 className="text-xl font-bold text-slate-800">{selectedDetailRow.employee.name}</h2>
                        <p className="text-slate-500 text-sm">{selectedDetailRow.employee.role}</p>
                     </div>
                  </div>
                  
                  <div className="flex gap-4">
                     <div className="text-right">
                        <p className="text-xs text-slate-400 font-bold uppercase">Saldo Final</p>
                        <span className={`text-xl font-mono font-bold ${selectedDetailRow.balanceMinutes >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                           {selectedDetailRow.formattedBalance}
                        </span>
                     </div>
                     <button onClick={() => setDetailModalOpen(false)} className="text-slate-400 hover:text-red-500 self-start">
                        <i className="fa-solid fa-times text-2xl"></i>
                     </button>
                  </div>
               </div>

               {/* Modal Content - Scrollable */}
               <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
                  
                  {/* Resumo */}
                  <div className="grid grid-cols-4 gap-4 mb-6">
                     <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-center">
                        <p className="text-xs text-slate-400 font-bold uppercase">Previsto</p>
                        <p className="text-lg font-mono font-bold text-blue-600">{selectedDetailRow.formattedExpected}</p>
                     </div>
                     <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-center">
                        <p className="text-xs text-slate-400 font-bold uppercase">Realizado</p>
                        <p className="text-lg font-mono font-bold text-slate-800">{selectedDetailRow.formattedRealized}</p>
                     </div>
                     <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-center">
                        <p className="text-xs text-slate-400 font-bold uppercase">Extras (Manual)</p>
                        <p className="text-lg font-mono font-bold text-green-600">{selectedDetailRow.formattedExtra}</p>
                     </div>
                     <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-center">
                        <p className="text-xs text-slate-400 font-bold uppercase">Ajustes</p>
                        <p className="text-lg font-mono font-bold text-purple-600">{selectedDetailRow.formattedAdjustments}</p>
                     </div>
                  </div>

                  {/* Tabela de Dias */}
                  <h4 className="font-bold text-slate-700 mb-3 border-b border-slate-200 pb-2">Detalhamento Diário</h4>
                  <div className="bg-white rounded-lg border border-slate-200 overflow-hidden mb-6">
                     <table className="w-full text-left text-sm">
                        <thead className="bg-slate-100 text-slate-500 font-bold text-xs uppercase">
                           <tr>
                              <th className="p-3">Data</th>
                              <th className="p-3">Dia</th>
                              <th className="p-3">Horário</th>
                              <th className="p-3 text-center">Trab.</th>
                              <th className="p-3 text-center">Extra</th>
                              <th className="p-3 text-center">Saldo</th>
                              <th className="p-3">Status/Obs</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                           {selectedDetailRow.details.map((day, idx) => (
                              <tr key={idx} className="hover:bg-slate-50">
                                 <td className="p-3 font-mono text-slate-600">{new Date(day.date).toLocaleDateString('pt-BR')}</td>
                                 <td className="p-3 font-bold text-slate-500">{day.dayOfWeek}</td>
                                 <td className="p-3">
                                    {day.statusType === 'WORK' ? day.shiftTime : '-'}
                                 </td>
                                 <td className="p-3 text-center font-mono font-bold text-slate-700">{formatMinutes(day.workedMinutes)}</td>
                                 <td className="p-3 text-center font-mono font-bold text-green-600">
                                    {day.manualExtraMinutes > 0 ? `+${formatMinutes(day.manualExtraMinutes)}` : '-'}
                                 </td>
                                 <td className="p-3 text-center font-mono font-bold">
                                    <span className={day.balanceMinutes >= 0 ? 'text-green-600' : 'text-red-600'}>
                                       {formatMinutes(day.balanceMinutes, true)}
                                    </span>
                                 </td>
                                 <td className="p-3">
                                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border 
                                       ${day.isManual ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-slate-50 text-slate-500 border-slate-200'}
                                    `}>
                                       {day.description} {day.isManual ? '(Editado)' : ''}
                                    </span>
                                    {day.swapDetails && (
                                       <div className="text-[10px] text-indigo-600 font-bold mt-1">
                                          Troca {day.swapDetails}
                                       </div>
                                    )}
                                 </td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  </div>

                  {/* Tabela de Ajustes Manuais */}
                  {selectedDetailRow.adjustmentsList.length > 0 && (
                     <>
                        <h4 className="font-bold text-slate-700 mb-3 border-b border-slate-200 pb-2">Ajustes Manuais (Bônus/Descontos)</h4>
                        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                           <table className="w-full text-left text-sm">
                              <thead className="bg-slate-100 text-slate-500 font-bold text-xs uppercase">
                                 <tr>
                                    <th className="p-3">Data Ref.</th>
                                    <th className="p-3">Motivo</th>
                                    <th className="p-3 text-right">Valor</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                 {selectedDetailRow.adjustmentsList.map((adj, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50">
                                       <td className="p-3 font-mono text-slate-600">{new Date(adj.date).toLocaleDateString('pt-BR')}</td>
                                       <td className="p-3 text-slate-700">{adj.reason}</td>
                                       <td className={`p-3 text-right font-mono font-bold ${adj.minutes >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                          {formatMinutes(adj.minutes, true)}
                                       </td>
                                    </tr>
                                 ))}
                              </tbody>
                           </table>
                        </div>
                     </>
                  )}

               </div>
            </div>
         </div>
      )}

      {/* --- MODAL: CONFIGURAÇÃO DE VISUALIZAÇÃO --- */}
      {isSettingsOpen && (
         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4">
            <div className="bg-white rounded-xl shadow-xl w-64 p-4 border border-slate-200">
               <h4 className="font-bold text-slate-700 mb-3 border-b border-slate-100 pb-2">Colunas Visíveis</h4>
               <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                     <input type="checkbox" checked={viewSettings.showExpected} onChange={e => setViewSettings({...viewSettings, showExpected: e.target.checked})} className="rounded text-indigo-600"/>
                     <span className="text-sm text-slate-600">Horas Previstas</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                     <input type="checkbox" checked={viewSettings.showRealized} onChange={e => setViewSettings({...viewSettings, showRealized: e.target.checked})} className="rounded text-indigo-600"/>
                     <span className="text-sm text-slate-600">Horas Realizadas</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                     <input type="checkbox" checked={viewSettings.showExtra} onChange={e => setViewSettings({...viewSettings, showExtra: e.target.checked})} className="rounded text-indigo-600"/>
                     <span className="text-sm text-slate-600">Horas Extras (Manual)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                     <input type="checkbox" checked={viewSettings.showAdjustments} onChange={e => setViewSettings({...viewSettings, showAdjustments: e.target.checked})} className="rounded text-indigo-600"/>
                     <span className="text-sm text-slate-600">Ajustes Manuais</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                     <input type="checkbox" checked={viewSettings.showBalance} onChange={e => setViewSettings({...viewSettings, showBalance: e.target.checked})} className="rounded text-indigo-600"/>
                     <span className="text-sm text-slate-600">Saldo Final</span>
                  </label>
               </div>
               <button onClick={() => setIsSettingsOpen(false)} className="w-full mt-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded">
                  Fechar
               </button>
            </div>
         </div>
      )}

      {/* --- MODAL: CONFIGURAÇÃO DE CARGA (TARGET) --- */}
      {isTargetModalOpen && (
         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 transform scale-100 transition-all">
               <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-bold text-slate-800">Carga Horária Alvo</h3>
                  <button onClick={() => setIsTargetModalOpen(false)} className="text-slate-400 hover:text-red-500">
                     <i className="fa-solid fa-times text-lg"></i>
                  </button>
               </div>
               
               <p className="text-xs text-slate-500 mb-4">
                  Defina um valor fixo mensal para ignorar a escala e usar uma meta padronizada no campo "Previsto".
               </p>

               <div className="bg-slate-50 p-4 rounded-lg border border-slate-100 mb-4 space-y-4">
                  <div className="flex items-center justify-between">
                     <label className="text-sm font-bold text-slate-700">Ativar Meta Mensal</label>
                     <div 
                        onClick={toggleTargetEnabled}
                        className={`w-12 h-6 rounded-full p-1 cursor-pointer transition-colors ${targetConfig.enabled ? 'bg-blue-600' : 'bg-slate-300'}`}
                     >
                        <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform ${targetConfig.enabled ? 'translate-x-6' : 'translate-x-0'}`}></div>
                     </div>
                  </div>

                  <div className={`transition-opacity ${targetConfig.enabled ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                     <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                        Total de Horas no Mês
                     </label>
                     <div className="flex items-center gap-2">
                        <div className="flex-1">
                           <input 
                              type="number" min="0"
                              value={tempTargetHours}
                              onChange={e => setTempTargetHours(parseInt(e.target.value) || 0)}
                              className="w-full px-3 py-2 border rounded-lg text-lg font-bold text-center text-slate-800 outline-none focus:border-blue-500"
                           />
                           <span className="text-xs text-slate-400 text-center block">Horas</span>
                        </div>
                     </div>
                  </div>
               </div>

               <button 
                  onClick={handleSaveTarget}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-md transition-colors"
               >
                  Aplicar Configuração
               </button>
            </div>
         </div>
      )}

      {/* --- MODAL: AJUSTE MANUAL --- */}
      {adjustmentModal.isOpen && (
         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 transform scale-100 transition-all">
               <h3 className="text-lg font-bold text-slate-800 mb-1">Ajuste de Saldo</h3>
               <p className="text-xs text-slate-500 mb-4">Adicione horas extras ou descontos manualmente.</p>
               
               <div className="space-y-4">
                  
                  {/* SELEÇÃO DE COLABORADOR */}
                  <div>
                     <label className="block text-xs font-bold text-slate-400 mb-1">Colaborador</label>
                     <select 
                        value={adjustmentModal.empId}
                        onChange={(e) => setAdjustmentModal(prev => ({ ...prev, empId: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg bg-white text-sm"
                     >
                        <option value="" disabled>Selecione...</option>
                        {/* Se houver filtro ativo, mostra só os filtrados. Senão todos. */}
                        {(filteredEmployees.length > 0 ? filteredEmployees : employees).map(e => (
                           <option key={e.id} value={e.id}>{e.name}</option>
                        ))}
                     </select>
                  </div>

                  <div className="flex bg-slate-100 p-1 rounded-lg">
                     <button 
                       onClick={() => setAdjForm({...adjForm, type: 'ADD'})}
                       className={`flex-1 py-1.5 text-xs font-bold rounded transition-all ${adjForm.type === 'ADD' ? 'bg-white text-green-600 shadow-sm' : 'text-slate-500'}`}
                     >
                        + Crédito (Bônus)
                     </button>
                     <button 
                       onClick={() => setAdjForm({...adjForm, type: 'SUB'})}
                       className={`flex-1 py-1.5 text-xs font-bold rounded transition-all ${adjForm.type === 'SUB' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500'}`}
                     >
                        - Débito (Punição)
                     </button>
                  </div>

                  <div className="flex gap-2 items-center">
                     <div className="flex-1">
                        <label className="block text-xs font-bold text-slate-400 mb-1">Horas</label>
                        <input type="number" min="0" value={adjForm.hours} onChange={e => setAdjForm({...adjForm, hours: parseInt(e.target.value)})} className="w-full px-3 py-2 border rounded-lg text-center font-bold text-lg"/>
                     </div>
                     <span className="text-slate-300 font-bold mt-4">:</span>
                     <div className="flex-1">
                        <label className="block text-xs font-bold text-slate-400 mb-1">Minutos</label>
                        <input type="number" min="0" max="59" value={adjForm.minutes} onChange={e => setAdjForm({...adjForm, minutes: parseInt(e.target.value)})} className="w-full px-3 py-2 border rounded-lg text-center font-bold text-lg"/>
                     </div>
                  </div>

                  {/* NOVO CAMPO: DATA DE REFERÊNCIA */}
                  <div>
                     <label className="block text-xs font-bold text-slate-400 mb-1">Data de Referência</label>
                     <input 
                       type="date" 
                       value={adjForm.date} 
                       onChange={e => setAdjForm({...adjForm, date: e.target.value})} 
                       className="w-full px-3 py-2 border rounded-lg text-sm text-slate-700"
                     />
                  </div>

                  <div>
                     <label className="block text-xs font-bold text-slate-400 mb-1">Motivo (Obrigatório)</label>
                     <input type="text" value={adjForm.reason} onChange={e => setAdjForm({...adjForm, reason: e.target.value})} placeholder="Ex: Hora extra aprovada por gestor" className="w-full px-3 py-2 border rounded-lg text-sm"/>
                  </div>

                  <div className="flex gap-3 mt-2">
                     <button onClick={() => setAdjustmentModal({isOpen: false, empId: ''})} className="flex-1 py-2 bg-slate-100 text-slate-600 font-bold rounded-lg text-sm">Cancelar</button>
                     <button onClick={handleSaveAdjustment} className="flex-1 py-2 bg-indigo-600 text-white font-bold rounded-lg text-sm hover:bg-indigo-700">Salvar Ajuste</button>
                  </div>
               </div>
            </div>
         </div>
      )}
      
    </div>
  );
};
