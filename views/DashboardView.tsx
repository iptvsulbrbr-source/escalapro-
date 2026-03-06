
import React, { useState, useEffect, useMemo } from 'react';
import { Employee, ShiftRule, WorkShift, DayType, DailyStatus, ShiftExchange } from '../types';
import { getEmployees, getShiftRules, getWorkShifts, getDayTypes, getExchanges } from '../services/storage';
import { calculateDayStatus, calculateBaseStatus } from '../services/scheduleEngine';
import { speakText } from '../services/geminiService';

export const DashboardView: React.FC = () => {
  // --- Data State ---
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rules, setRules] = useState<ShiftRule[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [dayTypes, setDayTypes] = useState<DayType[]>([]);
  const [exchanges, setExchanges] = useState<ShiftExchange[]>([]);

  // --- UI State ---
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'working' | 'off'>('working');
  const [isPlayingBriefing, setIsPlayingBriefing] = useState(false);
  const [detailModal, setDetailModal] = useState<{ emp: Employee, status: DailyStatus } | null>(null);

  useEffect(() => {
    setEmployees(getEmployees());
    setRules(getShiftRules());
    setShifts(getWorkShifts());
    setDayTypes(getDayTypes());
    setExchanges(getExchanges());
  }, []);

  // --- Helper: Get Next Work Day ---
  const getNextWorkDayInfo = (emp: Employee, fromDate: Date) => {
    // Procura nos próximos 14 dias
    for(let i = 1; i <= 14; i++) {
      const d = new Date(fromDate);
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().split('T')[0];
      const status = calculateDayStatus(
        dateStr, emp.scheduleConfig, emp.absences, rules, shifts, dayTypes, exchanges, emp.id, [], employees
      );
      if (status.type === 'WORK') {
        const weekday = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
        const dayNum = d.getDate().toString().padStart(2, '0');
        const monthNum = (d.getMonth() + 1).toString().padStart(2, '0');
        return `Volta ${weekday} ${dayNum}/${monthNum} às ${status.shiftTime?.split(' ')[0] || '?'}`;
      }
    }
    return 'Folga Longa';
  };

  // --- Derived State (The Brain) ---
  const dailyRoster = useMemo(() => {
    const dateStr = selectedDate.toISOString().split('T')[0];
    
    const roster = employees.map(emp => {
      // FIX: Passando 'employees' para habilitar a lógica de parceiro na troca
      const status = calculateDayStatus(
        dateStr, 
        emp.scheduleConfig, 
        emp.absences, 
        rules, 
        shifts, 
        dayTypes, 
        exchanges, 
        emp.id,
        [], // Empty overrides
        employees // CRUCIAL PARA TROCAS
      );
      
      let extraInfo = '';
      if (status.type !== 'WORK') {
        extraInfo = getNextWorkDayInfo(emp, selectedDate);
      }

      return { emp, status, extraInfo };
    });

    return {
      working: roster.filter(r => r.status.type === 'WORK'),
      off: roster.filter(r => r.status.type !== 'WORK'),
      all: roster
    };
  }, [selectedDate, employees, rules, shifts, dayTypes, exchanges]);

  const stats = {
    total: employees.filter(e => e.active).length,
    working: dailyRoster.working.length,
    off: dailyRoster.off.length,
    coverage: employees.length > 0 ? Math.round((dailyRoster.working.length / employees.length) * 100) : 0
  };

  const handlePlayBriefing = async () => {
    if (isPlayingBriefing) return;
    setIsPlayingBriefing(true);

    try {
      const dateText = selectedDate.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
      const coverageText = stats.coverage > 80 ? "excelente" : stats.coverage < 50 ? "crítica" : "normal";
      
      const missingPeople = dailyRoster.off.filter(r => r.status.type === 'ABSENCE' || r.status.type === 'VACATION');
      let missingText = "Ninguém está ausente por férias ou atestado.";
      if (missingPeople.length > 0) {
        missingText = `${missingPeople.length} pessoas estão afastadas, incluindo ${missingPeople[0].emp.name}.`;
      }

      const textToSpeak = `
        Olá gestor. Aqui está o briefing para ${dateText}.
        Hoje temos ${stats.working} colaboradores escalados, resultando em uma cobertura ${coverageText} de ${stats.coverage} porcento.
        ${missingText}
        Tenha um bom turno de trabalho.
      `;

      await speakText(textToSpeak);
    } catch (e) {
      alert("Erro ao reproduzir áudio. Verifique a API Key.");
    } finally {
      setTimeout(() => setIsPlayingBriefing(false), 8000);
    }
  };

  // Helper para renderizar detalhe do turno com ícones
  const renderShiftDetail = (shiftCode: string) => {
     const shift = shifts.find(s => s.code === shiftCode);
     if (!shift) return null;

     const calculateDuration = (start: string, end: string, breakMins: number = 0) => {
        const [h1, m1] = start.split(':').map(Number);
        const [h2, m2] = end.split(':').map(Number);
        let totalMins = (h2 * 60 + m2) - (h1 * 60 + m1);
        if (totalMins < 0) totalMins += 24 * 60;
        const workMins = Math.max(0, totalMins - breakMins);
        const h = Math.floor(workMins / 60);
        const m = workMins % 60;
        return `${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}h`;
     };

     return (
        <div className="text-xs text-slate-500 mt-2 font-mono flex flex-col gap-1">
           <div className="flex items-center gap-1">
              <i className="fa-regular fa-clock text-slate-400"></i>
              {shift.startTime} - {shift.endTime}
           </div>
           <div className="flex items-center gap-1">
              <i className="fa-solid fa-stopwatch text-slate-400"></i>
              {calculateDuration(shift.startTime, shift.endTime, shift.breakDuration || 0)} Escala
           </div>
           <div className="flex items-center gap-1">
              <i className="fa-solid fa-mug-hot text-slate-400"></i>
              {shift.breakDuration || 0}m Intervalo
           </div>
        </div>
     );
  };

  // Components ...
  const StatCard = ({ label, value, icon, color, subtext }: any) => (
    <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
       <div>
         <p className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-1">{label}</p>
         <h3 className="text-2xl font-bold text-slate-800">{value}</h3>
         {subtext && <p className="text-xs text-slate-400 mt-1">{subtext}</p>}
       </div>
       <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-xl ${color}`}>
         <i className={icon}></i>
       </div>
    </div>
  );

  const CalendarWidget = () => {
    const [currentMonth, setCurrentMonth] = useState(new Date(selectedDate));
    const days = useMemo(() => {
       const year = currentMonth.getFullYear();
       const month = currentMonth.getMonth();
       const firstDay = new Date(year, month, 1);
       const lastDay = new Date(year, month + 1, 0);
       const daysArr = [];
       for(let i = 0; i < firstDay.getDay(); i++) daysArr.push(null);
       for(let i = 1; i <= lastDay.getDate(); i++) daysArr.push(new Date(year, month, i));
       return daysArr;
    }, [currentMonth]);

    const isSelected = (d: Date) => d.toDateString() === selectedDate.toDateString();
    const isToday = (d: Date) => d.toDateString() === new Date().toDateString();

    return (
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
         <div className="flex items-center justify-between mb-4">
           <h3 className="font-bold text-slate-700 capitalize">
             {currentMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
           </h3>
           <div className="flex gap-1">
             <button onClick={() => setCurrentMonth(new Date(currentMonth.setMonth(currentMonth.getMonth() - 1)))} className="w-8 h-8 rounded hover:bg-slate-100 text-slate-500"><i className="fa-solid fa-chevron-left"></i></button>
             <button onClick={() => setCurrentMonth(new Date(currentMonth.setMonth(currentMonth.getMonth() + 1)))} className="w-8 h-8 rounded hover:bg-slate-100 text-slate-500"><i className="fa-solid fa-chevron-right"></i></button>
           </div>
         </div>
         <div className="grid grid-cols-7 gap-1 text-center mb-2">
            {['D','S','T','Q','Q','S','S'].map((d, i) => (
              <span key={i} className={`text-xs font-bold ${i === 0 || i === 6 ? 'text-red-300' : 'text-slate-300'}`}>{d}</span>
            ))}
         </div>
         <div className="grid grid-cols-7 gap-1">
            {days.map((d, i) => {
              if(!d) return <div key={i}></div>;
              const selected = isSelected(d);
              return (
                <button 
                  key={i}
                  onClick={() => setSelectedDate(d)}
                  className={`h-9 w-9 rounded-full flex items-center justify-center text-sm font-medium transition-all ${selected ? 'bg-blue-600 text-white shadow-md scale-105' : 'text-slate-600 hover:bg-slate-50'} ${isToday(d) && !selected ? 'border border-blue-200 text-blue-600' : ''}`}
                >
                  {d.getDate()}
                </button>
              )
            })}
         </div>
         <div className="mt-4 pt-4 border-t border-slate-100 text-center">
            <button onClick={() => { setSelectedDate(new Date()); setCurrentMonth(new Date()); }} className="text-xs font-bold text-blue-600 hover:text-blue-700">Ir para Hoje</button>
         </div>
      </div>
    );
  };

  const renderOriginalStatus = (emp: Employee) => {
     const base = calculateBaseStatus(
       selectedDate.toISOString().split('T')[0],
       emp.scheduleConfig,
       rules,
       shifts,
       dayTypes
     );
     if (base.type === 'OFF') return 'Originalmente: FOLGA';
     return `Originalmente: ${base.description} (${base.shiftTime})`;
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in relative">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Dashboard Operacional</h2>
          <p className="text-slate-500 text-sm">Visão geral de {selectedDate.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}.</p>
        </div>
        <button onClick={handlePlayBriefing} disabled={isPlayingBriefing} className={`px-4 py-2 rounded-lg font-bold text-sm shadow-sm transition-all flex items-center gap-2 ${isPlayingBriefing ? 'bg-purple-100 text-purple-400 cursor-wait' : 'bg-white text-purple-600 border border-purple-200 hover:bg-purple-50'}`}>
          {isPlayingBriefing ? (<><div className="w-2 h-2 rounded-full bg-purple-400 animate-ping"></div> Falando...</>) : (<><i className="fa-solid fa-volume-high"></i> Ouvir Briefing</>)}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Equipe Total" value={stats.total} icon="fa-solid fa-users" color="bg-slate-100 text-slate-600" />
        <StatCard label="Escalados Hoje" value={stats.working} subtext={`${stats.coverage}% da força de trabalho`} icon="fa-solid fa-user-check" color="bg-blue-100 text-blue-600" />
        <StatCard label="Folgas / Ausências" value={stats.off} icon="fa-solid fa-umbrella-beach" color="bg-amber-100 text-amber-600" />
        <StatCard label="Cobertura" value={stats.coverage < 50 ? 'Baixa' : stats.coverage > 80 ? 'Alta' : 'Normal'} icon="fa-solid fa-chart-line" color={stats.coverage < 50 ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}/>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
           <CalendarWidget />
           <div className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-xl p-5 text-white shadow-lg">
              <h3 className="font-bold text-lg mb-2"><i className="fa-solid fa-wand-magic-sparkles mr-2"></i>Dica do Dia</h3>
              <p className="text-indigo-100 text-sm mb-4">A cobertura hoje está em {stats.coverage}%. Use a matriz para identificar possíveis gargalos no turno da tarde.</p>
              <button className="w-full py-2 bg-white/20 hover:bg-white/30 rounded-lg text-sm font-medium backdrop-blur-sm transition-colors">Verificar Matriz</button>
           </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col min-h-[500px]">
           <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-800">Briefing do Dia</h3>
              <div className="bg-slate-100 p-1 rounded-lg flex text-xs font-bold">
                 <button onClick={() => setViewMode('working')} className={`px-3 py-1.5 rounded transition-all ${viewMode === 'working' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Em Turno ({stats.working})</button>
                 <button onClick={() => setViewMode('off')} className={`px-3 py-1.5 rounded transition-all ${viewMode === 'off' ? 'bg-white text-amber-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Descanso ({stats.off})</button>
              </div>
           </div>

           <div className="flex-1 overflow-y-auto p-4">
              {viewMode === 'working' ? (
                 dailyRoster.working.length === 0 ? (
                   <div className="h-full flex flex-col items-center justify-center text-slate-400"><i className="fa-solid fa-mug-hot text-4xl mb-2 opacity-20"></i><p>Ninguém escalado para hoje.</p></div>
                 ) : (
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {dailyRoster.working.map((item, idx) => (
                        <div key={idx} onClick={() => setDetailModal({ emp: item.emp, status: item.status })} className="flex items-center gap-4 p-3 rounded-lg border border-slate-100 hover:border-blue-200 hover:bg-blue-50/50 transition-all cursor-pointer group">
                           <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden border border-slate-200"><img src={item.emp.avatarUrl} alt="" className="w-full h-full object-cover" /></div>
                           <div className="flex-1 min-w-0"><h4 className="font-bold text-slate-800 text-sm truncate">{item.emp.name}</h4><p className="text-xs text-slate-500 truncate">{item.emp.role}</p></div>
                           <div className="text-right">
                              <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${item.status.color.replace('bg-', 'text-').replace('500', '600').replace('text-white', '')} bg-white border border-slate-200`}>{item.status.shiftTime || 'Horário ñ def.'}</span>
                              <div className="text-[10px] text-slate-400 mt-0.5">{item.status.description}</div>
                           </div>
                        </div>
                      ))}
                   </div>
                 )
              ) : (
                 dailyRoster.off.length === 0 ? (
                   <div className="h-full flex flex-col items-center justify-center text-slate-400"><i className="fa-solid fa-check-circle text-4xl mb-2 opacity-20"></i><p>Todos estão trabalhando!</p></div>
                 ) : (
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {dailyRoster.off.map((item, idx) => (
                        <div key={idx} onClick={() => setDetailModal({ emp: item.emp, status: item.status })} className="flex items-center gap-4 p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-all cursor-pointer hover:border-slate-300 group">
                           <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden border border-slate-200 grayscale opacity-70"><img src={item.emp.avatarUrl} alt="" className="w-full h-full object-cover" /></div>
                           <div className="flex-1 min-w-0">
                              <h4 className="font-bold text-slate-700 text-sm truncate">{item.emp.name}</h4>
                              <div className="flex items-center gap-2 mt-0.5"><span className="text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 rounded text-slate-500">{item.status.description}</span><p className="text-[10px] text-blue-600 font-medium truncate">{item.extraInfo}</p></div>
                           </div>
                        </div>
                      ))}
                   </div>
                 )
              )}
           </div>
        </div>
      </div>

      {detailModal && (
         <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-fade-in" onClick={() => setDetailModal(null)}>
            <div className="bg-white rounded-xl shadow-2xl p-6 w-96 transform scale-100 transition-all border border-slate-200" onClick={e => e.stopPropagation()}>
               <div className="flex items-center gap-4 mb-6">
                  <div className="w-16 h-16 rounded-full bg-slate-100 border-2 border-white shadow-md overflow-hidden"><img src={detailModal.emp.avatarUrl} alt="" className="w-full h-full object-cover" /></div>
                  <div><h3 className="text-xl font-bold text-slate-800">{detailModal.emp.name}</h3><p className="text-slate-500 text-sm">{detailModal.emp.role}</p></div>
               </div>
               <div className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                     <p className="text-xs font-bold text-slate-400 uppercase mb-1">Status em {selectedDate.toLocaleDateString('pt-BR')}</p>
                     <div className="flex items-center justify-between">
                        <span className="font-bold text-lg text-slate-800">{detailModal.status.description}</span>
                        {detailModal.status.shiftTime && <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-sm font-bold">{detailModal.status.shiftTime}</span>}
                     </div>
                     {/* SHIFT DETAILS WITH ICONS */}
                     {detailModal.status.type === 'WORK' && detailModal.status.shiftCode && (
                        renderShiftDetail(detailModal.status.shiftCode)
                     )}
                  </div>
                  {(detailModal.status.isSwap || detailModal.status.isManual || detailModal.status.type === 'VACATION' || detailModal.status.type === 'ABSENCE') && (
                     <div className="p-3 rounded-lg border border-dashed border-slate-300 text-slate-500 text-sm flex items-center gap-3"><i className="fa-solid fa-clock-rotate-left"></i><span>{renderOriginalStatus(detailModal.emp)}</span></div>
                  )}
                  {detailModal.status.type === 'ABSENCE' && <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm border border-red-100"><i className="fa-solid fa-circle-exclamation mr-2"></i> Ausência justificada/Atestado.</div>}
                  {detailModal.status.type === 'VACATION' && <div className="p-3 bg-orange-50 text-orange-700 rounded-lg text-sm border border-orange-100"><i className="fa-solid fa-umbrella-beach mr-2"></i> Colaborador em período de férias.</div>}
               </div>
               <button onClick={() => setDetailModal(null)} className="w-full mt-6 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-lg transition-colors">Fechar</button>
            </div>
         </div>
      )}
    </div>
  );
};
