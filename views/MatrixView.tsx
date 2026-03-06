
import React, { useState, useEffect, useMemo } from 'react';
import { Employee, ShiftRule, WorkShift, DayType, DailyStatus, ShiftExchange, ManualOverride, DayExtra } from '../types';
import { 
  getEmployees, getShiftRules, getWorkShifts, getDayTypes, getExchanges, 
  getManualOverrides, saveManualOverrides, getLicense,
  getDayExtras, saveDayExtras 
} from '../services/storage';
import { calculateDayStatus, calculateMonthlyBank, BankResult, getAvailableBankCredits, BankCredit } from '../services/scheduleEngine';
import { LockOverlay } from '../components/LockOverlay';
import { exportTimeBankReport } from '../services/exportService';

export const MatrixView: React.FC = () => {
  const isPro = getLicense().isActive;

  // Estado de Dados
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rules, setRules] = useState<ShiftRule[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [dayTypes, setDayTypes] = useState<DayType[]>([]);
  const [exchanges, setExchanges] = useState<ShiftExchange[]>([]);
  const [manualOverrides, setManualOverrides] = useState<ManualOverride[]>([]);
  const [dayExtras, setDayExtras] = useState<DayExtra[]>([]); 

  // Estado da UI
  const [viewMode, setViewMode] = useState<'month' | 'range'>('month');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [rangeStart, setRangeStart] = useState(new Date().toISOString().split('T')[0]);
  const [rangeEnd, setRangeEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split('T')[0];
  });

  const [filterText, setFilterText] = useState('');
  const [showAbsentees, setShowAbsentees] = useState(true);

  // Modal States
  const [editModal, setEditModal] = useState<{ isOpen: boolean; empId: string; date: string } | null>(null);
  const [modalView, setModalView] = useState<'MENU' | 'EDIT_DAY' | 'EDIT_EXTRA'>('MENU');
  const [extraTimeInput, setExtraTimeInput] = useState('00:00');
  const [isBankPayment, setIsBankPayment] = useState(false); 
  const [selectedCreditDate, setSelectedCreditDate] = useState(''); 
  const [availableCredits, setAvailableCredits] = useState<BankCredit[]>([]);

  const [employeeDetailModal, setEmployeeDetailModal] = useState<{ empId: string } | null>(null);

  useEffect(() => {
    setEmployees(getEmployees());
    setRules(getShiftRules());
    setShifts(getWorkShifts());
    setDayTypes(getDayTypes());
    setExchanges(getExchanges());
    setManualOverrides(getManualOverrides());
    setDayExtras(getDayExtras());
  }, []);

  useEffect(() => {
    if (editModal?.isOpen) {
       setModalView('MENU'); 
       setIsBankPayment(false);
       setSelectedCreditDate('');
       
       const emp = employees.find(e => e.id === editModal.empId);
       if (emp) {
         const credits = getAvailableBankCredits(emp, rules, shifts, dayTypes, exchanges, new Date(editModal.date));
         setAvailableCredits(credits);
       }

       const existingExtra = dayExtras.find(e => e.employeeId === editModal.empId && e.date === editModal.date);
       if (existingExtra) {
          const h = Math.floor(existingExtra.minutes / 60);
          const m = existingExtra.minutes % 60;
          setExtraTimeInput(`${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}`);
       } else {
          setExtraTimeInput('00:00');
       }
    }
  }, [editModal?.isOpen]);

  // Navigation Logic
  const handlePrevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const handleNextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  const handleToday = () => {
    const today = new Date();
    if (viewMode === 'month') setCurrentDate(today);
    else {
      setRangeStart(today.toISOString().split('T')[0]);
      const nextMonth = new Date(today);
      nextMonth.setDate(today.getDate() + 30);
      setRangeEnd(nextMonth.toISOString().split('T')[0]);
    }
  };

  const displayedDays = useMemo(() => {
    const days = [];
    if (viewMode === 'month') {
      const year = currentDate.getFullYear();
      const month = currentDate.getMonth();
      const date = new Date(year, month, 1);
      while (date.getMonth() === month) {
        days.push(new Date(date));
        date.setDate(date.getDate() + 1);
      }
    } else {
      if (!rangeStart || !rangeEnd) return [];
      const start = new Date(rangeStart + 'T12:00:00');
      const end = new Date(rangeEnd + 'T12:00:00');
      if (start > end) return [];
      const date = new Date(start);
      let safety = 0;
      while (date <= end && safety < 92) {
        days.push(new Date(date));
        date.setDate(date.getDate() + 1);
        safety++;
      }
    }
    return days;
  }, [viewMode, currentDate, rangeStart, rangeEnd]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(e => {
      const matchesText = e.active && (e.name.toLowerCase().includes(filterText.toLowerCase()) || e.role.toLowerCase().includes(filterText.toLowerCase()));
      if (!matchesText) return false;
      if (showAbsentees) return true;
      const viewStart = displayedDays[0];
      const viewEnd = displayedDays[displayedDays.length - 1];
      if (!viewStart || !viewEnd || !e.absences) return true; 
      const isAbsentInView = e.absences.some(abs => {
         const absStart = new Date(abs.startDate);
         const absEnd = new Date(abs.endDate);
         return (absStart <= viewEnd && absEnd >= viewStart);
      });
      return !isAbsentInView;
    });
  }, [employees, filterText, showAbsentees, displayedDays]);

  const handleSaveOverride = (type: string, shiftId?: string, customColor?: string) => {
    if (!editModal) return;
    if (type === 'OFF' && isBankPayment && availableCredits.length === 0) {
       if (!confirm("⚠️ ATENÇÃO: Saldo zerado ou negativo. Confirmar pagamento?")) return;
    }
    let updated = [...manualOverrides].filter(o => !(o.employeeId === editModal.empId && o.date === editModal.date));
    if (type !== 'CLEAR') {
      updated.push({
        id: crypto.randomUUID(),
        employeeId: editModal.empId,
        date: editModal.date,
        type: type as any,
        shiftId: shiftId,
        overrideColor: customColor,
        isBankPayment: type === 'OFF' ? isBankPayment : false,
        paidForDate: (type === 'OFF' && isBankPayment) ? selectedCreditDate : undefined
      });
    }
    setManualOverrides(updated);
    saveManualOverrides(updated);
    setEditModal(null);
  };

  const handleSaveExtra = () => {
    if (!editModal) return;
    const [h, m] = extraTimeInput.split(':').map(Number);
    const totalMinutes = (h * 60) + m;
    let updated = [...dayExtras].filter(e => !(e.employeeId === editModal.empId && e.date === editModal.date));
    if (totalMinutes > 0) updated.push({ id: crypto.randomUUID(), employeeId: editModal.empId, date: editModal.date, minutes: totalMinutes });
    setDayExtras(updated);
    saveDayExtras(updated);
    setEditModal(null);
  }

  const renderCell = (emp: Employee, date: Date) => {
    const dateStr = date.toISOString().split('T')[0];
    const status = calculateDayStatus(
      dateStr, 
      emp.scheduleConfig, 
      emp.absences, 
      rules, 
      shifts, 
      dayTypes, 
      exchanges, 
      emp.id, 
      manualOverrides, 
      employees // Passando lista completa para trocas corretas
    );
    const hasExtra = dayExtras.some(e => e.employeeId === emp.id && e.date === dateStr);

    let cellClass = '', cellContent = status.shiftCode || (status.type === 'WORK' ? 'T' : 'F');
    let cellStyle: React.CSSProperties = {};

    if (status.type === 'WORK') {
      if (status.color.startsWith('#')) {
         cellStyle = { backgroundColor: status.color, color: status.textColor || '#fff' };
         cellClass = 'font-bold shadow-sm';
      } else cellClass = `${status.color} text-white font-bold shadow-sm`;
      
      if (status.isBlockedWork) cellClass += ' border-2 border-purple-500 ring-1 ring-purple-300';
    } else if (status.type === 'OFF') {
      cellClass = status.isSwap || status.isManual ? 'bg-slate-200 text-slate-500 border-2 border-slate-300' : 'bg-slate-100 text-slate-400 font-medium';
      if (status.isBankPayment) { cellContent = 'PG'; cellClass = 'bg-emerald-100 text-emerald-700 font-bold border border-emerald-200 shadow-sm'; }
    } else {
      cellClass = status.color + ' font-bold shadow-sm text-xs';
    }

    if (status.isSwap && status.type === 'WORK') {
       // Se for troca de trabalho, mostra o código do turno recebido ou TR se não tiver
       // O scheduleEngine já coloca o shiftCode do parceiro aqui.
       cellContent = status.shiftCode || 'TR'; 
    }
    
    if (status.isManual && !status.isBankPayment) cellClass += ' border-2 border-yellow-300 ring-1 ring-yellow-100';

    const isToday = date.toDateString() === new Date().toDateString();
    const todayBorder = isToday ? 'ring-2 ring-blue-400 z-10' : 'border border-slate-100';
    if (status.isBlockedWork) cellClass = cellClass.replace('border-slate-100', ''); 

    return (
      <button 
        onClick={() => setEditModal({ isOpen: true, empId: emp.id, date: dateStr })}
        className={`w-full h-10 flex items-center justify-center rounded text-xs transition-all hover:scale-105 hover:z-20 hover:shadow-md relative ${cellClass} ${!status.isBlockedWork ? todayBorder : ''}`}
        style={cellStyle}
      >
        {cellContent}
        {hasExtra && <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-green-500 rounded-full border border-white"></div>}
      </button>
    );
  };

  // --- MODAL DE DETALHES ---
  const renderEmployeeDetail = () => {
    if (!employeeDetailModal) return null;
    const emp = employees.find(e => e.id === employeeDetailModal.empId);
    if (!emp) return null;

    // Calcular Totais para o Header do Modal
    let totalWorkDays = 0;
    let totalOffDays = 0;
    let totalMinutes = 0;
    let totalExtrasManual = 0;
    
    // Obter saldo do mês (aproximado usando a função existente com lista de empregados)
    const bank = calculateMonthlyBank(emp, displayedDays[0], rules, shifts, dayTypes, exchanges, manualOverrides, employees);

    displayedDays.forEach(day => {
        const dateStr = day.toISOString().split('T')[0];
        const status = calculateDayStatus(
           dateStr, 
           emp.scheduleConfig, 
           emp.absences, 
           rules, 
           shifts, 
           dayTypes, 
           exchanges, 
           emp.id, 
           manualOverrides, 
           employees
        );
        const extra = dayExtras.find(e => e.employeeId === emp.id && e.date === dateStr);
        
        if (status.type === 'WORK') {
            totalWorkDays++;
            // Simplificado: Assumindo turno padrão ou 8h se não achar
            const shift = shifts.find(s => s.code === status.shiftCode);
            if (shift) {
               const [h1, m1] = shift.startTime.split(':').map(Number);
               const [h2, m2] = shift.endTime.split(':').map(Number);
               let duration = (h2 * 60 + m2) - (h1 * 60 + m1);
               if (duration < 0) duration += 24 * 60;
               totalMinutes += Math.max(0, duration - (shift.breakDuration || 0));
            } else {
               totalMinutes += 480; // 8h fallback
            }
        } else if (status.type === 'OFF') {
            totalOffDays++;
        }
        if (extra) totalExtrasManual += extra.minutes;
    });

    const formatMins = (m: number) => {
        const h = Math.floor(m / 60);
        const min = m % 60;
        return `${h}h${min > 0 ? min + 'm' : ''}`;
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4" onClick={() => setEmployeeDetailModal(null)}>
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
           
           {/* Header do Colaborador */}
           <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-4">
                 <div className="w-14 h-14 rounded-full bg-white border-2 border-white shadow-md overflow-hidden">
                    <img src={emp.avatarUrl} alt="" className="w-full h-full object-cover" />
                 </div>
                 <div>
                    <h3 className="text-xl font-bold text-slate-800">{emp.name}</h3>
                    <p className="text-sm text-slate-500">{emp.role}</p>
                 </div>
              </div>
              <div className="text-right flex flex-col items-end gap-2">
                 <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                   {displayedDays[0]?.toLocaleDateString('pt-BR')} até {displayedDays[displayedDays.length - 1]?.toLocaleDateString('pt-BR')}
                 </p>
                 <button onClick={() => setEmployeeDetailModal(null)} className="text-slate-400 hover:text-red-500"><i className="fa-solid fa-times text-xl"></i></button>
              </div>
           </div>

           {/* --- NOVO: PAINEL DE TOTAIS NO TOPO --- */}
           <div className="grid grid-cols-4 gap-4 p-4 bg-white border-b border-slate-100">
              <div className="text-center p-2 bg-blue-50 rounded-lg">
                 <span className="text-xs text-blue-400 font-bold uppercase block">Trabalhados</span>
                 <span className="text-lg font-bold text-blue-700">{totalWorkDays} Dias</span>
              </div>
              <div className="text-center p-2 bg-slate-50 rounded-lg">
                 <span className="text-xs text-slate-400 font-bold uppercase block">Folgas</span>
                 <span className="text-lg font-bold text-slate-700">{totalOffDays} Dias</span>
              </div>
              <div className="text-center p-2 bg-green-50 rounded-lg">
                 <span className="text-xs text-green-500 font-bold uppercase block">Extras (Manual)</span>
                 <span className="text-lg font-bold text-green-700">{formatMins(totalExtrasManual)}</span>
              </div>
              <div className="text-center p-2 bg-purple-50 rounded-lg relative overflow-hidden">
                 <span className="text-xs text-purple-400 font-bold uppercase block">Saldo Estimado</span>
                 <span className="text-lg font-bold text-purple-700">{bank.balance > 0 ? `+${bank.balance}` : bank.balance}</span>
                 {/* Decorative background icon */}
                 <i className="fa-solid fa-scale-balanced absolute -right-2 -bottom-2 text-4xl text-purple-100 opacity-50"></i>
              </div>
           </div>

           {/* Lista Detalhada */}
           <div className="flex-1 overflow-y-auto p-0">
              <table className="w-full text-left border-collapse">
                 <thead className="bg-white sticky top-0 z-10 shadow-sm">
                    <tr>
                       <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200">Data</th>
                       <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200">Dia</th>
                       <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200">Status</th>
                       <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200">Horário</th>
                       <th className="p-4 text-xs font-bold text-slate-400 uppercase border-b border-slate-200">Detalhe</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-slate-50">
                    {displayedDays.map(day => {
                       const dateStr = day.toISOString().split('T')[0];
                       const status = calculateDayStatus(
                          dateStr, 
                          emp.scheduleConfig, 
                          emp.absences, 
                          rules, 
                          shifts, 
                          dayTypes, 
                          exchanges, 
                          emp.id, 
                          manualOverrides,
                          employees // Importante
                       );
                       const extra = dayExtras.find(e => e.employeeId === emp.id && e.date === dateStr);
                       const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                       
                       let badgeClass = status.color.startsWith('#') 
                          ? 'inline-block px-2 py-1 rounded text-xs font-bold border border-slate-200 shadow-sm'
                          : `inline-block px-2 py-1 rounded text-xs font-bold ${status.color.replace('bg-', 'text-').replace('500', '700').replace('text-white', '')} bg-opacity-20 bg-slate-100 border border-slate-200`;
                       
                       // Estilo customizado se for HEX
                       const badgeStyle = status.color.startsWith('#') ? { backgroundColor: status.color, color: status.textColor || '#fff' } : {};

                       // Resolve Partner Name if Swap
                       let swapDesc = '';
                       if (status.isSwap && status.swapPartnerId) {
                          const partner = employees.find(p => p.id === status.swapPartnerId);
                          swapDesc = partner ? ` com ${partner.name}` : '';
                          if (status.swapLinkedDate && status.swapLinkedDate !== dateStr) {
                             const origDate = new Date(status.swapLinkedDate).toLocaleDateString('pt-BR', {day:'2-digit', month:'2-digit'});
                             swapDesc += ` (Ref: ${origDate})`;
                          }
                       }

                       return (
                          <tr key={dateStr} className="hover:bg-slate-50">
                             <td className="p-4 text-sm text-slate-600 font-mono">{day.toLocaleDateString('pt-BR')}</td>
                             <td className="p-4"><span className={`text-xs font-bold uppercase ${isWeekend ? 'text-red-400' : 'text-slate-500'}`}>{day.toLocaleDateString('pt-BR', { weekday: 'long' })}</span></td>
                             <td className="p-4"><span className={badgeClass} style={badgeStyle}>{status.shiftCode || (status.type === 'OFF' ? 'FOLGA' : 'OUTRO')}</span></td>
                             <td className="p-4 text-sm font-bold text-slate-700">{status.shiftTime || '-'}</td>
                             <td className="p-4 text-sm text-slate-500">
                                {status.description}
                                {status.isSwap && (
                                   <span className="ml-2 text-indigo-600 text-xs font-bold bg-indigo-50 px-1 rounded">
                                      (Troca{swapDesc})
                                   </span>
                                )}
                                {status.isManual && !status.isBankPayment && <span className="ml-2 text-yellow-600 text-xs font-bold">(Manual)</span>}
                                {status.isBankPayment && <span className="ml-2 text-emerald-600 text-xs font-bold">(Pgto Banco)</span>}
                                {status.isBlockedWork && <span className="ml-2 text-purple-600 text-xs font-bold">(Dia Bloqueado)</span>}
                                {extra && <span className="ml-2 text-green-600 text-xs font-bold">(+ {Math.floor(extra.minutes/60)}h{extra.minutes%60}m Extra)</span>}
                             </td>
                          </tr>
                       );
                    })}
                 </tbody>
              </table>
           </div>
        </div>
      </div>
    );
  };

  const currentExtraMinutes = useMemo(() => {
     if(!editModal) return 0;
     const extra = dayExtras.find(e => e.employeeId === editModal.empId && e.date === editModal.date);
     return extra ? extra.minutes : 0;
  }, [editModal, dayExtras]);

  const hasExtraToAdd = currentExtraMinutes > 0;

  return (
    <div className="flex flex-col h-full animate-fade-in bg-white relative">
      {/* Toolbar */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white z-20">
        <div>
           <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2"><i className="fa-solid fa-table-cells text-blue-600"></i> Matrix de Escala</h2>
           <p className="text-slate-500 text-sm">{viewMode === 'month' ? 'Visão mensal padrão.' : 'Visão por período personalizado.'}</p>
        </div>
        <div className="flex flex-col md:flex-row items-center gap-3">
           <div className="relative">
             <LockOverlay isPro={isPro} compact={true}>
               <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mr-2">
                  <input type="checkbox" id="showAbsentees" checked={showAbsentees} onChange={e => setShowAbsentees(e.target.checked)} className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"/>
                  <label htmlFor="showAbsentees" className="text-xs font-bold text-slate-600 cursor-pointer select-none">Mostrar Ausentes</label>
               </div>
             </LockOverlay>
           </div>
           {/* Date & Search Controls (Same as before) */}
           {viewMode === 'month' ? (
             <div className="flex items-center bg-slate-100 rounded-lg p-1 border border-slate-200">
                <button onClick={handlePrevMonth} className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-white hover:shadow-sm rounded transition-all"><i className="fa-solid fa-chevron-left"></i></button>
                <span className="px-4 font-bold text-slate-700 min-w-[140px] text-center capitalize">{currentDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span>
                <button onClick={handleNextMonth} className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-white hover:shadow-sm rounded transition-all"><i className="fa-solid fa-chevron-right"></i></button>
             </div>
           ) : (
             <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border border-slate-200">
               <input type="date" value={rangeStart} onChange={e => setRangeStart(e.target.value)} className="bg-white border border-slate-200 rounded px-2 py-1 text-sm text-slate-700 outline-none"/>
               <i className="fa-solid fa-arrow-right text-slate-400 text-xs"></i>
               <input type="date" value={rangeEnd} onChange={e => setRangeEnd(e.target.value)} className="bg-white border border-slate-200 rounded px-2 py-1 text-sm text-slate-700 outline-none"/>
             </div>
           )}
           <button onClick={handleToday} className="px-3 py-1.5 text-sm text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg font-medium transition-colors">Hoje</button>
           <div className="relative">
             <i className="fa-solid fa-search absolute left-3 top-2.5 text-slate-400 text-xs"></i>
             <input type="text" placeholder="Filtrar..." value={filterText} onChange={e => setFilterText(e.target.value)} className="pl-8 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-full md:w-40"/>
           </div>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-auto bg-slate-50/50 relative">
        <table className="border-collapse w-full min-w-max">
            <thead className="bg-white sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="sticky left-0 z-20 bg-white p-3 text-left min-w-[200px] border-b border-r border-slate-200 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]"><span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Colaborador</span></th>
                {displayedDays.map(day => {
                   const isToday = day.toDateString() === new Date().toDateString();
                   return (
                     <th key={day.toISOString()} className={`p-2 min-w-[40px] border-b border-slate-200 text-center ${isToday ? 'bg-blue-50' : ''}`}>
                       <div className="flex flex-col items-center">
                         <span className={`text-[10px] uppercase font-bold ${(day.getDay()===0||day.getDay()===6) ? 'text-red-400' : 'text-slate-400'}`}>{day.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
                         <span className={`text-sm font-bold ${isToday ? 'text-blue-600' : 'text-slate-700'}`}>{day.getDate()}</span>
                       </div>
                     </th>
                   );
                })}
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map(emp => {
                const bank = calculateMonthlyBank(emp, currentDate, rules, shifts, dayTypes, exchanges, manualOverrides, employees);
                return (
                <tr key={emp.id} className="hover:bg-slate-50 transition-colors group">
                  <td onClick={() => setEmployeeDetailModal({ empId: emp.id })} className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 p-3 border-b border-r border-slate-200 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] cursor-pointer hover:bg-blue-50 transition-colors">
                    <div className="flex items-center gap-3 pointer-events-none">
                      <div className="w-8 h-8 rounded-full bg-slate-100 overflow-hidden border border-slate-200 flex-shrink-0"><img src={emp.avatarUrl} alt="" className="w-full h-full object-cover" /></div>
                      <div className="overflow-hidden flex-1"><p className="text-sm font-bold text-slate-700 truncate max-w-[140px] group-hover:text-blue-600">{emp.name}</p><p className="text-[10px] text-slate-400 truncate">{emp.role}</p></div>
                      {bank.idealOffs > 0 && <div className={`flex flex-col items-center justify-center w-8 h-8 rounded-lg border text-[10px] font-bold shadow-sm flex-shrink-0 ${bank.balance > 0 ? 'bg-green-50 text-green-700 border-green-200' : bank.balance < 0 ? 'bg-red-50 text-red-700 border-red-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}><span className="leading-none">{bank.balance > 0 ? '+' : ''}{bank.balance}</span><span className="text-[7px] font-normal uppercase mt-0.5">Saldo</span></div>}
                    </div>
                  </td>
                  {displayedDays.map(day => <td key={day.toISOString()} className="p-1 border-b border-slate-100 border-r border-slate-50">{renderCell(emp, day)}</td>)}
                </tr>
              )})}
            </tbody>
          </table>
      </div>

      {/* Footer Legend */}
      <div className="bg-white border-t border-slate-200 px-6 py-3 flex items-center gap-6 overflow-x-auto text-xs no-scrollbar">
         <span className="font-bold text-slate-500 uppercase">Legenda:</span>
         <div className="flex items-center gap-2 flex-shrink-0"><div className="w-3 h-3 rounded bg-slate-100 border border-slate-200"></div><span className="text-slate-600">Folga</span></div>
         <div className="flex items-center gap-2 flex-shrink-0"><div className="w-3 h-3 rounded bg-emerald-100 border border-emerald-200"></div><span className="text-emerald-700 font-bold">Pgto Banco</span></div>
         <div className="flex items-center gap-2 flex-shrink-0"><div className="w-3 h-3 rounded border-2 border-purple-500 bg-white"></div><span className="text-purple-700 font-bold">Dia Bloqueado (Banco)</span></div>
         <div className="flex items-center gap-2 flex-shrink-0"><div className="w-2.5 h-2.5 rounded-full bg-green-500 border border-white shadow-sm"></div><span className="text-green-700 font-bold">Extra Manual</span></div>
      </div>

      {/* Edit Modal (Mantido Igual) */}
      {editModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm animate-fade-in" onClick={() => setEditModal(null)}>
          <div className="bg-white rounded-xl shadow-2xl p-6 w-80 transform scale-100 transition-all border border-slate-200" onClick={e => e.stopPropagation()}>
             <h3 className="font-bold text-slate-800 mb-1 text-center">Gestão do Dia</h3>
             <p className="text-xs text-slate-500 text-center mb-4 border-b border-slate-100 pb-2">{new Date(editModal.date).toLocaleDateString('pt-BR', { dateStyle: 'full' })}</p>
             {modalView === 'MENU' && (
                <div className="space-y-3">
                   <button onClick={() => setModalView('EDIT_DAY')} className="w-full py-4 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-xl transition-all border border-blue-200 flex items-center justify-center gap-2"><i className="fa-solid fa-calendar-check"></i> Editar Dia (Turno/Folga)</button>
                   <button onClick={() => setModalView('EDIT_EXTRA')} className={`w-full py-4 font-bold rounded-xl transition-all border flex items-center justify-center gap-2 ${hasExtraToAdd ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}><i className="fa-solid fa-clock-medical"></i> {hasExtraToAdd ? 'Editar Extra (Ativo)' : 'Adicionar Extra'}</button>
                </div>
             )}
             {/* Views de edição mantidas... (Omissão para brevidade do XML, mantendo lógica existente no content) */}
             {modalView === 'EDIT_DAY' && (
                <div className="space-y-2 animate-fade-in">
                   <button onClick={() => setModalView('MENU')} className="text-xs text-blue-600 font-bold mb-2 flex items-center gap-1"><i className="fa-solid fa-arrow-left"></i> Voltar</button>
                   <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 mb-2">
                      <div className="flex items-center justify-between mb-2">
                         <span className="text-xs font-bold text-slate-600">Folga / Descanso</span>
                         <div className="flex items-center gap-2">
                            <input type="checkbox" id="payBank" checked={isBankPayment} onChange={(e) => setIsBankPayment(e.target.checked)} className="w-3 h-3 rounded text-emerald-500 focus:ring-emerald-500"/>
                            <label htmlFor="payBank" className="text-[10px] text-emerald-600 font-bold cursor-pointer select-none">Pagar Banco?</label>
                         </div>
                      </div>
                      {isBankPayment && (
                         <div className="mb-2 animate-fade-in">
                            <label className="text-[9px] font-bold text-slate-400 block mb-1">QUAL FOLGA/CRÉDITO ESTÁ PAGANDO?</label>
                            {availableCredits.length > 0 ? (
                              <select value={selectedCreditDate} onChange={(e) => setSelectedCreditDate(e.target.value)} className="w-full text-xs border border-emerald-200 rounded px-2 py-1.5 bg-white text-emerald-800 focus:outline-none focus:ring-1 focus:ring-emerald-500">
                                <option value="">Selecione um crédito...</option>
                                {availableCredits.map((c, i) => <option key={i} value={c.date}>{c.description}</option>)}
                              </select>
                            ) : <div className="text-[10px] text-red-500 bg-red-50 px-2 py-1 rounded border border-red-100 font-bold">Saldo zerado! (Ficará negativo)</div>}
                         </div>
                      )}
                      <button onClick={() => handleSaveOverride('OFF')} className={`w-full py-2 rounded-lg font-bold text-xs transition-all border ${isBankPayment ? 'bg-emerald-500 text-white hover:bg-emerald-600 border-emerald-600' : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-300'}`}>{isBankPayment ? 'CONFIRMAR PAGAMENTO (PG)' : 'DEFINIR FOLGA (F)'}</button>
                   </div>
                   <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => handleSaveOverride('VACATION', undefined, 'bg-orange-100 text-orange-600 border border-orange-200')} className="flex flex-col items-center justify-center p-2 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 font-medium transition-colors border border-orange-100"><span className="text-xs font-bold">FÉRIAS (FE)</span></button>
                      <button onClick={() => handleSaveOverride('SICK', undefined, 'bg-red-50 text-red-400 border border-red-200')} className="flex flex-col items-center justify-center p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-medium transition-colors border border-red-100"><span className="text-xs font-bold">ATESTADO (AT)</span></button>
                      <button onClick={() => handleSaveOverride('LICENSE')} className="p-2 rounded bg-red-100 text-red-800 text-xs font-bold">LICENÇA</button>
                      <button onClick={() => handleSaveOverride('TRAINING')} className="p-2 rounded bg-cyan-50 text-cyan-700 text-xs font-bold">TREINAMENTO</button>
                   </div>
                   <div className="text-xs font-bold text-slate-400 uppercase mt-3 mb-1 pl-1">Turnos</div>
                   <div className="max-h-32 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                     {shifts.map(s => (
                       <button key={s.id} onClick={() => handleSaveOverride('WORK', s.id)} className="w-full flex items-center gap-3 p-2 rounded-lg border border-slate-100 hover:bg-blue-50 hover:border-blue-200 transition-colors group">
                         <div className="w-6 h-6 rounded flex items-center justify-center font-bold text-[10px] shadow-sm" style={{ backgroundColor: s.backgroundColor || '#3b82f6', color: s.textColor || '#fff' }}>{s.code}</div>
                         <span className="text-xs font-bold text-slate-700">{s.name}</span>
                       </button>
                     ))}
                   </div>
                   <button onClick={() => handleSaveOverride('CLEAR')} className="w-full py-2 text-xs text-red-500 hover:bg-red-50 rounded font-medium mt-2">Restaurar Padrão (Limpar)</button>
                </div>
             )}
             {modalView === 'EDIT_EXTRA' && (
                <div className="space-y-4 animate-fade-in">
                   <button onClick={() => setModalView('MENU')} className="text-xs text-blue-600 font-bold mb-2 flex items-center gap-1"><i className="fa-solid fa-arrow-left"></i> Voltar</button>
                   <div className="bg-green-50 p-4 rounded-xl border border-green-200 text-center">
                      <label className="block text-xs font-bold text-green-700 uppercase mb-2">Tempo Extra (Banco)</label>
                      <input type="time" value={extraTimeInput} onChange={(e) => setExtraTimeInput(e.target.value)} className="text-3xl font-mono font-bold bg-white text-green-800 border-2 border-green-300 rounded-lg p-2 text-center w-full focus:outline-none focus:ring-4 focus:ring-green-200"/>
                      <p className="text-[10px] text-green-600 mt-2">Este valor será somado ao saldo no Banco de Horas.</p>
                   </div>
                   <button onClick={handleSaveExtra} className="w-full py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg shadow-md transition-colors">Confirmar Extra</button>
                   {hasExtraToAdd && (<button onClick={() => { setExtraTimeInput('00:00'); setTimeout(handleSaveExtra, 100); }} className="w-full py-2 text-xs text-red-500 hover:bg-red-50 font-bold rounded-lg">Remover Extra</button>)}
                </div>
             )}
          </div>
        </div>
      )}
      {renderEmployeeDetail()}
    </div>
  );
};
