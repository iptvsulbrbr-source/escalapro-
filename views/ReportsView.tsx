
import React, { useState, useEffect } from 'react';
import { exportScheduleToPDF, exportEmployeesData, exportManagerReportToPDF, exportTimeBankReport } from '../services/exportService';
import { 
  getEmployees, getLicense, getShiftRules, getWorkShifts, 
  getDayTypes, getExchanges, getManualOverrides, 
  getTimeBankAdjustments, getDayExtras 
} from '../services/storage';
import { calculateDayStatus, calculateBaseStatus } from '../services/scheduleEngine';
import { Employee, TimeBankAdjustment } from '../types';
import { TimeBankRow, DailyTimeBankDetail } from './TimeBankView';
import { LockOverlay } from '../components/LockOverlay';

export const ReportsView: React.FC = () => {
  const isPro = getLicense().isActive;

  const [reportMode, setReportMode] = useState<'month' | 'custom'>('month');
  const [employees, setEmployees] = useState<Employee[]>([]);
  
  // State for Escala PDF (Card 1)
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [scheduleStartDate, setScheduleStartDate] = useState('');
  const [scheduleEndDate, setScheduleEndDate] = useState('');

  // State for Employee Data Export (Card 2) - NOVOS FILTROS
  const [empSelectedId, setEmpSelectedId] = useState('');
  
  // Opção A (Mês/Ano) vs Opção B (Intervalo)
  const [dateFilterType, setDateFilterType] = useState<'MONTH' | 'RANGE'>('MONTH');
  const [empSelectedMonth, setEmpSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [empStartDate, setEmpStartDate] = useState('');
  const [empEndDate, setEmpEndDate] = useState('');
  
  // Nível de Detalhe
  const [detailLevel, setDetailLevel] = useState<'SHEET' | 'DETAILED'>('SHEET');
  
  const [empFormat, setEmpFormat] = useState<'pdf' | 'excel'>('excel');
  const [empStatusFilter, setEmpStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  useEffect(() => {
    setEmployees(getEmployees());
  }, []);

  const handleExportSchedule = () => {
    let start: Date, end: Date;

    if (reportMode === 'month') {
      const [year, month] = selectedMonth.split('-');
      // Usa meio-dia para evitar problemas de fuso horário
      start = new Date(parseInt(year), parseInt(month) - 1, 1, 12, 0, 0);
      end = new Date(parseInt(year), parseInt(month), 0, 12, 0, 0);
    } else {
      if (!scheduleStartDate || !scheduleEndDate) {
        alert("Selecione a data de início e fim.");
        return;
      }
      if (scheduleStartDate > scheduleEndDate) {
        alert("A data inicial não pode ser maior que a final.");
        return;
      }
      
      const startParts = scheduleStartDate.split('-');
      const endParts = scheduleEndDate.split('-');
      start = new Date(parseInt(startParts[0]), parseInt(startParts[1])-1, parseInt(startParts[2]), 12, 0, 0);
      end = new Date(parseInt(endParts[0]), parseInt(endParts[1])-1, parseInt(endParts[2]), 12, 0, 0);

      const diffTime = Math.abs(end.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
      if (diffDays > 62) {
         if (!confirm("O período selecionado é maior que 2 meses. O PDF pode ficar difícil de ler. Deseja continuar?")) {
           return;
         }
      }
    }

    exportScheduleToPDF(start, end);
  };

  // --- LÓGICA DO RELATÓRIO DETALHADO (TIME BANK ENGINE) ---
  const generateDetailedReport = (targetEmployees: Employee[], start: Date, end: Date, format: 'pdf' | 'excel', label: string) => {
      // Carrega dados necessários
      const rules = getShiftRules();
      const shifts = getWorkShifts();
      const dayTypes = getDayTypes();
      const exchanges = getExchanges();
      const overrides = getManualOverrides();
      const adjustments = getTimeBankAdjustments(); 
      const dayExtras = getDayExtras();
      const allEmployees = getEmployees(); // Para resolver nomes de troca

      // Helper de Minutos
      const getMinutesFromShift = (startTime: string, endTime: string, breakMins: number = 0): number => {
        if (!startTime || !endTime) return 0;
        const [h1, m1] = startTime.split(':').map(Number);
        const [h2, m2] = endTime.split(':').map(Number);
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

      const formatDateStr = (d: Date) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };

      const rangeStartStr = formatDateStr(start);
      const rangeEndStr = formatDateStr(end);

      // Processamento por Colaborador
      const reportData: TimeBankRow[] = targetEmployees.map(emp => {
          let expectedMinutes = 0; 
          let realizedMinutes = 0; 
          let manualExtraTotal = 0; 
          const details: DailyTimeBankDetail[] = [];

          const defaultShift = shifts.find(s => s.id === emp.scheduleConfig?.shiftId);
          const defaultDuration = defaultShift 
              ? getMinutesFromShift(defaultShift.startTime, defaultShift.endTime, defaultShift.breakDuration || 0) 
              : 480;

          // CORREÇÃO CRÍTICA DE LOOP: Usar novas datas para não modificar a referência original
          const loopDate = new Date(start);
          const loopEnd = new Date(end);

          while (loopDate <= loopEnd) {
              const dateStr = formatDateStr(loopDate);
              
              // Previsto
              let dayExpected = 0;
              const baseStatus = calculateBaseStatus(dateStr, emp.scheduleConfig, rules, shifts, dayTypes);
              if (baseStatus.type === 'WORK') {
                  const shift = shifts.find(s => s.code === baseStatus.shiftCode) || defaultShift;
                  if (shift) dayExpected = getMinutesFromShift(shift.startTime, shift.endTime, shift.breakDuration || 0);
                  else dayExpected = defaultDuration;
              }

              // Realizado
              const realStatus = calculateDayStatus(
                  dateStr, emp.scheduleConfig, emp.absences, rules, shifts, dayTypes, exchanges, emp.id, overrides, allEmployees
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

              // Extras Manuais
              const manualExtra = dayExtras.find(e => e.employeeId === emp.id && e.date === dateStr);
              const dayManualExtra = manualExtra ? manualExtra.minutes : 0;

              expectedMinutes += dayExpected;
              realizedMinutes += dayRealized;
              manualExtraTotal += dayManualExtra;

              let dayBalance = (dayRealized + dayManualExtra) - dayExpected;

              // LÓGICA DE SALDO ZERO EM TROCAS
              if (realStatus.isSwap) {
                  dayBalance = 0;
              }

              // Detalhes de Troca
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
                swapDetails: swapDetails
              });

              loopDate.setDate(loopDate.getDate() + 1);
          }

          // RECALCULO DE SALDO FINAL
          const sumDailyBalance = details.reduce((acc, curr) => acc + curr.balanceMinutes, 0);

          // Ajustes Manuais no Período
          const empAdjustmentsList = adjustments.filter(a => 
              a.employeeId === emp.id && 
              a.date >= rangeStartStr && 
              a.date <= rangeEndStr
          );
          const empAdjustmentsTotal = empAdjustmentsList.reduce((acc, curr) => acc + curr.minutes, 0);

          const balanceMinutes = sumDailyBalance + empAdjustmentsTotal;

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
              isOverLimit: false,
              details 
          };
      });

      // Chama o exportador existente
      exportTimeBankReport(reportData, label, format, {
          showExpected: true, showRealized: true, showExtra: true, showAdjustments: true, showBalance: true
      });
  };

  const handleExportEmployees = () => {
    // 1. Definição do Período (Com correção de fuso horário - 12:00:00)
    let start: Date;
    let end: Date;
    const today = new Date();

    if (dateFilterType === 'MONTH') {
       if (empSelectedMonth) {
          const [y, m] = empSelectedMonth.split('-').map(Number);
          // CORREÇÃO: Usar 12h para garantir que fique no dia correto em qualquer fuso
          start = new Date(y, m - 1, 1, 12, 0, 0);
          end = new Date(y, m, 0, 12, 0, 0);
       } else {
          start = new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0);
          end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 12, 0, 0);
       }
    } else {
       // RANGE
       if (empStartDate && empEndDate) {
          if (empStartDate > empEndDate) {
             alert("A data inicial não pode ser maior que a final.");
             return;
          }
          const startParts = empStartDate.split('-').map(Number);
          const endParts = empEndDate.split('-').map(Number);
          // CORREÇÃO: Usar 12h
          start = new Date(startParts[0], startParts[1]-1, startParts[2], 12, 0, 0);
          end = new Date(endParts[0], endParts[1]-1, endParts[2], 12, 0, 0);
       } else {
          start = new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0);
          end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 12, 0, 0);
       }
    }

    const startDateStr = start.toISOString().split('T')[0];
    const endDateStr = end.toISOString().split('T')[0];
    const label = `${start.toLocaleDateString('pt-BR')} a ${end.toLocaleDateString('pt-BR')}`;

    // 2. Filtragem de Funcionários (Caso selecione "Todos" ou Específico)
    let targetEmployees = employees;
    if (empSelectedId) {
       targetEmployees = employees.filter(e => e.id === empSelectedId);
    }
    // Aplica Filtro de Status
    if (empStatusFilter !== 'ALL') {
       const isActive = empStatusFilter === 'ACTIVE';
       targetEmployees = targetEmployees.filter(e => e.active === isActive);
    }

    if (targetEmployees.length === 0) {
       alert("Nenhum colaborador encontrado com os filtros selecionados.");
       return;
    }

    // 3. Roteamento pelo Nível de Detalhe
    if (detailLevel === 'DETAILED') {
       generateDetailedReport(targetEmployees, start, end, empFormat, label);
    } else {
       // Apenas Fichas (Agora suporta multipáginas para "Todos")
       exportEmployeesData({
          format: empFormat,
          employeeId: empSelectedId || undefined, // undefined significa TODOS
          startDate: startDateStr,
          endDate: endDateStr,
          statusFilter: empStatusFilter
       });
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in relative">
      
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Relatórios & Exportação</h2>
        <p className="text-slate-500 text-sm">Gere documentos oficiais e extraia dados do sistema.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* Card 1: Escala PDF (Visual) */}
        <div className="relative">
           <LockOverlay isPro={isPro}>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-all flex flex-col h-full">
                 <div className="w-12 h-12 bg-red-50 text-red-600 rounded-lg flex items-center justify-center text-xl mb-4">
                   <i className="fa-solid fa-file-pdf"></i>
                 </div>
                 <h3 className="font-bold text-slate-800 text-lg mb-2">Escala PDF (Visual)</h3>
                 <p className="text-slate-500 text-sm mb-4">
                   Gera a matriz visual de escala formatada para impressão (A4 Paisagem). Ideal para mural.
                 </p>
                 
                 <div className="flex-grow space-y-4">
                   {/* Toggle Mode */}
                   <div className="flex bg-slate-100 p-1 rounded-lg">
                     <button 
                       onClick={() => setReportMode('month')}
                       className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${reportMode === 'month' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                     >
                       Por Mês
                     </button>
                     <button 
                       onClick={() => setReportMode('custom')}
                       className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${reportMode === 'custom' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                     >
                       Personalizado
                     </button>
                   </div>

                   {/* Inputs based on Mode */}
                   {reportMode === 'month' ? (
                     <div>
                       <label className="text-xs font-bold text-slate-400 uppercase block mb-1">Mês de Referência</label>
                       <input 
                         type="month" 
                         value={selectedMonth}
                         onChange={(e) => setSelectedMonth(e.target.value)}
                         className="w-full px-3 py-2 border rounded-lg text-sm text-slate-600 focus:ring-2 focus:ring-blue-500 outline-none"
                       />
                     </div>
                   ) : (
                     <div className="grid grid-cols-2 gap-2">
                       <div>
                          <label className="text-xs font-bold text-slate-400 uppercase block mb-1">Início</label>
                          <input 
                            type="date" 
                            value={scheduleStartDate}
                            onChange={(e) => setScheduleStartDate(e.target.value)}
                            className="w-full px-2 py-2 border rounded-lg text-xs text-slate-600 focus:ring-2 focus:ring-blue-500 outline-none"
                          />
                       </div>
                       <div>
                          <label className="text-xs font-bold text-slate-400 uppercase block mb-1">Fim</label>
                          <input 
                            type="date" 
                            value={scheduleEndDate}
                            onChange={(e) => setScheduleEndDate(e.target.value)}
                            className="w-full px-2 py-2 border rounded-lg text-xs text-slate-600 focus:ring-2 focus:ring-blue-500 outline-none"
                          />
                       </div>
                     </div>
                   )}
                 </div>
                 
                 <div className="mt-4">
                   <button 
                     onClick={handleExportSchedule}
                     className="w-full py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                   >
                     <i className="fa-solid fa-download"></i> Baixar PDF
                   </button>
                 </div>
              </div>
           </LockOverlay>
        </div>

        {/* Card 2: Dados de Colaboradores (COMPLETO) */}
        <div className="relative">
           <LockOverlay isPro={isPro}>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-all flex flex-col h-full">
                 <div className="w-12 h-12 bg-green-50 text-green-600 rounded-lg flex items-center justify-center text-xl mb-4">
                   <i className="fa-solid fa-users-rectangle"></i>
                 </div>
                 <h3 className="font-bold text-slate-800 text-lg mb-2">Dados de Colaboradores</h3>
                 <p className="text-slate-500 text-sm mb-4">
                   Fichas cadastrais, espelho de ponto ou extrato de banco de horas.
                 </p>

                 <div className="flex-grow space-y-3">
                    
                    {/* SELEÇÃO DE TIPO DE DADOS */}
                    <div>
                       <label className="text-xs font-bold text-slate-400 uppercase block mb-2">Selecione o Tipo de Dados</label>
                       <div className="flex gap-4 mb-2">
                          <label className="flex items-center gap-2 cursor-pointer">
                             <input 
                               type="radio" 
                               name="detailLevel" 
                               checked={detailLevel === 'SHEET'} 
                               onChange={() => setDetailLevel('SHEET')}
                               className="text-green-600 focus:ring-green-500"
                             />
                             <span className="text-sm text-slate-700">Apenas Fichas</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                             <input 
                               type="radio" 
                               name="detailLevel" 
                               checked={detailLevel === 'DETAILED'} 
                               onChange={() => setDetailLevel('DETAILED')}
                               className="text-green-600 focus:ring-green-500"
                             />
                             <span className="text-sm text-slate-700 font-bold">Relatório Detalhado</span>
                          </label>
                       </div>
                    </div>

                    {/* SELEÇÃO DE PERÍODO (Condicional) */}
                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                       <div className="flex justify-between mb-2">
                          <label className="text-xs font-bold text-slate-400 uppercase">Período de Análise</label>
                          <div className="flex gap-2">
                             <button onClick={() => setDateFilterType('MONTH')} className={`text-[10px] font-bold px-2 rounded ${dateFilterType === 'MONTH' ? 'bg-white shadow text-slate-800' : 'text-slate-400'}`}>Mês</button>
                             <button onClick={() => setDateFilterType('RANGE')} className={`text-[10px] font-bold px-2 rounded ${dateFilterType === 'RANGE' ? 'bg-white shadow text-slate-800' : 'text-slate-400'}`}>Intervalo</button>
                          </div>
                       </div>
                       
                       {dateFilterType === 'MONTH' ? (
                          <input 
                            type="month" 
                            value={empSelectedMonth}
                            onChange={(e) => setEmpSelectedMonth(e.target.value)}
                            className="w-full px-2 py-1.5 border rounded text-sm bg-white"
                          />
                       ) : (
                          <div className="flex gap-2">
                             <input type="date" value={empStartDate} onChange={e => setEmpStartDate(e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
                             <input type="date" value={empEndDate} onChange={e => setEmpEndDate(e.target.value)} className="w-full px-2 py-1.5 border rounded text-xs bg-white" />
                          </div>
                       )}
                    </div>

                    {/* Select Employee */}
                    <div>
                      <label className="text-xs font-bold text-slate-400 uppercase block mb-1">Filtrar Colaborador</label>
                      <select 
                        value={empSelectedId}
                        onChange={(e) => setEmpSelectedId(e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg text-sm text-slate-600 focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                      >
                        <option value="">Todos (Lista Completa)</option>
                        {employees.map(e => (
                          <option key={e.id} value={e.id}>{e.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* Format Selection */}
                    <div>
                       <label className="text-xs font-bold text-slate-400 uppercase block mb-1">Formato de Saída</label>
                       <div className="flex bg-slate-100 p-1 rounded-lg">
                         <button 
                           onClick={() => setEmpFormat('excel')}
                           className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1 ${empFormat === 'excel' ? 'bg-white text-green-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                         >
                           <i className="fa-solid fa-file-excel"></i> Excel
                         </button>
                         <button 
                           onClick={() => setEmpFormat('pdf')}
                           className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-1 ${empFormat === 'pdf' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                         >
                           <i className="fa-solid fa-file-pdf"></i> PDF
                         </button>
                       </div>
                    </div>
                 </div>
                 
                 <div className="mt-4 pt-2">
                   <button 
                     onClick={handleExportEmployees}
                     className={`w-full py-2 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors text-white shadow-md active:scale-95
                       ${empFormat === 'excel' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}
                     `}
                   >
                     <i className="fa-solid fa-download"></i> 
                     {detailLevel === 'DETAILED' ? 'Exportar Detalhado' : 'Exportar Fichas'}
                   </button>
                 </div>
              </div>
           </LockOverlay>
        </div>

        {/* Card 3: Resumo Gerencial */}
        <div className="relative">
           <LockOverlay isPro={isPro}>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 hover:shadow-md transition-all flex flex-col h-full">
                 <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center text-xl mb-4">
                   <i className="fa-solid fa-chart-pie"></i>
                 </div>
                 <h3 className="font-bold text-slate-800 text-lg mb-2">Resumo Gerencial</h3>
                 <p className="text-slate-500 text-sm mb-6 flex-grow">
                   Documento executivo com contagem de efetivo, distribuição por setores e estatísticas gerais do sistema.
                 </p>
                 
                 <div className="mt-auto pt-4">
                   <button 
                     onClick={exportManagerReportToPDF}
                     className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                   >
                     <i className="fa-solid fa-download"></i> Baixar Relatório
                   </button>
                 </div>
              </div>
           </LockOverlay>
        </div>

      </div>
    </div>
  );
};
